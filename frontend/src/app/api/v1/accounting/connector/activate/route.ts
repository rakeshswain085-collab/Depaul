import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  checkAccountingRateLimit,
  createCorrelationId,
  createNotification,
  generateConnectorToken,
  getClientIp,
  hashSecret,
  logAccountingAudit,
  publishRealtimeEvent,
} from "@/lib/accounting/auth";
import { getAccountingSettings } from "@/lib/accounting/queries";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const correlationId = createCorrelationId(req);
  const ip = getClientIp(req);

  const allowed = await checkAccountingRateLimit("connector_activate", ip || "unknown", 15, 300);
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: "Too many activation attempts. Try again later.", correlationId },
      { status: 429, headers: { "x-correlation-id": correlationId } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload", correlationId },
      { status: 400, headers: { "x-correlation-id": correlationId } },
    );
  }

  const rawCode = String(body.activationCode ?? "").replace(/[\s-]/g, "").toUpperCase();
  const deviceName = String(body.deviceName ?? "").trim().slice(0, 150);
  const computerName = String(body.computerName ?? "").trim().slice(0, 150);
  const osVersion = String(body.osVersion ?? "").trim().slice(0, 120);
  const connectorVersion = String(body.connectorVersion ?? "1.0.0").trim().slice(0, 40);
  const machineFingerprint = String(body.machineFingerprint ?? "").trim();
  const tallyPort = Math.min(65535, Math.max(1, Number(body.tallyPort ?? 9000) || 9000));
  const tallyVersion = String(body.tallyVersion ?? "").trim().slice(0, 100);
  const tallyAppName = String(body.tallyAppName ?? "").trim().slice(0, 100);
  const tallyCompanyName = String(body.tallyCompanyName ?? "").trim().slice(0, 200);
  const tallyCompanyGuid = String(body.tallyCompanyGuid ?? "").trim().slice(0, 120);

  if (rawCode.length < 12 || !deviceName) {
    return NextResponse.json(
      { success: false, error: "Activation code and device name are required.", correlationId },
      { status: 400, headers: { "x-correlation-id": correlationId } },
    );
  }

  const codeHash = hashSecret(rawCode);
  const codeRes = await query<{
    id: string;
    company_id: string | null;
    expires_at: string;
    used_at: string | null;
    revoked_at: string | null;
    created_by: string | null;
  }>(
    `select id, company_id, expires_at, used_at, revoked_at, created_by
     from accounting_connector_activation_codes
     where code_hash = $1`,
    [codeHash],
  );

  const code = codeRes.rows[0];
  if (!code || code.used_at || code.revoked_at || new Date(code.expires_at).getTime() <= Date.now()) {
    await logAccountingAudit({
      action: "connector.activate_failed",
      entityType: "accounting_connector_devices",
      correlationId,
      ipAddress: ip,
      metadata: { reason: "invalid_or_expired_code", computerName },
    });
    return NextResponse.json(
      { success: false, error: "Activation code is invalid, expired, or already used.", correlationId },
      { status: 401, headers: { "x-correlation-id": correlationId } },
    );
  }

  const settings = await getAccountingSettings();
  const fingerprintHash = machineFingerprint ? hashSecret(machineFingerprint) : "";

  const deviceRes = await query<{ id: string }>(
    `insert into accounting_connector_devices (
      company_id, device_name, computer_name, os_version, machine_fingerprint_hash,
      connector_version, tally_app_name, tally_version, tally_port,
      tally_company_name, tally_company_guid, sync_interval_seconds,
      status, registered_by, last_heartbeat_at
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'connected',$13,now())
    returning id`,
    [
      code.company_id,
      deviceName,
      computerName,
      osVersion,
      fingerprintHash,
      connectorVersion,
      tallyAppName,
      tallyVersion,
      tallyPort,
      tallyCompanyName,
      tallyCompanyGuid,
      settings.sync_interval_seconds,
      code.created_by,
    ],
  );
  const deviceId = deviceRes.rows[0].id;

  const { plainToken, tokenHash } = generateConnectorToken();
  const tokenDays = 30;
  const expiresAt = new Date(Date.now() + tokenDays * 24 * 60 * 60 * 1000).toISOString();

  await Promise.all([
    query(
      `insert into accounting_connector_tokens (device_id, token_hash, expires_at)
       values ($1, $2, $3::timestamptz)`,
      [deviceId, tokenHash, expiresAt],
    ),
    query(
      `update accounting_connector_activation_codes
       set used_at = now(), used_by_device_id = $1
       where id = $2`,
      [deviceId, code.id],
    ),
  ]);

  await logAccountingAudit({
    companyId: code.company_id,
    actorId: code.created_by,
    actorName: deviceName,
    actorRole: "connector",
    action: "connector.activated",
    entityType: "accounting_connector_devices",
    entityId: deviceId,
    correlationId,
    ipAddress: ip,
    afterState: { deviceName, computerName, connectorVersion, tallyPort, tallyCompanyName },
  });

  await createNotification({
    companyId: code.company_id,
    recipientRole: "all",
    notificationType: "connector_activated",
    severity: "success",
    title: "Tally Connector Activated",
    message: `Device "${deviceName}" (${computerName || "Windows PC"}) connected successfully.`,
    linkHref: "/admin/dashboard/accountant/tally-connector",
    entityRef: deviceId,
  });

  await publishRealtimeEvent({
    companyId: code.company_id,
    eventType: "connector_status_changed",
    payload: { deviceId, status: "connected", deviceName },
    dedupeKey: `activate:${deviceId}`,
  });

  return NextResponse.json(
    {
      success: true,
      deviceId,
      accessToken: plainToken,
      tokenExpiresAt: expiresAt,
      syncIntervalSeconds: settings.sync_interval_seconds,
      readOnlyTallyMode: settings.read_only_tally_mode,
      latestConnectorVersion: settings.latest_connector_version,
      minConnectorVersion: settings.min_connector_version,
      correlationId,
    },
    { status: 201, headers: { "x-correlation-id": correlationId } },
  );
}
