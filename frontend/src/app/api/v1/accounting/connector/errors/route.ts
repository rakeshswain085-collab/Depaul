import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  requireConnectorAuth,
  sanitizeForLog,
} from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireConnectorAuth(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const entityType = String(body.entityType ?? "connector").slice(0, 60);
  const entityRef = String(body.entityRef ?? "").slice(0, 150);
  const errorCode = String(body.errorCode ?? "CONNECTOR_ERROR").slice(0, 60);
  const errorMessage = sanitizeForLog(String(body.errorMessage ?? "Unknown connector error")).slice(0, 1000);

  await Promise.all([
    query(
      `insert into accounting_sync_errors (device_id, company_id, entity_type, entity_ref, error_code, error_message)
       values ($1,$2,$3,$4,$5,$6)`,
      [auth.connector.deviceId, auth.connector.companyId, entityType, entityRef, errorCode, errorMessage],
    ),
    query(
      `insert into accounting_sync_logs (device_id, company_id, level, event_type, message, correlation_id)
       values ($1,$2,'error',$3,$4,$5)`,
      [auth.connector.deviceId, auth.connector.companyId, errorCode, errorMessage, auth.correlationId],
    ),
    query(
      `update accounting_connector_devices set last_error_message = $1, failed_records = failed_records + 1, updated_at = now() where id = $2`,
      [errorMessage, auth.connector.deviceId],
    ),
  ]);

  return NextResponse.json({ success: true, correlationId: auth.correlationId });
}
