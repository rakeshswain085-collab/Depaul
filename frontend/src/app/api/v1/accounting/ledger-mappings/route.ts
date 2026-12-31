import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set([
  "Admission Fee",
  "Registration Fee",
  "Tuition Fee",
  "Development Fee",
  "Transport Fee",
  "Examination Fee",
  "Library Fee",
  "Laboratory Fee",
  "Hostel Fee",
  "Other Fee",
  "Other Income",
  "Expenditure",
  "Salary",
  "Refund",
  "Contra",
  "Journal",
  "Opening Balance",
  "Adjustment",
]);

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const { rows } = await query(
    `select id, company_id, ledger_name_pattern, match_type, target_category, priority, is_active, created_at
     from accounting_ledger_category_mappings
     order by priority asc, ledger_name_pattern asc`,
  ).catch(() => ({ rows: [] }));

  return NextResponse.json(
    { success: true, mappings: rows, correlationId: auth.correlationId },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.fees.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const pattern = String(body.ledgerNamePattern ?? "").trim().slice(0, 200);
  const matchType = ["exact", "contains", "prefix"].includes(String(body.matchType))
    ? String(body.matchType)
    : "contains";
  const targetCategory = String(body.targetCategory ?? "");
  const priority = Math.min(1000, Math.max(1, Number(body.priority ?? 100) || 100));
  const companyId = body.companyId ? String(body.companyId) : null;

  if (pattern.length < 2 || !ALLOWED_CATEGORIES.has(targetCategory)) {
    return NextResponse.json(
      { success: false, error: "Valid ledger name pattern and target category are required.", correlationId: auth.correlationId },
      { status: 400 },
    );
  }

  const { rows } = await query(
    `insert into accounting_ledger_category_mappings (company_id, ledger_name_pattern, match_type, target_category, priority, created_by)
     values ($1,$2,$3,$4,$5,$6)
     returning id, company_id, ledger_name_pattern, match_type, target_category, priority, is_active`,
    [companyId, pattern, matchType, targetCategory, priority, auth.actor.id],
  );

  await logAccountingAudit({
    companyId,
    actorId: auth.actor.id,
    actorName: auth.actor.name,
    actorRole: auth.actor.accountingRole,
    action: "ledger_mapping.created",
    entityType: "accounting_ledger_category_mappings",
    entityId: rows[0]?.id,
    correlationId: auth.correlationId,
    afterState: { pattern, matchType, targetCategory, priority },
  });

  return NextResponse.json(
    { success: true, mapping: rows[0], correlationId: auth.correlationId },
    { status: 201 },
  );
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.fees.manage", req);
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ success: false, error: "Mapping id is required." }, { status: 400 });
  }

  await query(`delete from accounting_ledger_category_mappings where id = $1`, [id]);
  await logAccountingAudit({
    actorId: auth.actor.id,
    actorName: auth.actor.name,
    actorRole: auth.actor.accountingRole,
    action: "ledger_mapping.deleted",
    entityType: "accounting_ledger_category_mappings",
    entityId: id,
    correlationId: auth.correlationId,
  });

  return NextResponse.json({ success: true, correlationId: auth.correlationId });
}
