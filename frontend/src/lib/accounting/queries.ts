import "server-only";

import { query } from "@/lib/database";
import { getBusinessDate, toDecimalString, type ConnectorStatus, type DashboardSummary } from "./types";

type TtlEntry<T> = { value: T; expiresAt: number };

declare global {
  // eslint-disable-next-line no-var
  var __depaulAccSettingsCache: TtlEntry<Awaited<ReturnType<typeof fetchAccountingSettings>>> | undefined;
  // eslint-disable-next-line no-var
  var __depaulAccSummaryCache: Map<string, TtlEntry<DashboardSummary>> | undefined;
  // eslint-disable-next-line no-var
  var __depaulAccAnalyticsCache: TtlEntry<unknown> | undefined;
}

async function fetchAccountingSettings() {
  const { rows } = await query<{
    id: string;
    school_name: string;
    timezone: string;
    currency_code: string;
    sync_interval_seconds: number;
    read_only_tally_mode: boolean;
    large_transaction_threshold: string;
    expense_approval_threshold: string;
    duplicate_detection_window_minutes: number;
    data_retention_days: number;
    enabled_modules: Record<string, boolean>;
    latest_connector_version: string;
    min_connector_version: string;
  }>(`select * from accounting_settings where id = 'default'`);

  return (
    rows[0] ?? {
      id: "default",
      school_name: "De-Paul Senior Secondary School",
      timezone: "Asia/Kolkata",
      currency_code: "INR",
      sync_interval_seconds: 30,
      read_only_tally_mode: true,
      large_transaction_threshold: "25000.00",
      expense_approval_threshold: "10000.00",
      duplicate_detection_window_minutes: 15,
      data_retention_days: 2555,
      enabled_modules: {},
      latest_connector_version: "1.0.0",
      min_connector_version: "1.0.0",
    }
  );
}

export async function getAccountingSettings() {
  const cached = globalThis.__depaulAccSettingsCache;
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = await fetchAccountingSettings();
  globalThis.__depaulAccSettingsCache = { value, expiresAt: Date.now() + 60_000 };
  return value;
}

export async function getDashboardSummary(companyId?: string | null): Promise<DashboardSummary> {
  const key = companyId || "all";
  const cache = (globalThis.__depaulAccSummaryCache ??= new Map());
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const settings = await getAccountingSettings();
  const tz = settings.timezone || "Asia/Kolkata";
  const businessDate = getBusinessDate(tz);
  const monthStart = `${businessDate.slice(0, 7)}-01`;

  const companyFilter = companyId ? "and company_id = $1" : "";
  const txParams = companyId ? [companyId, businessDate, monthStart] : [businessDate, monthStart];
  const dateIdx = companyId ? "$2" : "$1";
  const monthIdx = companyId ? "$3" : "$2";

  const [txAgg, balAgg, feesAgg, admAgg, apprAgg, devAgg] = await Promise.all([
    query<{
      today_count: number;
      today_fee_total: string;
      today_adm_fee: string;
      today_tuition: string;
      today_transport: string;
      today_exam: string;
      today_other_inc: string;
      today_exp: string;
      today_refund: string;
      monthly_inc: string;
      monthly_exp: string;
    }>(
      `select
         count(*) filter (where transaction_date = ${dateIdx}::date and status not in ('cancelled','deleted_in_tally'))::int as today_count,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='credit' and status not in ('cancelled','deleted_in_tally') and category like '%Fee%'), 0)::text as today_fee_total,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='credit' and status not in ('cancelled','deleted_in_tally') and category in ('Admission Fee','Registration Fee')), 0)::text as today_adm_fee,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='credit' and status not in ('cancelled','deleted_in_tally') and category = 'Tuition Fee'), 0)::text as today_tuition,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='credit' and status not in ('cancelled','deleted_in_tally') and category = 'Transport Fee'), 0)::text as today_transport,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='credit' and status not in ('cancelled','deleted_in_tally') and category = 'Examination Fee'), 0)::text as today_exam,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='credit' and status not in ('cancelled','deleted_in_tally') and category = 'Other Income'), 0)::text as today_other_inc,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and direction='debit' and status not in ('cancelled','deleted_in_tally') and category in ('Expenditure','Salary')), 0)::text as today_exp,
         coalesce(sum(amount) filter (where transaction_date = ${dateIdx}::date and status not in ('cancelled','deleted_in_tally') and category = 'Refund'), 0)::text as today_refund,
         coalesce(sum(amount) filter (where transaction_date >= ${monthIdx}::date and direction='credit' and category <> 'Contra' and status not in ('cancelled','deleted_in_tally')), 0)::text as monthly_inc,
         coalesce(sum(amount) filter (where transaction_date >= ${monthIdx}::date and direction='debit' and status not in ('cancelled','deleted_in_tally') and category in ('Expenditure','Salary')), 0)::text as monthly_exp
       from accounting_transactions
       where 1=1 ${companyFilter}`,
      txParams,
    ),
    query<{ cash_balance: string; bank_balance: string }>(
      `select
         coalesce(sum(closing_balance) filter (where ledger_type='cash' and not is_deleted_in_tally), 0)::text as cash_balance,
         coalesce(sum(closing_balance) filter (where ledger_type='bank' and not is_deleted_in_tally), 0)::text as bank_balance
       from accounting_ledgers
       where 1=1 ${companyFilter}`,
      companyId ? [companyId] : [],
    ),
    query<{ outstanding: string }>(
      `select coalesce(sum(greatest(net_payable - paid_amount, 0)), 0)::text as outstanding
       from student_fee_assessments
       where status in ('pending','partial','overdue')`,
    ),
    query<{ today_admissions: number; today_adm_paid: string }>(
      `select
         count(*) filter (where admission_date = $1::date)::int as today_admissions,
         coalesce(sum(total_paid) filter (where admission_date = $1::date), 0)::text as today_adm_paid
       from admission_transactions`,
      [businessDate],
    ),
    query<{ pending_approvals: number }>(
      `select count(*)::int as pending_approvals
       from accounting_approval_requests
       where status in ('pending','under_review')`,
    ),
    query<{
      status: ConnectorStatus;
      last_heartbeat_at: string | null;
      last_successful_sync_at: string | null;
      tally_company_name: string | null;
      pending_records: number;
      failed_records: number;
    }>(
      `select status, last_heartbeat_at, last_successful_sync_at, tally_company_name, pending_records, failed_records
       from accounting_connector_devices
       where not is_revoked
       order by last_heartbeat_at desc nulls last, created_at desc
       limit 1`,
    ),
  ]);

  const tx = txAgg.rows[0];
  const bal = balAgg.rows[0];
  const dev = devAgg.rows[0];

  // Never show "connected" unless heartbeat was received recently (< 2x sync interval + 60s grace)
  const heartbeatAgeMs = dev?.last_heartbeat_at
    ? Date.now() - new Date(dev.last_heartbeat_at).getTime()
    : Number.POSITIVE_INFINITY;
  const staleThresholdMs = Math.max(settings.sync_interval_seconds * 3 * 1000, 120_000);
  const derivedStatus: ConnectorStatus = !dev
    ? "disconnected"
    : dev.status === "connected" && heartbeatAgeMs > staleThresholdMs
      ? "disconnected"
      : dev.status;

  const isDataStale =
    !dev?.last_successful_sync_at ||
    Date.now() - new Date(dev.last_successful_sync_at).getTime() > staleThresholdMs;

  const admFeeFromLedger = Number(tx?.today_adm_fee ?? 0);
  const admFeeFromTable = Number(admAgg.rows[0]?.today_adm_paid ?? 0);

  const summary: DashboardSummary = {
    businessDate,
    timezone: tz,
    todayTotalTransactions: tx?.today_count ?? 0,
    todayFeeCollection: toDecimalString(tx?.today_fee_total),
    todayNewAdmissions: admAgg.rows[0]?.today_admissions ?? 0,
    todayAdmissionFeeCollection: toDecimalString(Math.max(admFeeFromLedger, admFeeFromTable)),
    todayTuitionFeeCollection: toDecimalString(tx?.today_tuition),
    todayTransportFeeCollection: toDecimalString(tx?.today_transport),
    todayExamFeeCollection: toDecimalString(tx?.today_exam),
    todayOtherIncome: toDecimalString(tx?.today_other_inc),
    todayExpenditure: toDecimalString(tx?.today_exp),
    todayRefunds: toDecimalString(tx?.today_refund),
    totalOutstandingFees: toDecimalString(feesAgg.rows[0]?.outstanding),
    totalCashBalance: toDecimalString(bal?.cash_balance),
    totalBankBalance: toDecimalString(bal?.bank_balance),
    monthlyIncome: toDecimalString(tx?.monthly_inc),
    monthlyExpenditure: toDecimalString(tx?.monthly_exp),
    pendingApprovals: apprAgg.rows[0]?.pending_approvals ?? 0,
    tallyStatus: derivedStatus,
    lastSuccessfulSyncAt: dev?.last_successful_sync_at ?? null,
    activeCompanyName: dev?.tally_company_name || null,
    pendingSyncRecords: dev?.pending_records ?? 0,
    failedSyncRecords: dev?.failed_records ?? 0,
    isDataStale,
  };
  cache.set(key, { value: summary, expiresAt: Date.now() + 20_000 });
  return summary;
}

export type TransactionQueryParams = {
  companyId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  className?: string;
  category?: string;
  paymentMethod?: string;
  voucherType?: string;
  status?: string;
  direction?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
};

export async function listTransactions(p: TransactionQueryParams) {
  const page = Math.max(1, Number(p.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(p.pageSize ?? 25)));
  const offset = (page - 1) * pageSize;

  const where: string[] = [];
  const args: unknown[] = [];
  const add = (clause: string, val: unknown) => {
    args.push(val);
    where.push(clause.replace("?", `$${args.length}`));
  };

  if (p.companyId) add("company_id = ?", p.companyId);
  if (p.dateFrom) add("transaction_date >= ?::date", p.dateFrom);
  if (p.dateTo) add("transaction_date <= ?::date", p.dateTo);
  if (p.className) add("class_name = ?", p.className);
  if (p.category) add("category = ?", p.category);
  if (p.paymentMethod) add("payment_method = ?", p.paymentMethod);
  if (p.voucherType) add("voucher_type = ?", p.voucherType);
  if (p.status) add("status = ?", p.status);
  if (p.direction) add("direction = ?", p.direction);
  if (p.search && p.search.trim()) {
    const q = `%${p.search.trim()}%`;
    args.push(q);
    const idx = `$${args.length}`;
    where.push(
      `(voucher_number ilike ${idx} or student_name ilike ${idx} or student_admission_no ilike ${idx} or ledger_name ilike ${idx} or notes ilike ${idx})`,
    );
  }

  const whereSql = where.length ? `where ${where.join(" and ")}` : "";
  const allowedSort: Record<string, string> = {
    transaction_date: "transaction_date",
    amount: "amount",
    voucher_type: "voucher_type",
    category: "category",
    status: "status",
    last_synced_at: "last_synced_at",
  };
  const sortCol = allowedSort[p.sortBy ?? ""] ?? "transaction_date";
  const sortDir = p.sortDir === "asc" ? "asc" : "desc";

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: number; total_amount: string }>(
      `select count(*)::int as total, coalesce(sum(amount), 0)::text as total_amount
       from accounting_transactions ${whereSql}`,
      args,
    ),
    query(
      `select id, company_id, voucher_id, student_id, transaction_date, transaction_time,
              voucher_number, voucher_type, student_admission_no, student_name, class_name,
              section, category, ledger_name, payment_method, amount::text, direction,
              status, source_system, created_by_name, notes, anomaly_flags, last_synced_at
       from accounting_transactions
       ${whereSql}
       order by ${sortCol} ${sortDir}, created_at desc
       limit ${pageSize} offset ${offset}`,
      args,
    ),
  ]);

  return {
    items: rowsRes.rows,
    total: countRes.rows[0]?.total ?? 0,
    totalAmount: toDecimalString(countRes.rows[0]?.total_amount),
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil((countRes.rows[0]?.total ?? 0) / pageSize)),
  };
}

export async function getAnalyticsData() {
  const cached = globalThis.__depaulAccAnalyticsCache;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as {
      dailyTrends: { day: string; income: string; expense: string }[];
      monthlyTrends: { month: string; income: string; expense: string }[];
      paymentMethods: { method: string; total: string; count: number }[];
      classWise: { class_name: string; collected: string; pending: string }[];
      expenseCategories: { category: string; total: string }[];
      budgets: { id: string; academic_year: string; category: string; budget_type: string; allocated_amount: string }[];
      forecast: { isEstimate: boolean; method: string; projectedNextMonthIncome: string };
    };
  }

  const [dailyTrends, monthlyTrends, paymentMethods, classWise, expenseCategories, budgets] =
    await Promise.all([
      query<{ day: string; income: string; expense: string }>(
        `select transaction_date::text as day,
                coalesce(sum(amount) filter (where direction='credit'), 0)::text as income,
                coalesce(sum(amount) filter (where direction='debit' and category in ('Expenditure','Salary')), 0)::text as expense
         from accounting_transactions
         where transaction_date >= current_date - interval '29 days'
           and status not in ('cancelled','deleted_in_tally')
         group by transaction_date
         order by transaction_date asc`,
      ),
      query<{ month: string; income: string; expense: string }>(
        `select to_char(date_trunc('month', transaction_date), 'YYYY-MM') as month,
                coalesce(sum(amount) filter (where direction='credit'), 0)::text as income,
                coalesce(sum(amount) filter (where direction='debit' and category in ('Expenditure','Salary')), 0)::text as expense
         from accounting_transactions
         where transaction_date >= date_trunc('month', current_date) - interval '11 months'
           and status not in ('cancelled','deleted_in_tally')
         group by 1
         order by 1 asc`,
      ),
      query<{ method: string; total: string; count: number }>(
        `select payment_method as method, coalesce(sum(amount), 0)::text as total, count(*)::int as count
         from accounting_transactions
         where direction='credit' and status not in ('cancelled','deleted_in_tally')
         group by payment_method
         order by sum(amount) desc`,
      ),
      query<{ class_name: string; collected: string; pending: string }>(
        `select s.class_name,
                coalesce(sum(a.paid_amount), 0)::text as collected,
                coalesce(sum(greatest(a.net_payable - a.paid_amount, 0)), 0)::text as pending
         from student_fee_assessments a
         join students s on s.id = a.student_id
         where a.status <> 'cancelled'
         group by s.class_name
         order by s.class_name asc`,
      ),
      query<{ category: string; total: string }>(
        `select category, coalesce(sum(amount), 0)::text as total
         from accounting_transactions
         where direction='debit' and status not in ('cancelled','deleted_in_tally')
         group by category
         order by sum(amount) desc`,
      ),
      query<{ id: string; academic_year: string; category: string; budget_type: string; allocated_amount: string }>(
        `select id, academic_year, category, budget_type, allocated_amount::text
         from financial_budgets
         order by academic_year desc, budget_type, category`,
      ),
    ]);

  // Simple transparent linear moving-average revenue forecast (clearly labeled as Estimate)
  const monthlyIncomeNums = monthlyTrends.rows.map((r) => Number(r.income || 0));
  const recent = monthlyIncomeNums.slice(-3);
  const forecastMonthlyIncome =
    recent.length > 0
      ? (recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(2)
      : "0.00";

  const result = {
    dailyTrends: dailyTrends.rows,
    monthlyTrends: monthlyTrends.rows,
    paymentMethods: paymentMethods.rows,
    classWise: classWise.rows,
    expenseCategories: expenseCategories.rows,
    budgets: budgets.rows,
    forecast: {
      isEstimate: true,
      method: recent.length > 0 ? `${recent.length}-month moving average` : "Insufficient history",
      projectedNextMonthIncome: forecastMonthlyIncome,
    },
  };
  globalThis.__depaulAccAnalyticsCache = { value: result, expiresAt: Date.now() + 30_000 };
  return result;
}
