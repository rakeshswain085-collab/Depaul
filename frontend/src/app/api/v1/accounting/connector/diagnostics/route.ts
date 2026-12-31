import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  requireAccountingAuth,
  requireConnectorAuth,
  sanitizeForLog,
} from "@/lib/accounting/auth";

import { enforceRateLimit } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const { rows } = await query(
    `select id, device_id, company_id, connector_version, tally_app_name, tally_version, os_version, report_json, created_at
     from accounting_diagnostic_reports
     order by created_at desc
     limit 25`,
  ).catch(() => ({ rows: [] }));

  return NextResponse.json(
    { success: true, reports: rows, correlationId: auth.correlationId },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireConnectorAuth(req);
  if (!auth.ok) return auth.response;

  const limited = await enforceRateLimit(req, "connector_diagnostics", 10, 60, auth.connector.deviceId);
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

  const connectorVersion = String(body.connectorVersion ?? auth.connector.connectorVersion).slice(0, 40);
  const tallyAppName = String(body.tallyAppName ?? "").slice(0, 100);
  const tallyVersion = String(body.tallyVersion ?? "").slice(0, 100);
  const osVersion = String(body.osVersion ?? "").slice(0, 120);

  // Redact sensitive strings before storing
  const rawJson = sanitizeForLog(JSON.stringify(body.report ?? body)).slice(0, 64_000);
  let safeReport: Record<string, unknown> = {};
  try {
    safeReport = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    safeReport = { summary: rawJson.slice(0, 4000) };
  }

  const inserted = await query<{ id: string }>(
    `insert into accounting_diagnostic_reports (
       device_id, company_id, connector_version, tally_app_name, tally_version, os_version, report_json
     ) values ($1,$2,$3,$4,$5,$6,$7::jsonb)
     returning id`,
    [
      auth.connector.deviceId,
      auth.connector.companyId,
      connectorVersion,
      tallyAppName,
      tallyVersion,
      osVersion,
      JSON.stringify(safeReport),
    ],
  ).catch(async () => {
    // Fallback if migration 015 hasn't been applied yet — still log cleanly in sync logs
    await query(
      `insert into accounting_sync_logs (device_id, company_id, level, event_type, message, correlation_id, details)
       values ($1,$2,'info','diagnostic_report','Uploaded redacted diagnostic report',$3,$4::jsonb)`,
      [auth.connector.deviceId, auth.connector.companyId, auth.correlationId, JSON.stringify(safeReport)],
    );
    return { rows: [{ id: "logged" }] };
  });

  return NextResponse.json(
    {
      success: true,
      reportId: inserted.rows[0]?.id ?? "logged",
      correlationId: auth.correlationId,
    },
    { status: 201, headers: { "x-correlation-id": auth.correlationId } },
  );
}
