import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  createNotification,
  logAccountingAudit,
  publishRealtimeEvent,
  requireAccountingAuth,
} from "@/lib/accounting/auth";
import { toDecimalString } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.admissions.view", req);
  if (!auth.ok) return auth.response;

  const search = (req.nextUrl.searchParams.get("search") ?? "").trim();
  const className = (req.nextUrl.searchParams.get("className") ?? "").trim();

  const where: string[] = [];
  const args: unknown[] = [];
  if (className) {
    args.push(className);
    where.push(`class_name = $${args.length}`);
  }
  if (search) {
    args.push(`%${search}%`);
    where.push(`(admission_number ilike $${args.length} or student_name ilike $${args.length} or receipt_number ilike $${args.length})`);
  }

  const { rows } = await query(
    `select id, admission_number, student_name, class_name, section, admission_date,
            admission_fee::text, registration_fee::text, tuition_fee::text,
            development_fee::text, transport_fee::text, other_fees::text,
            total_payable::text, total_paid::text,
            greatest(total_payable - total_paid, 0)::text as pending_amount,
            payment_method, receipt_number, payment_status, tally_voucher_ref,
            mapping_verified, created_at
     from admission_transactions
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by admission_date desc, created_at desc
     limit 200`,
    args,
  );

  return NextResponse.json({ success: true, items: rows, correlationId: auth.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.fees.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const admissionNumber = String(body.admissionNumber ?? "").trim();
  const studentName = String(body.studentName ?? "").trim();
  const className = String(body.className ?? "").trim();
  const admissionDate = String(body.admissionDate ?? new Date().toISOString().slice(0, 10));

  if (!admissionNumber || !studentName || !className) {
    return NextResponse.json(
      { success: false, error: "Admission number, student name, and class are required." },
      { status: 400 },
    );
  }

  const admissionFee = toDecimalString(body.admissionFee);
  const registrationFee = toDecimalString(body.registrationFee);
  const tuitionFee = toDecimalString(body.tuitionFee);
  const developmentFee = toDecimalString(body.developmentFee);
  const transportFee = toDecimalString(body.transportFee);
  const otherFees = toDecimalString(body.otherFees);
  const totalPayable =
    Number(admissionFee) +
    Number(registrationFee) +
    Number(tuitionFee) +
    Number(developmentFee) +
    Number(transportFee) +
    Number(otherFees);
  const totalPaid = toDecimalString(body.totalPaid);
  const paymentStatus =
    Number(totalPaid) <= 0 ? "pending" : Number(totalPaid) >= totalPayable ? "paid" : "partial";

  const { rows } = await query<{ id: string }>(
    `insert into admission_transactions (
      admission_number, student_name, class_name, section, admission_date,
      admission_fee, registration_fee, tuition_fee, development_fee, transport_fee, other_fees,
      total_paid, payment_method, receipt_number, payment_status, tally_voucher_ref, mapping_verified
    ) values ($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
    on conflict (admission_number) do update set
      student_name = excluded.student_name,
      class_name = excluded.class_name,
      section = excluded.section,
      admission_fee = excluded.admission_fee,
      registration_fee = excluded.registration_fee,
      tuition_fee = excluded.tuition_fee,
      development_fee = excluded.development_fee,
      transport_fee = excluded.transport_fee,
      other_fees = excluded.other_fees,
      total_paid = excluded.total_paid,
      payment_method = excluded.payment_method,
      receipt_number = excluded.receipt_number,
      payment_status = excluded.payment_status,
      tally_voucher_ref = excluded.tally_voucher_ref,
      mapping_verified = excluded.mapping_verified,
      updated_at = now()
    returning id`,
    [
      admissionNumber,
      studentName,
      className,
      String(body.section ?? ""),
      admissionDate,
      admissionFee,
      registrationFee,
      tuitionFee,
      developmentFee,
      transportFee,
      otherFees,
      totalPaid,
      String(body.paymentMethod ?? "Cash"),
      String(body.receiptNumber ?? ""),
      paymentStatus,
      String(body.tallyVoucherRef ?? ""),
      Boolean(body.mappingVerified ?? false),
    ],
  );

  await logAccountingAudit({
    actorId: auth.actor.id,
    actorName: auth.actor.name,
    actorRole: auth.actor.accountingRole,
    action: "admission_transaction.upserted",
    entityType: "admission_transactions",
    entityId: rows[0]?.id,
    correlationId: auth.correlationId,
    afterState: { admissionNumber, studentName, className, totalPaid, paymentStatus },
  });

  await createNotification({
    recipientRole: "all",
    notificationType: "new_admission",
    severity: "info",
    title: `New Admission Recorded: ${studentName}`,
    message: `${className} (${admissionNumber}) — Paid ₹${totalPaid} / Payable ₹${totalPayable.toFixed(2)}.`,
    linkHref: "/admin/dashboard/accountant/new-admissions",
    entityRef: rows[0]?.id,
  });

  await publishRealtimeEvent({
    eventType: "admission_updated",
    payload: { admissionNumber, studentName, className },
  });

  return NextResponse.json({ success: true, id: rows[0]?.id, correlationId: auth.correlationId });
}
