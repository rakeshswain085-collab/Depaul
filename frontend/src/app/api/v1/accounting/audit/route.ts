import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.audit.view", req);
  if (!auth.ok) return auth.response;

  const search = (req.nextUrl.searchParams.get("search") ?? "").trim();
  const args: unknown[] = [];
  const where = search
    ? ((args.push(`%${search}%`)), `where action ilike $1 or actor_name ilike $1 or entity_type ilike $1`)
    : "";

  const { rows } = await query(
    `select id, actor_name, actor_role, action, entity_type, entity_id,
            correlation_id, ip_address, metadata, created_at
     from accounting_audit_logs
     ${where}
     order by id desc
     limit 200`,
    args,
  );

  return NextResponse.json({ success: true, items: rows, correlationId: auth.correlationId });
}
