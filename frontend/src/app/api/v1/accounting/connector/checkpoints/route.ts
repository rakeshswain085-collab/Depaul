import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { requireConnectorAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireConnectorAuth(req);
  if (!auth.ok) return auth.response;

  if (!auth.connector.companyId) {
    return NextResponse.json({
      success: true,
      checkpoints: [],
      correlationId: auth.correlationId,
    });
  }

  const { rows } = await query(
    `select stream_name, last_alter_id, last_voucher_date, last_cursor, last_full_reconciliation_at, updated_at
     from accounting_sync_checkpoints
     where company_id = $1`,
    [auth.connector.companyId],
  );

  return NextResponse.json(
    {
      success: true,
      companyId: auth.connector.companyId,
      checkpoints: rows,
      correlationId: auth.correlationId,
    },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}
