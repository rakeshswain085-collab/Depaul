import "server-only";

import { createHash } from "node:crypto";
import { db, query } from "@/lib/database";
import { invalidateAccountingCaches } from "@/lib/accounting/queries";
import { logAccountingAudit } from "@/lib/accounting/auth";

export const BACKUP_BUCKET = "system-backups";
const MAX_STORED_SNAPSHOTS = 30;

export type SystemSnapshotPayload = {
  version: 1;
  snapshotId: string;
  label: string;
  createdAt: string;
  createdBy: string;
  tables: {
    accounting_settings: Record<string, unknown>[];
    accounting_ledger_category_mappings: Record<string, unknown>[];
    accounting_financial_years: Record<string, unknown>[];
    website_settings: Record<string, unknown>[];
    notices_count: number;
    events_count: number;
    accounting_transactions_count: number;
  };
};

export type SnapshotMeta = {
  snapshotId: string;
  label: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
};

function computeSha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Creates a checksummed private snapshot in app_storage_objects (never served publicly).
 * Excludes password hashes, session tokens, and API secrets.
 */
export async function createSystemSnapshot(
  label = "scheduled-auto-backup",
  createdBy = "system-scheduler",
): Promise<SnapshotMeta> {
  const snapshotId = `snap_${new Date().toISOString().replace(/[:.]/g, "-")}_${crypto.randomUUID().slice(0, 8)}`;

  const [settingsRes, mappingsRes, fyRes, siteRes, countsRes] = await Promise.all([
    query(`select * from accounting_settings`).catch(() => ({ rows: [] })),
    query(`select * from accounting_ledger_category_mappings`).catch(() => ({ rows: [] })),
    query(`select * from accounting_financial_years`).catch(() => ({ rows: [] })),
    query(`select * from website_settings`).catch(() => ({ rows: [] })),
    query<{ notices: number; events: number; tx: number }>(
      `select
         coalesce((select count(*)::int from notices), 0) as notices,
         coalesce((select count(*)::int from school_events), 0) as events,
         coalesce((select count(*)::int from accounting_transactions), 0) as tx`,
    ).catch(() => ({ rows: [{ notices: 0, events: 0, tx: 0 }] })),
  ]);

  const counts = countsRes.rows[0] ?? { notices: 0, events: 0, tx: 0 };
  const payload: SystemSnapshotPayload = {
    version: 1,
    snapshotId,
    label: label.slice(0, 100),
    createdAt: new Date().toISOString(),
    createdBy: createdBy.slice(0, 100),
    tables: {
      accounting_settings: settingsRes.rows,
      accounting_ledger_category_mappings: mappingsRes.rows,
      accounting_financial_years: fyRes.rows,
      website_settings: siteRes.rows,
      notices_count: counts.notices,
      events_count: counts.events,
      accounting_transactions_count: counts.tx,
    },
  };

  const jsonBuffer = Buffer.from(JSON.stringify(payload), "utf8");
  const sha256 = computeSha256(jsonBuffer);
  const objectPath = `${snapshotId}.json`;

  await query(
    `insert into app_storage_objects (bucket, object_path, content_type, size_bytes, data, updated_at)
     values ($1, $2, 'application/json', $3, $4, now())
     on conflict (bucket, object_path) do update set
       size_bytes = excluded.size_bytes,
       data = excluded.data,
       updated_at = now()`,
    [BACKUP_BUCKET, objectPath, jsonBuffer.byteLength, jsonBuffer],
  );

  // Retain only the latest MAX_STORED_SNAPSHOTS private snapshots
  await query(
    `delete from app_storage_objects
     where bucket = $1
       and object_path not in (
         select object_path from app_storage_objects
         where bucket = $1
         order by updated_at desc
         limit $2
       )`,
    [BACKUP_BUCKET, MAX_STORED_SNAPSHOTS],
  ).catch(() => {});

  await logAccountingAudit({
    actorName: createdBy,
    actorRole: "system",
    action: "system.backup_created",
    entityType: "app_storage_objects",
    entityId: snapshotId,
    metadata: { label, sizeBytes: jsonBuffer.byteLength, sha256 },
  }).catch(() => {});

  return {
    snapshotId,
    label: payload.label,
    createdAt: payload.createdAt,
    sizeBytes: jsonBuffer.byteLength,
    sha256,
  };
}

export async function listSystemSnapshots(): Promise<SnapshotMeta[]> {
  const { rows } = await query<{
    object_path: string;
    size_bytes: number;
    updated_at: string;
    data: Buffer;
  }>(
    `select object_path, size_bytes, updated_at::text, data
     from app_storage_objects
     where bucket = $1
     order by updated_at desc
     limit $2`,
    [BACKUP_BUCKET, MAX_STORED_SNAPSHOTS],
  ).catch(() => ({ rows: [] }));

  return rows.map((r) => {
    let label = r.object_path.replace(/\.json$/, "");
    let createdAt = r.updated_at;
    try {
      const parsed = JSON.parse(r.data.toString("utf8")) as Partial<SystemSnapshotPayload>;
      if (parsed.label) label = parsed.label;
      if (parsed.createdAt) createdAt = parsed.createdAt;
    } catch {
      // keep defaults
    }
    return {
      snapshotId: r.object_path.replace(/\.json$/, ""),
      label,
      createdAt,
      sizeBytes: Number(r.size_bytes ?? r.data.byteLength),
      sha256: computeSha256(r.data),
    };
  });
}

/**
 * Transactional automatic rollback to a verified snapshot:
 * 1. Creates a pre-rollback safety snapshot first.
 * 2. Restores accounting_settings & accounting_ledger_category_mappings inside BEGIN/COMMIT.
 * 3. Rolls back automatically on any error.
 * 4. Invalidates Redis/memory caches and logs an audit entry.
 */
export async function rollbackToSnapshot(
  snapshotId: string,
  requestedBy: string,
): Promise<{
  success: boolean;
  preRollbackSnapshotId: string;
  restoredMappings: number;
  restoredSettings: number;
}> {
  if (!/^snap_[A-Za-z0-9_-]{8,80}$/.test(snapshotId)) {
    throw new Error("Invalid snapshot ID format.");
  }

  const { rows } = await query<{ data: Buffer }>(
    `select data from app_storage_objects where bucket = $1 and object_path = $2 limit 1`,
    [BACKUP_BUCKET, `${snapshotId}.json`],
  );
  if (!rows[0]) {
    throw new Error("Snapshot not found.");
  }

  const snapshot = JSON.parse(rows[0].data.toString("utf8")) as SystemSnapshotPayload;
  if (snapshot.version !== 1 || !snapshot.tables) {
    throw new Error("Snapshot payload format is invalid.");
  }

  // Automatic safety backup before applying rollback
  const safety = await createSystemSnapshot(`pre-rollback-before-${snapshotId.slice(0, 20)}`, requestedBy);

  const client = await db.connect();
  let restoredSettings = 0;
  let restoredMappings = 0;

  try {
    await client.query("begin");

    for (const row of snapshot.tables.accounting_settings ?? []) {
      const id = String(row.id ?? "default");
      await client.query(
        `update accounting_settings set
           school_name = coalesce($2, school_name),
           timezone = coalesce($3, timezone),
           sync_interval_seconds = coalesce($4, sync_interval_seconds),
           read_only_tally_mode = coalesce($5, read_only_tally_mode),
           large_transaction_threshold = coalesce($6, large_transaction_threshold),
           expense_approval_threshold = coalesce($7, expense_approval_threshold),
           latest_connector_version = coalesce($8, latest_connector_version),
           min_connector_version = coalesce($9, min_connector_version),
           updated_at = now()
         where id = $1`,
        [
          id,
          row.school_name ?? null,
          row.timezone ?? null,
          row.sync_interval_seconds ?? null,
          row.read_only_tally_mode ?? null,
          row.large_transaction_threshold ?? null,
          row.expense_approval_threshold ?? null,
          row.latest_connector_version ?? null,
          row.min_connector_version ?? null,
        ],
      );
      restoredSettings += 1;
    }

    const mappings = snapshot.tables.accounting_ledger_category_mappings ?? [];
    if (mappings.length > 0) {
      await client.query(`delete from accounting_ledger_category_mappings`);
      for (const m of mappings) {
        await client.query(
          `insert into accounting_ledger_category_mappings
             (id, company_id, ledger_name_pattern, match_type, target_category, priority, is_active)
           values ($1,$2,$3,$4,$5,$6,$7)
           on conflict do nothing`,
          [
            String(m.id),
            m.company_id ? String(m.company_id) : null,
            String(m.ledger_name_pattern),
            String(m.match_type ?? "contains"),
            String(m.target_category),
            Number(m.priority ?? 100),
            Boolean(m.is_active ?? true),
          ],
        );
        restoredMappings += 1;
      }
    }

    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  await invalidateAccountingCaches();
  await logAccountingAudit({
    actorName: requestedBy,
    actorRole: "system",
    action: "system.rollback_completed",
    entityType: "app_storage_objects",
    entityId: snapshotId,
    metadata: { preRollbackSnapshotId: safety.snapshotId, restoredSettings, restoredMappings },
  }).catch(() => {});

  return {
    success: true,
    preRollbackSnapshotId: safety.snapshotId,
    restoredMappings,
    restoredSettings,
  };
}
