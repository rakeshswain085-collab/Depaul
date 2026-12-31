import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  createNotification,
  getClientIp,
  publishRealtimeEvent,
  requireConnectorAuth,
} from "@/lib/accounting/auth";
import { getAccountingSettings } from "@/lib/accounting/queries";
import type { ConnectorStatus } from "@/lib/accounting/types";

import { enforceRateLimit } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: ConnectorStatus[] = [
  "connected",
  "disconnected",
  "synchronizing",
  "tally_not_running",
  "internet_unavailable",
  "authentication_failed",
  "update_required",
  "synchronization_failed",
  "paused",
];

export async function POST(req: NextRequest) {
  const auth = await requireConnectorAuth(req);
  if (!auth.ok) return auth.response;

  const limited = await enforceRateLimit(req, "connector_heartbeat", 120, 60, auth.connector.deviceId);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload", correlationId: auth.correlationId },
      { status: 400 },
    );
  }

  const rawStatus = String(body.status ?? "connected") as ConnectorStatus;
  const status: ConnectorStatus = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : "connected";
  const tallyRunning = Boolean(body.tallyRunning ?? true);
  const tallyPort = Math.min(65535, Math.max(1, Number(body.tallyPort ?? 9000) || 9000));
  const tallyVersion = String(body.tallyVersion ?? "").slice(0, 100);
  const connectorVersion = String(body.connectorVersion ?? auth.connector.connectorVersion).slice(0, 40);
  const companyName = String(body.companyName ?? "").slice(0, 200);
  const companyGuid = String(body.companyGuid ?? "").slice(0, 120);
  const pendingQueueCount = Math.max(0, Number(body.pendingQueueCount ?? 0) || 0);
  const failedQueueCount = Math.max(0, Number(body.failedQueueCount ?? 0) || 0);
  const cpuPercent = Number.isFinite(Number(body.cpuPercent)) ? Math.min(100, Math.max(0, Number(body.cpuPercent))) : null;
  const memoryMb = Number.isFinite(Number(body.memoryMb)) ? Math.max(0, Number(body.memoryMb)) : null;
  const lastError = String(body.lastError ?? "").slice(0, 500);

  const settings = await getAccountingSettings();
  const effectiveStatus: ConnectorStatus = !tallyRunning && status === "connected" ? "tally_not_running" : status;
  const healthScore =
    effectiveStatus === "connected" && failedQueueCount === 0
      ? 100
      : effectiveStatus === "synchronizing"
        ? 95
        : effectiveStatus === "paused"
          ? 70
          : effectiveStatus === "tally_not_running"
            ? 40
            : 25;

  const prevRes = await query<{ status: string; is_paused: boolean }>(
    `select status, is_paused from accounting_connector_devices where id = $1`,
    [auth.connector.deviceId],
  );
  const prev = prevRes.rows[0];
  const finalStatus = prev?.is_paused ? "paused" : effectiveStatus;

  await Promise.all([
    query(
      `insert into accounting_connector_heartbeats (
        device_id, status, tally_running, tally_port, tally_version, connector_version,
        company_name, company_guid, pending_queue_count, failed_queue_count,
        cpu_percent, memory_mb, ip_address
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        auth.connector.deviceId,
        finalStatus,
        tallyRunning,
        tallyPort,
        tallyVersion,
        connectorVersion,
        companyName,
        companyGuid,
        pendingQueueCount,
        failedQueueCount,
        cpuPercent,
        memoryMb,
        getClientIp(req),
      ],
    ),
    query(
      `update accounting_connector_devices set
         status = $1,
         health_score = $2,
         tally_port = $3,
         tally_version = coalesce(nullif($4,''), tally_version),
         connector_version = coalesce(nullif($5,''), connector_version),
         tally_company_name = coalesce(nullif($6,''), tally_company_name),
         tally_company_guid = coalesce(nullif($7,''), tally_company_guid),
         pending_records = $8,
         failed_records = $9,
         last_error_message = $10,
         last_heartbeat_at = now(),
         next_scheduled_sync_at = now() + ($11 || ' seconds')::interval,
         updated_at = now()
       where id = $12`,
      [
        finalStatus,
        healthScore,
        tallyPort,
        tallyVersion,
        connectorVersion,
        companyName,
        companyGuid,
        pendingQueueCount,
        failedQueueCount,
        lastError,
        String(settings.sync_interval_seconds),
        auth.connector.deviceId,
      ],
    ),
  ]);

  if (prev && prev.status !== finalStatus) {
    await publishRealtimeEvent({
      companyId: auth.connector.companyId,
      eventType: "connector_status_changed",
      payload: {
        deviceId: auth.connector.deviceId,
        previousStatus: prev.status,
        status: finalStatus,
        tallyRunning,
        pendingQueueCount,
      },
    });
    if (finalStatus === "tally_not_running" || finalStatus === "synchronization_failed") {
      await createNotification({
        companyId: auth.connector.companyId,
        recipientRole: "accountant",
        notificationType: finalStatus,
        severity: "warning",
        title: finalStatus === "tally_not_running" ? "Tally is not running" : "Tally synchronization failed",
        message: lastError || `Connector "${auth.connector.deviceName}" reported status: ${finalStatus}.`,
        linkHref: "/admin/dashboard/accountant/tally-connector",
        entityRef: auth.connector.deviceId,
      });
    }
  }

  return NextResponse.json(
    {
      success: true,
      paused: Boolean(prev?.is_paused),
      syncIntervalSeconds: settings.sync_interval_seconds,
      latestConnectorVersion: settings.latest_connector_version,
      minConnectorVersion: settings.min_connector_version,
      serverTime: new Date().toISOString(),
      correlationId: auth.correlationId,
    },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}
