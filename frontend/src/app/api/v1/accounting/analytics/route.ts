import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";
import { getAnalyticsData } from "@/lib/accounting/queries";
import { toDecimalString } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const data = await getAnalyticsData();
  return NextResponse.json({ success: true, ...data, correlationId: auth.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.budgets.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const academicYear = String(body.academicYear ?? "").trim();
  const category = String(body.category ?? "").trim();
  const budgetType = body.budgetType === "income" ? "income" : "expense";
  const allocatedAmount = toDecimalString(body.allocatedAmount);

  if (!academicYear || !category) {
    return NextResponse.json({ success: false, error: "Academic year and category are required." }, { status: 400 });
  }

  const res = await query<{ id: string }>(
    `insert into financial_budgets (academic_year, category, budget_type, allocated_amount, notes, created_by)
     values ($1,$2,$3,$4,$5,$6)
     on conflict (academic_year, category, budget_type) do update set
       allocated_amount = excluded.allocated_amount,
       notes = excluded.notes,
       updated_at = now()
     returning id`,
    [academicYear, category, budgetType, allocatedAmount, String(body.notes ?? ""), auth.actor.id],
  );

  await logAccountingAudit({
    actorId: auth.actor.id,
    actorName: auth.actor.name,
    actorRole: auth.actor.accountingRole,
    action: "budget.saved",
    entityType: "financial_budgets",
    entityId: res.rows[0]?.id,
    correlationId: auth.correlationId,
    afterState: { academicYear, category, budgetType, allocatedAmount },
  });

  return NextResponse.json({ success: true, id: res.rows[0]?.id });
}
