import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";
import { toDecimalString } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const { rows } = await query(
    `select id, reconciliation_type, reference_key, reconciliation_date,
            tally_amount::text, website_amount::text, difference_amount::text,
            status, notes, reviewed_by, reviewed_at, created_at
     from accounting_reconciliation
     order by case status when 'mismatch' then 0 when 'under_review' then 1 else 2 end, reconciliation_date desc
     limit 200`,
  );

  return NextResponse.json({ success: true, items: rows, correlationId: auth.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.reconcile.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "run_check");

  if (action === "run_check") {
    const companies = await query<{ id: string }>(`select id from accounting_companies where is_active limit 1`);
    const companyId = companies.rows[0]?.id;
    if (!companyId) {
      return NextResponse.json({
        success: true,
        checked: 0,
        mismatches: 0,
        message: "No Tally company synchronized yet. Connect Tally Connector to run reconciliation.",
      });
    }

    const voucherCheck = await query<{ tally_total: string; tx_total: string }>(
      `select
         coalesce((select sum(net_amount) from accounting_vouchers where company_id = $1 and status not in ('cancelled','deleted_in_tally')), 0)::text as tally_total,
         coalesce((select sum(amount) from accounting_transactions where company_id = $1 and status not in ('cancelled','deleted_in_tally')), 0)::text as tx_total`,
      [companyId],
    );
    const tallyAmt = toDecimalString(voucherCheck.rows[0]?.tally_total);
    const webAmt = toDecimalString(voucherCheck.rows[0]?.tx_total);
    const status = tallyAmt === webAmt ? "matched" : "mismatch";

    await query(
      `insert into accounting_reconciliation (company_id, reconciliation_type, reference_key, tally_amount, website_amount, status, notes)
       values ($1,'voucher_vs_transaction',$2,$3,$4,$5,$6)`,
      [
        companyId,
        `CHK-${new Date().toISOString().slice(0, 10)}`,
        tallyAmt,
        webAmt,
        status,
        status === "matched"
          ? "Tally vouchers and website transaction totals match exactly."
          : "Difference detected between synchronized vouchers and website transactions. Manual review required.",
      ],
    );

    await logAccountingAudit({
      companyId,
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "reconciliation.checked",
      entityType: "accounting_reconciliation",
      correlationId: auth.correlationId,
      metadata: { tallyAmt, webAmt, status },
    });

    return NextResponse.json({
      success: true,
      tallyAmount: tallyAmt,
      websiteAmount: webAmt,
      status,
    });
  }

  if (action === "update_status") {
    const id = String(body.id ?? "");
    const status = String(body.status ?? "under_review");
    const notes = String(body.notes ?? "").slice(0, 1000);
    await query(
      `update accounting_reconciliation
       set status = $1, notes = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now()
       where id = $4`,
      [status, notes, auth.actor.id, id],
    );
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ success: false, error: "Unsupported reconciliation action" }, { status: 400 });
}
