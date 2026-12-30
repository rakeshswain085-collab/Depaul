import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const typeFilter = req.nextUrl.searchParams.get("type");
  const search = (req.nextUrl.searchParams.get("search") ?? "").trim();

  const where: string[] = ["not is_deleted_in_tally"];
  const args: unknown[] = [];
  if (typeFilter === "cash_bank") {
    where.push("ledger_type in ('cash','bank')");
  } else if (typeFilter) {
    args.push(typeFilter);
    where.push(`ledger_type = $${args.length}`);
  }
  if (search) {
    args.push(`%${search}%`);
    where.push(`(name ilike $${args.length} or parent_group_name ilike $${args.length})`);
  }

  const [ledgers, groups, mappings, unmatchedStudents] = await Promise.all([
    query(
      `select id, company_id, name, alias, parent_group_name, ledger_type,
              opening_balance::text, closing_balance::text, bank_account_no_masked,
              ifsc_code, is_active, synced_at
       from accounting_ledgers
       where ${where.join(" and ")}
       order by name asc limit 300`,
      args,
    ),
    query(`select id, name, parent_group_name, primary_group_type, is_revenue from accounting_groups order by name asc limit 200`),
    query(
      `select m.id, m.company_id, m.student_id, m.tally_ledger_name, m.admission_number,
              m.verification_status, m.verified_at, s.name as student_name, s.class_name, s.section
       from student_ledger_mappings m
       join students s on s.id = m.student_id
       order by m.created_at desc limit 200`,
    ),
    query(
      `select id, name, login_id, class_name, section, academic_year
       from students
       where is_active and id not in (select student_id from student_ledger_mappings)
       order by class_name, name limit 200`,
    ),
  ]);

  return NextResponse.json({
    success: true,
    ledgers: ledgers.rows,
    groups: groups.rows,
    mappings: mappings.rows,
    unmatchedStudents: unmatchedStudents.rows,
    correlationId: auth.correlationId,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.fees.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const companyId = String(body.companyId ?? "");
  const studentId = String(body.studentId ?? "");
  const tallyLedgerName = String(body.tallyLedgerName ?? "").trim();
  const admissionNumber = String(body.admissionNumber ?? "").trim();

  if (!companyId || !studentId || !tallyLedgerName || !admissionNumber) {
    return NextResponse.json(
      { success: false, error: "Company, student, Tally ledger name, and admission number are required." },
      { status: 400 },
    );
  }

  const res = await query(
    `insert into student_ledger_mappings (
      company_id, student_id, tally_ledger_name, admission_number,
      verification_status, verified_by, verified_at
    ) values ($1,$2,$3,$4,'verified',$5,now())
    on conflict (company_id, student_id) do update set
      tally_ledger_name = excluded.tally_ledger_name,
      admission_number = excluded.admission_number,
      verification_status = 'verified',
      verified_by = excluded.verified_by,
      verified_at = now(),
      updated_at = now()
    returning id`,
    [companyId, studentId, tallyLedgerName, admissionNumber, auth.actor.id],
  );

  await logAccountingAudit({
    companyId,
    actorId: auth.actor.id,
    actorName: auth.actor.name,
    actorRole: auth.actor.accountingRole,
    action: "student_ledger_mapping.verified",
    entityType: "student_ledger_mappings",
    entityId: res.rows[0]?.id,
    correlationId: auth.correlationId,
    afterState: { studentId, tallyLedgerName, admissionNumber },
  });

  return NextResponse.json({ success: true, id: res.rows[0]?.id, correlationId: auth.correlationId });
}
