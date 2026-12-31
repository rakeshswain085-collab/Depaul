import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";
import { getAccountingSettings } from "@/lib/accounting/queries";
import { toCsvBuffer, toExcelBuffer, toPdfBuffer, type ReportColumn } from "@/lib/accounting/report-exporter";
import { REPORT_TYPES } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

async function buildReportData(reportType: string, dateFrom?: string, dateTo?: string, financialYearId?: string) {
  const args: unknown[] = [];
  const dateWhere: string[] = ["status not in ('cancelled','deleted_in_tally')"];
  if (financialYearId) {
    args.push(financialYearId);
    dateWhere.push(`financial_year_id = $${args.length}`);
  }
  if (dateFrom) {
    args.push(dateFrom);
    dateWhere.push(`transaction_date >= $${args.length}::date`);
  }
  if (dateTo) {
    args.push(dateTo);
    dateWhere.push(`transaction_date <= $${args.length}::date`);
  }

  switch (reportType) {
    case "pending_fee": {
      const { rows } = await query(
        `select s.name as student_name, s.class_name, c.name as category_name,
                a.academic_year, a.net_payable::text, a.paid_amount::text,
                greatest(a.net_payable - a.paid_amount, 0)::text as balance_due,
                a.due_date::text, a.status
         from student_fee_assessments a
         join students s on s.id = a.student_id
         join student_fee_categories c on c.id = a.category_id
         where a.status in ('pending','partial','overdue')
         order by balance_due desc limit 500`,
      );
      const columns: ReportColumn[] = [
        { key: "student_name", label: "Student Name" },
        { key: "class_name", label: "Class" },
        { key: "category_name", label: "Category" },
        { key: "net_payable", label: "Net Payable" },
        { key: "paid_amount", label: "Paid" },
        { key: "balance_due", label: "Balance Due" },
        { key: "status", label: "Status" },
      ];
      return { columns, rows };
    }
    case "admission_collection": {
      const { rows } = await query(
        `select admission_date::text, admission_number, student_name, class_name,
                total_payable::text, total_paid::text,
                greatest(total_payable - total_paid, 0)::text as pending,
                payment_method, receipt_number, payment_status
         from admission_transactions order by admission_date desc limit 500`,
      );
      const columns: ReportColumn[] = [
        { key: "admission_date", label: "Date" },
        { key: "admission_number", label: "Adm No" },
        { key: "student_name", label: "Student" },
        { key: "class_name", label: "Class" },
        { key: "total_payable", label: "Payable" },
        { key: "total_paid", label: "Paid" },
        { key: "pending", label: "Pending" },
        { key: "payment_status", label: "Status" },
      ];
      return { columns, rows };
    }
    case "trial_balance":
    case "balance_sheet":
    case "cash_book":
    case "bank_book": {
      const ledgerFilter =
        reportType === "cash_book"
          ? "and ledger_type = 'cash'"
          : reportType === "bank_book"
            ? "and ledger_type = 'bank'"
            : "";
      const { rows } = await query(
        `select name, parent_group_name, ledger_type,
                opening_balance::text, closing_balance::text
         from accounting_ledgers
         where not is_deleted_in_tally ${ledgerFilter}
         order by name asc limit 500`,
      );
      const columns: ReportColumn[] = [
        { key: "name", label: "Ledger Name" },
        { key: "parent_group_name", label: "Group" },
        { key: "ledger_type", label: "Type" },
        { key: "opening_balance", label: "Opening Balance" },
        { key: "closing_balance", label: "Closing Balance" },
      ];
      return { columns, rows };
    }
    case "tally_reconciliation": {
      const { rows } = await query(
        `select reconciliation_date::text, reconciliation_type, reference_key,
                tally_amount::text, website_amount::text, difference_amount::text, status
         from accounting_reconciliation order by reconciliation_date desc limit 500`,
      );
      const columns: ReportColumn[] = [
        { key: "reconciliation_date", label: "Date" },
        { key: "reconciliation_type", label: "Type" },
        { key: "reference_key", label: "Reference" },
        { key: "tally_amount", label: "Tally Amt" },
        { key: "website_amount", label: "Website Amt" },
        { key: "difference_amount", label: "Difference" },
        { key: "status", label: "Status" },
      ];
      return { columns, rows };
    }
    case "budget_vs_actual": {
      const { rows } = await query(
        `select academic_year, category, budget_type, allocated_amount::text
         from financial_budgets order by academic_year desc, budget_type, category`,
      );
      const columns: ReportColumn[] = [
        { key: "academic_year", label: "Academic Year" },
        { key: "category", label: "Category" },
        { key: "budget_type", label: "Type" },
        { key: "allocated_amount", label: "Allocated" },
      ];
      return { columns, rows };
    }
    default: {
      if (reportType === "salary") dateWhere.push("category = 'Salary'");
      if (reportType === "refund") dateWhere.push("category = 'Refund'");
      if (reportType === "expense_category") dateWhere.push("direction = 'debit'");

      const { rows } = await query(
        `select transaction_date::text, voucher_number, voucher_type,
                student_name, class_name, category, ledger_name,
                payment_method, amount::text, direction, status
         from accounting_transactions
         where ${dateWhere.join(" and ")}
         order by transaction_date desc, created_at desc
         limit 500`,
        args,
      );
      const columns: ReportColumn[] = [
        { key: "transaction_date", label: "Date" },
        { key: "voucher_number", label: "Voucher No" },
        { key: "voucher_type", label: "Type" },
        { key: "category", label: "Category" },
        { key: "ledger_name", label: "Ledger" },
        { key: "payment_method", label: "Method" },
        { key: "amount", label: "Amount" },
        { key: "direction", label: "Dr/Cr" },
        { key: "status", label: "Status" },
      ];
      return { columns, rows };
    }
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") ?? "json";
  const perm = format === "json" ? "finance.view" : "finance.reports.export";
  const auth = await requireAccountingAuth(perm, req);
  if (!auth.ok) return auth.response;

  const reportType = sp.get("type") ?? "daily_collection";
  const dateFrom = sp.get("dateFrom") ?? undefined;
  const dateTo = sp.get("dateTo") ?? undefined;
  const financialYearId = sp.get("financialYearId") ?? undefined;
  const reportMeta = REPORT_TYPES.find((r) => r.key === reportType);
  const title = reportMeta?.label ?? "Financial Report";

  const { columns, rows } = await buildReportData(reportType, dateFrom, dateTo, financialYearId);
  const settings = await getAccountingSettings();

  if (format === "json") {
    return NextResponse.json({
      success: true,
      reportType,
      title,
      columns,
      rows,
      rowCount: rows.length,
      generatedAt: new Date().toISOString(),
      correlationId: auth.correlationId,
    });
  }

  const meta = {
    schoolName: settings.school_name,
    dateRange: dateFrom || dateTo ? `${dateFrom ?? "Start"} to ${dateTo ?? "Today"}` : "All Available Dates",
    financialYear: `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(2)}`,
    generatedAt: new Date().toLocaleString("en-IN", { timeZone: settings.timezone || "Asia/Kolkata" }),
  };

  await Promise.all([
    query(
      `insert into financial_report_exports (report_type, format, date_from, date_to, financial_year_label, row_count, exported_by, exported_by_name)
       values ($1,$2,$3::date,$4::date,$5,$6,$7,$8)`,
      [
        reportType,
        format === "xlsx" ? "xlsx" : format === "pdf" ? "pdf" : "csv",
        dateFrom ?? null,
        dateTo ?? null,
        meta.financialYear,
        rows.length,
        auth.actor.id,
        auth.actor.name,
      ],
    ),
    logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "report.exported",
      entityType: "financial_report_exports",
      entityId: reportType,
      correlationId: auth.correlationId,
      metadata: { format, rowCount: rows.length, dateFrom, dateTo },
    }),
  ]);

  const slug = `${reportType}_${new Date().toISOString().slice(0, 10)}`;

  if (format === "csv") {
    const buf = toCsvBuffer(columns, rows);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "xlsx") {
    const buf = toExcelBuffer(title, columns, rows, meta);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${slug}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const pdfBuf = await toPdfBuffer(title, columns, rows, meta);
  return new NextResponse(new Uint8Array(pdfBuf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${slug}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
