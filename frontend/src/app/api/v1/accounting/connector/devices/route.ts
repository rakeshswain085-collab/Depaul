import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  generateActivationCode,
  getClientIp,
  logAccountingAudit,
  publishRealtimeEvent,
  requireAccountingAuth,
} from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const [devices, codes, logs, errors] = await Promise.all([
    query(
      `select d.*, c.tally_company_name as linked_company_name
       from accounting_connector_devices d
       left join accounting_companies c on c.id = d.company_id
       order by d.is_revoked asc, d.last_heartbeat_at desc nulls last, d.created_at desc`,
    ),
    query(
      `select id, code_prefix, device_label, expires_at, used_at, revoked_at, created_at
       from accounting_connector_activation_codes
       order by created_at desc limit 20`,
    ),
    query(
      `select id, job_id, device_id, level, event_type, message, correlation_id, created_at
       from accounting_sync_logs
       order by id desc limit 50`,
    ),
    query(
      `select id, entity_type, entity_ref, error_code, error_message, retry_count, resolved, created_at
       from accounting_sync_errors
       where not resolved
       order by created_at desc limit 30`,
    ),
  ]);

  return NextResponse.json({
    success: true,
    devices: devices.rows,
    activationCodes: codes.rows,
    syncLogs: logs.rows,
    syncErrors: errors.rows,
    correlationId: auth.correlationId,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.devices.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const ip = getClientIp(req);

  if (action === "generate_activation_code") {
    const deviceLabel = String(body.deviceLabel ?? "School Accountant PC").trim().slice(0, 120);
    const expiresMinutes = Math.min(60, Math.max(5, Number(body.expiresMinutes ?? 15) || 15));
    const { plainCode, codeHash, codePrefix } = generateActivationCode();
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000).toISOString();

    await query(
      `insert into accounting_connector_activation_codes (company_id, code_hash, code_prefix, device_label, created_by, expires_at)
       values ($1,$2,$3,$4,$5,$6::timestamptz)`,
      [body.companyId ? String(body.companyId) : null, codeHash, codePrefix, deviceLabel, auth.actor.id, expiresAt],
    );

    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "connector.activation_code_generated",
      entityType: "accounting_connector_activation_codes",
      entityId: codePrefix,
      correlationId: auth.correlationId,
      ipAddress: ip,
      metadata: { deviceLabel, expiresMinutes },
    });

    return NextResponse.json({
      success: true,
      activationCode: plainCode,
      expiresAt,
      deviceLabel,
      correlationId: auth.correlationId,
    });
  }

  const deviceId = String(body.deviceId ?? "");

  if (action === "pause" || action === "resume") {
    const isPaused = action === "pause";
    await query(
      `update accounting_connector_devices
       set is_paused = $1, status = case when $1 then 'paused' else 'disconnected' end, updated_at = now()
       where id = $2 and not is_revoked`,
      [isPaused, deviceId],
    );
    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: `connector.${action}`,
      entityType: "accounting_connector_devices",
      entityId: deviceId,
      correlationId: auth.correlationId,
      ipAddress: ip,
    });
    await publishRealtimeEvent({
      eventType: "connector_status_changed",
      payload: { deviceId, status: isPaused ? "paused" : "disconnected" },
    });
    return NextResponse.json({ success: true, correlationId: auth.correlationId });
  }

  if (action === "revoke") {
    const reason = String(body.reason ?? "Revoked by administrator").slice(0, 300);
    await Promise.all([
      query(
        `update accounting_connector_devices
         set is_revoked = true, status = 'revoked', revoked_by = $1, revoked_at = now(), revoke_reason = $2, updated_at = now()
         where id = $3`,
        [auth.actor.id, reason, deviceId],
      ),
      query(
        `update accounting_connector_tokens set revoked_at = now() where device_id = $1 and revoked_at is null`,
        [deviceId],
      ),
    ]);
    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "connector.revoked",
      entityType: "accounting_connector_devices",
      entityId: deviceId,
      correlationId: auth.correlationId,
      ipAddress: ip,
      metadata: { reason },
    });
    await publishRealtimeEvent({
      eventType: "connector_status_changed",
      payload: { deviceId, status: "revoked" },
    });
    return NextResponse.json({ success: true, correlationId: auth.correlationId });
  }

  if (action === "emergency_revoke_all") {
    const reason = String(body.reason ?? "Emergency security revocation").slice(0, 300);
    await Promise.all([
      query(
        `update accounting_connector_devices
         set is_revoked = true, status = 'revoked', revoked_by = $1, revoked_at = now(), revoke_reason = $2, updated_at = now()
         where not is_revoked`,
        [auth.actor.id, reason],
      ),
      query(`update accounting_connector_tokens set revoked_at = now() where revoked_at is null`),
      query(`update accounting_connector_activation_codes set revoked_at = now() where used_at is null and revoked_at is null`),
    ]);
    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "connector.emergency_revoke_all",
      entityType: "accounting_connector_devices",
      correlationId: auth.correlationId,
      ipAddress: ip,
      metadata: { reason },
    });
    await publishRealtimeEvent({
      eventType: "connector_status_changed",
      payload: { status: "revoked", emergency: true },
    });
    return NextResponse.json({ success: true, correlationId: auth.correlationId });
  }

  return NextResponse.json(
    { success: false, error: "Unsupported device action", correlationId: auth.correlationId },
    { status: 400 },
  );
}
