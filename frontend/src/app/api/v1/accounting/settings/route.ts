import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";
import { getAccountingSettings } from "@/lib/accounting/queries";
import { toDecimalString } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const [settings, companies, financialYears] = await Promise.all([
    getAccountingSettings(),
    query(`select id, tally_company_name, display_name, currency_code, tally_version, is_active, is_primary from accounting_companies order by is_primary desc, tally_company_name`),
    query(`select id, company_id, label, start_date, end_date, is_current, is_locked from accounting_financial_years order by start_date desc`),
  ]);

  return NextResponse.json({
    success: true,
    settings,
    companies: companies.rows,
    financialYears: financialYears.rows,
    correlationId: auth.correlationId,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.settings.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const syncInterval = Math.min(3600, Math.max(10, Number(body.syncIntervalSeconds ?? 30) || 30));
  const timezone = String(body.timezone ?? "Asia/Kolkata").slice(0, 80);
  const schoolName = String(body.schoolName ?? "De-Paul Senior Secondary School").slice(0, 180);
  const largeThreshold = toDecimalString(body.largeTransactionThreshold ?? 25000);
  const expenseThreshold = toDecimalString(body.expenseApprovalThreshold ?? 10000);
  const retentionDays = Math.max(365, Number(body.dataRetentionDays ?? 2555) || 2555);
  const enabledModules =
    body.enabledModules && typeof body.enabledModules === "object"
      ? body.enabledModules
      : null;

  await query(
    `update accounting_settings set
       school_name = $1,
       timezone = $2,
       sync_interval_seconds = $3,
       large_transaction_threshold = $4,
       expense_approval_threshold = $5,
       data_retention_days = $6,
       enabled_modules = coalesce($7::jsonb, enabled_modules),
       updated_by = $8,
       updated_at = now()
     where id = 'default'`,
    [
      schoolName,
      timezone,
      syncInterval,
      largeThreshold,
      expenseThreshold,
      retentionDays,
      enabledModules ? JSON.stringify(enabledModules) : null,
      auth.actor.id,
    ],
  );

  await logAccountingAudit({
    actorId: auth.actor.id,
    actorName: auth.actor.name,
    actorRole: auth.actor.accountingRole,
    action: "settings.updated",
    entityType: "accounting_settings",
    entityId: "default",
    correlationId: auth.correlationId,
    afterState: { schoolName, timezone, syncInterval, largeThreshold, expenseThreshold, retentionDays },
  });

  return NextResponse.json({ success: true, correlationId: auth.correlationId });
}
