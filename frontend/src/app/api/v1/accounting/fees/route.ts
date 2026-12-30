import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";
import { toDecimalString } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.payments.view", req);
  if (!auth.ok) return auth.response;

  const view = req.nextUrl.searchParams.get("view") ?? "overview";

  if (view === "structures") {
    const [categories, structures] = await Promise.all([
      query(`select * from student_fee_categories where is_active order by sort_order asc, name asc`),
      query(
        `select s.*, c.name as category_name, c.code as category_code
         from student_fee_structures s
         join student_fee_categories c on c.id = s.category_id
         order by s.academic_year desc, s.class_name asc, c.sort_order asc`,
      ),
    ]);
    return NextResponse.json({ success: true, categories: categories.rows, structures: structures.rows });
  }

  if (view === "pending") {
    const { rows } = await query(
      `select a.id, a.student_id, s.name as student_name, s.login_id, s.class_name, s.section,
              a.academic_year, a.billing_period, c.name as category_name,
              a.base_amount::text, a.discount_amount::text, a.late_fee_amount::text,
              a.net_payable::text, a.paid_amount::text,
              greatest(a.net_payable - a.paid_amount, 0)::text as balance_due,
              a.due_date, a.status
       from student_fee_assessments a
       join students s on s.id = a.student_id
       join student_fee_categories c on c.id = a.category_id
       where a.status in ('pending','partial','overdue')
       order by a.due_date asc nulls last, balance_due desc
       limit 300`,
    );
    return NextResponse.json({ success: true, items: rows });
  }

  if (view === "receipts") {
    const { rows } = await query(
      `select r.id, r.receipt_number, r.issue_date, r.amount::text, r.status,
              s.name as student_name, s.login_id, s.class_name, s.section,
              p.payment_method, p.source_system, v.voucher_number as tally_voucher_number
       from student_fee_receipts r
       join students s on s.id = r.student_id
       join student_fee_payments p on p.id = r.payment_id
       left join accounting_vouchers v on v.id = r.tally_voucher_id
       order by r.issue_date desc, r.created_at desc
       limit 200`,
    );
    return NextResponse.json({ success: true, items: rows });
  }

  if (view === "refunds") {
    const { rows } = await query(
      `select rf.*, s.name as student_name, s.class_name, s.login_id
       from student_fee_refunds rf
       join students s on s.id = rf.student_id
       order by rf.created_at desc limit 200`,
    );
    return NextResponse.json({ success: true, items: rows });
  }

  const [categories, students, assessments, payments] = await Promise.all([
    query(`select * from student_fee_categories where is_active order by sort_order asc`),
    query(`select id, name, login_id, class_name, section, academic_year from students where is_active order by class_name, name limit 200`),
    query(
      `select a.id, a.student_id, s.name as student_name, s.class_name, c.name as category_name,
              a.academic_year, a.billing_period, a.net_payable::text, a.paid_amount::text,
              greatest(a.net_payable - a.paid_amount, 0)::text as balance_due, a.due_date, a.status
       from student_fee_assessments a
       join students s on s.id = a.student_id
       join student_fee_categories c on c.id = a.category_id
       order by a.created_at desc limit 200`,
    ),
    query(
      `select p.id, p.student_id, s.name as student_name, s.class_name, p.payment_date,
              p.amount::text, p.payment_method, p.payment_type, p.source_system, p.status
       from student_fee_payments p
       join students s on s.id = p.student_id
       order by p.payment_date desc, p.created_at desc limit 200`,
    ),
  ]);

  return NextResponse.json({
    success: true,
    categories: categories.rows,
    students: students.rows,
    assessments: assessments.rows,
    payments: payments.rows,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.fees.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "upsert_structure") {
    const academicYear = String(body.academicYear ?? "").trim();
    const className = String(body.className ?? "").trim();
    const categoryId = String(body.categoryId ?? "").trim();
    const amount = toDecimalString(body.amount);
    if (!academicYear || !className || !categoryId) {
      return NextResponse.json({ success: false, error: "Academic year, class, and category are required." }, { status: 400 });
    }
    const { rows } = await query<{ id: string }>(
      `insert into student_fee_structures (academic_year, class_name, category_id, amount, frequency, due_day_of_month, late_fee_amount, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (academic_year, class_name, category_id) do update set
         amount = excluded.amount, frequency = excluded.frequency, due_day_of_month = excluded.due_day_of_month,
         late_fee_amount = excluded.late_fee_amount, updated_at = now()
       returning id`,
      [
        academicYear,
        className,
        categoryId,
        amount,
        String(body.frequency ?? "monthly"),
        body.dueDayOfMonth ? Number(body.dueDayOfMonth) : null,
        toDecimalString(body.lateFeeAmount),
        auth.actor.id,
      ],
    );
    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "fee_structure.saved",
      entityType: "student_fee_structures",
      entityId: rows[0]?.id,
      correlationId: auth.correlationId,
      afterState: { academicYear, className, categoryId, amount },
    });
    return NextResponse.json({ success: true, id: rows[0]?.id });
  }

  if (action === "create_assessment") {
    const studentId = String(body.studentId ?? "").trim();
    const categoryId = String(body.categoryId ?? "").trim();
    const academicYear = String(body.academicYear ?? "").trim();
    const baseAmount = toDecimalString(body.baseAmount);
    if (!studentId || !categoryId || !academicYear) {
      return NextResponse.json({ success: false, error: "Student, category, and academic year are required." }, { status: 400 });
    }
    const { rows } = await query<{ id: string }>(
      `insert into student_fee_assessments (
        student_id, category_id, academic_year, billing_period, base_amount,
        discount_amount, late_fee_amount, due_date, notes, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8::date,$9,$10) returning id`,
      [
        studentId,
        categoryId,
        academicYear,
        String(body.billingPeriod ?? "Annual"),
        baseAmount,
        toDecimalString(body.discountAmount),
        toDecimalString(body.lateFeeAmount),
        body.dueDate ? String(body.dueDate) : null,
        String(body.notes ?? ""),
        auth.actor.id,
      ],
    );
    return NextResponse.json({ success: true, id: rows[0]?.id });
  }

  if (action === "create_category") {
    const code = String(body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
    const name = String(body.name ?? "").trim();
    if (!code || !name) {
      return NextResponse.json({ success: false, error: "Category code and name are required." }, { status: 400 });
    }
    const { rows } = await query<{ id: string }>(
      `insert into student_fee_categories (code, name, frequency, is_admission_fee)
       values ($1,$2,$3,$4) returning id`,
      [code, name, String(body.frequency ?? "custom"), Boolean(body.isAdmissionFee ?? false)],
    );
    return NextResponse.json({ success: true, id: rows[0]?.id });
  }

  return NextResponse.json({ success: false, error: "Unsupported fee action" }, { status: 400 });
}
