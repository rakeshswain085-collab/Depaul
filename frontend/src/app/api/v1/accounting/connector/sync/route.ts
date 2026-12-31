import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  checkIdempotencyKey,
  requireConnectorAuth,
  sanitizeForLog,
  saveIdempotencyKey,
} from "@/lib/accounting/auth";
import {
  syncGroupsAndLedgers,
  syncVouchersBatch,
  upsertCompany,
  upsertFinancialYears,
  type IncomingCompany,
  type IncomingFinancialYear,
  type IncomingGroup,
  type IncomingLedger,
  type IncomingVoucher,
} from "@/lib/accounting/sync-processor";

import { enforceRateLimit } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

const MAX_PAYLOAD_BYTES = 10 * 1024 * 1024; // 10 MB batch limit

export async function POST(req: NextRequest) {
  const auth = await requireConnectorAuth(req);
  if (!auth.ok) return auth.response;

  const limited = await enforceRateLimit(req, "connector_sync", 60, 60, auth.connector.deviceId);
  if (limited) return limited;

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > MAX_PAYLOAD_BYTES) {
    return NextResponse.json(
      { success: false, error: "Payload exceeds 10 MB batch limit", correlationId: auth.correlationId },
      { status: 413 },
    );
  }

  const idem = await checkIdempotencyKey(
    req.headers.get("idempotency-key"),
    `sync:${auth.connector.deviceId}`,
  );
  if (idem.hit) {
    return NextResponse.json(idem.responseBody, {
      status: idem.statusCode,
      headers: { "x-correlation-id": auth.correlationId, "x-idempotent-replay": "true" },
    });
  }

  let body: {
    jobType?: string;
    company?: IncomingCompany;
    financialYears?: IncomingFinancialYear[];
    historicalFyRange?: string;
    authVerified?: boolean;
    authVerificationNote?: string;
    groups?: IncomingGroup[];
    ledgers?: IncomingLedger[];
    vouchers?: IncomingVoucher[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload", correlationId: auth.correlationId },
      { status: 400 },
    );
  }

  const jobType = ["full_sync", "incremental_sync", "reconciliation", "master_sync", "voucher_sync", "manual_sync"].includes(
    body.jobType ?? "",
  )
    ? body.jobType!
    : "incremental_sync";

  const jobRes = await query<{ id: string }>(
    `insert into accounting_sync_jobs (device_id, company_id, job_type, status, started_at, correlation_id, triggered_by)
     values ($1, $2, $3, 'running', now(), $4, 'connector') returning id`,
    [auth.connector.deviceId, auth.connector.companyId, jobType, auth.correlationId],
  );
  const jobId = jobRes.rows[0].id;

  try {
    let companyId = auth.connector.companyId;
    if (body.company?.tallyCompanyGuid && body.company?.tallyCompanyName) {
      const up = await upsertCompany(body.company, auth.connector.deviceId, auth.correlationId);
      companyId = up.companyId;
      await query(`update accounting_sync_jobs set company_id = $1 where id = $2`, [companyId, jobId]);
    }

    if (!companyId) {
      throw new Error("Company information must be synchronized before groups, ledgers, or vouchers.");
    }

    const financialYearsSynced =
      (body.financialYears?.length ?? 0) > 0
        ? await upsertFinancialYears(companyId, body.financialYears!)
        : 0;

    if (body.historicalFyRange || typeof body.authVerified === "boolean") {
      await query(
        `update accounting_connector_devices set
           historical_fy_range = coalesce(nullif($1,''), historical_fy_range),
           auth_verified = coalesce($2, auth_verified),
           auth_verification_note = coalesce(nullif($3,''), auth_verification_note),
           last_historical_sync_at = case when $4 then now() else last_historical_sync_at end,
           updated_at = now()
         where id = $5`,
        [
          (body.historicalFyRange ?? "").slice(0, 80),
          typeof body.authVerified === "boolean" ? body.authVerified : null,
          (body.authVerificationNote ?? "").slice(0, 300),
          jobType === "full_sync",
          auth.connector.deviceId,
        ],
      ).catch(() => {});
    }

    const masterStats =
      (body.groups?.length ?? 0) > 0 || (body.ledgers?.length ?? 0) > 0
        ? await syncGroupsAndLedgers({
            companyId,
            deviceId: auth.connector.deviceId,
            groups: body.groups,
            ledgers: body.ledgers,
            correlationId: auth.correlationId,
          })
        : { groupsSynced: 0, ledgersSynced: 0, maxAlterId: 0 };

    const voucherStats =
      (body.vouchers?.length ?? 0) > 0
        ? await syncVouchersBatch({
            companyId,
            deviceId: auth.connector.deviceId,
            vouchers: body.vouchers!,
            correlationId: auth.correlationId,
            jobId,
          })
        : { inserted: 0, updated: 0, skipped: 0, failed: 0, maxAlterId: 0 };

    const totalReceived =
      (body.groups?.length ?? 0) + (body.ledgers?.length ?? 0) + (body.vouchers?.length ?? 0);
    const jobStatus = voucherStats.failed > 0 ? "partial" : "completed";

    await Promise.all([
      query(
        `update accounting_sync_jobs set
           status = $1, completed_at = now(), records_received = $2,
           records_inserted = $3, records_updated = $4, records_skipped = $5,
           records_failed = $6, alter_id_to = $7
         where id = $8`,
        [
          jobStatus,
          totalReceived,
          voucherStats.inserted + masterStats.ledgersSynced + masterStats.groupsSynced,
          voucherStats.updated,
          voucherStats.skipped,
          voucherStats.failed,
          Math.max(masterStats.maxAlterId, voucherStats.maxAlterId),
          jobId,
        ],
      ),
      query(
        `insert into accounting_sync_logs (job_id, device_id, company_id, level, event_type, message, correlation_id, details)
         values ($1,$2,$3,$4,'sync_completed',$5,$6,$7::jsonb)`,
        [
          jobId,
          auth.connector.deviceId,
          companyId,
          voucherStats.failed > 0 ? "warning" : "info",
          `Sync ${jobStatus}: ${voucherStats.inserted} inserted, ${voucherStats.updated} updated, ${voucherStats.skipped} skipped, ${voucherStats.failed} failed`,
          auth.correlationId,
          JSON.stringify({ masterStats, voucherStats }),
        ],
      ),
    ]);

    const responseBody = {
      success: true,
      jobId,
      companyId,
      financialYearsSynced,
      masterStats,
      voucherStats,
      status: jobStatus,
      correlationId: auth.correlationId,
    };

    await saveIdempotencyKey(idem.keyHash, `sync:${auth.connector.deviceId}`, 200, responseBody);

    return NextResponse.json(responseBody, {
      status: 200,
      headers: { "x-correlation-id": auth.correlationId },
    });
  } catch (err) {
    const msg = sanitizeForLog(err instanceof Error ? err.message : "Synchronization error");
    await query(
      `update accounting_sync_jobs set status='failed', completed_at=now(), error_summary=$1 where id=$2`,
      [msg.slice(0, 500), jobId],
    ).catch(() => {});
    await query(
      `insert into accounting_sync_logs (job_id, device_id, company_id, level, event_type, message, correlation_id)
       values ($1,$2,$3,'error','sync_failed',$4,$5)`,
      [jobId, auth.connector.deviceId, auth.connector.companyId, msg.slice(0, 500), auth.correlationId],
    ).catch(() => {});

    return NextResponse.json(
      { success: false, error: msg, jobId, correlationId: auth.correlationId },
      { status: 500, headers: { "x-correlation-id": auth.correlationId } },
    );
  }
}
