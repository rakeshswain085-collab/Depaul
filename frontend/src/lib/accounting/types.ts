export const ACCOUNTING_ROLES = [
  "Super Admin",
  "Admin",
  "Principal",
  "Accountant",
  "Assistant Accountant",
  "Financial Auditor",
  "Custom Authorized User",
] as const;

export type AccountingRole = (typeof ACCOUNTING_ROLES)[number];

export const ACCOUNTING_PERMISSIONS = [
  "finance.view",
  "finance.payments.view",
  "finance.admissions.view",
  "finance.connector.download",
  "finance.devices.manage",
  "finance.requests.create",
  "finance.expenses.approve",
  "finance.refunds.approve",
  "finance.reports.export",
  "finance.audit.view",
  "finance.settings.manage",
  "finance.permissions.manage",
  "finance.fees.manage",
  "finance.reconcile.manage",
  "finance.budgets.manage",
] as const;

export type AccountingPermission = (typeof ACCOUNTING_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<AccountingPermission, { label: string; description: string }> = {
  "finance.view": {
    label: "View Financial Records",
    description: "View dashboards, ledgers, vouchers, and financial summaries.",
  },
  "finance.payments.view": {
    label: "View Student Payments",
    description: "View student fee assessments, payment history, and receipts.",
  },
  "finance.admissions.view": {
    label: "View Admission Transactions",
    description: "View new student joining fees and admission ledger links.",
  },
  "finance.connector.download": {
    label: "Download Tally Connector",
    description: "Download School-Tally-Connector-Setup.exe installer.",
  },
  "finance.devices.manage": {
    label: "Manage Connected Devices",
    description: "Generate activation codes, pause/resume, and revoke Tally devices.",
  },
  "finance.requests.create": {
    label: "Create Financial Requests",
    description: "Submit expense, refund, concession, and adjustment requests.",
  },
  "finance.expenses.approve": {
    label: "Approve Expenses",
    description: "Approve or reject expense and financial adjustment requests.",
  },
  "finance.refunds.approve": {
    label: "Approve Refunds",
    description: "Approve or reject student fee refund and concession requests.",
  },
  "finance.reports.export": {
    label: "Export Financial Reports",
    description: "Export PDF, Excel, and CSV financial reports.",
  },
  "finance.audit.view": {
    label: "View Audit Logs",
    description: "Inspect immutable financial audit and activity logs.",
  },
  "finance.settings.manage": {
    label: "Manage Accounting Settings",
    description: "Configure timezone, sync intervals, thresholds, and modules.",
  },
  "finance.permissions.manage": {
    label: "Manage User Permissions",
    description: "Assign accounting roles, custom roles, and granular permissions.",
  },
  "finance.fees.manage": {
    label: "Manage Student Fees",
    description: "Manage fee structures, categories, assessments, and mappings.",
  },
  "finance.reconcile.manage": {
    label: "Manage Reconciliation",
    description: "Review and resolve Tally-to-website reconciliation discrepancies.",
  },
  "finance.budgets.manage": {
    label: "Manage Budgets",
    description: "Create and monitor annual income and expense budgets.",
  },
};

export const ROLE_DEFAULT_PERMISSIONS: Record<AccountingRole, AccountingPermission[]> = {
  "Super Admin": [...ACCOUNTING_PERMISSIONS],
  Admin: [...ACCOUNTING_PERMISSIONS],
  Principal: [
    "finance.view",
    "finance.payments.view",
    "finance.admissions.view",
    "finance.expenses.approve",
    "finance.refunds.approve",
    "finance.reports.export",
    "finance.audit.view",
  ],
  Accountant: [
    "finance.view",
    "finance.payments.view",
    "finance.admissions.view",
    "finance.connector.download",
    "finance.devices.manage",
    "finance.requests.create",
    "finance.reports.export",
    "finance.fees.manage",
    "finance.reconcile.manage",
    "finance.budgets.manage",
  ],
  "Assistant Accountant": [
    "finance.view",
    "finance.payments.view",
    "finance.admissions.view",
    "finance.requests.create",
  ],
  "Financial Auditor": [
    "finance.view",
    "finance.payments.view",
    "finance.admissions.view",
    "finance.reports.export",
    "finance.audit.view",
  ],
  "Custom Authorized User": [],
};

export type ConnectorStatus =
  | "connected"
  | "disconnected"
  | "synchronizing"
  | "tally_not_running"
  | "internet_unavailable"
  | "authentication_failed"
  | "update_required"
  | "synchronization_failed"
  | "paused"
  | "revoked";

export const CONNECTOR_STATUS_META: Record<
  ConnectorStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  connected: {
    label: "Connected",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    dotClass: "bg-emerald-500",
  },
  disconnected: {
    label: "Disconnected",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dotClass: "bg-slate-400",
  },
  synchronizing: {
    label: "Synchronizing",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    dotClass: "bg-sky-500 animate-pulse",
  },
  tally_not_running: {
    label: "Tally Not Running",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    dotClass: "bg-amber-500",
  },
  internet_unavailable: {
    label: "Internet Unavailable",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    dotClass: "bg-orange-500",
  },
  authentication_failed: {
    label: "Authentication Failed",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    dotClass: "bg-rose-500",
  },
  update_required: {
    label: "Update Required",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
    dotClass: "bg-purple-500",
  },
  synchronization_failed: {
    label: "Synchronization Failed",
    badgeClass: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
    dotClass: "bg-red-500",
  },
  paused: {
    label: "Paused",
    badgeClass: "bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950/60 dark:text-yellow-300 dark:border-yellow-800",
    dotClass: "bg-yellow-500",
  },
  revoked: {
    label: "Revoked",
    badgeClass: "bg-red-100 text-red-900 border-red-300 dark:bg-red-950 dark:text-red-300 dark:border-red-800",
    dotClass: "bg-red-600",
  },
};

export type FinancialYearOption = {
  id: string;
  companyId: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  voucherCount: number;
};

export type DashboardDataState = "live" | "stale" | "incomplete" | "disconnected" | "empty";

export type DashboardSummary = {
  businessDate: string;
  timezone: string;
  todayTotalTransactions: number;
  todayReceiptsTotal: string;
  todayPaymentsTotal: string;
  todayFeeCollection: string;
  todayNewAdmissions: number;
  todayAdmissionFeeCollection: string;
  todayTuitionFeeCollection: string;
  todayTransportFeeCollection: string;
  todayExamFeeCollection: string;
  todayOtherIncome: string;
  todayExpenditure: string;
  todayRefunds: string;
  totalOutstandingFees: string;
  totalCashBalance: string;
  totalBankBalance: string;
  monthlyIncome: string;
  monthlyExpenditure: string;
  annualIncome: string;
  annualExpenditure: string;
  pendingApprovals: number;
  tallyStatus: ConnectorStatus;
  lastSuccessfulSyncAt: string | null;
  activeCompanyId: string | null;
  activeCompanyName: string | null;
  financialYearId: string | null;
  financialYearLabel: string | null;
  availableFinancialYears: FinancialYearOption[];
  pendingSyncRecords: number;
  failedSyncRecords: number;
  isDataStale: boolean;
  dataState: DashboardDataState;
  authVerified: boolean;
  historicalFyRange: string;
};

export type AccountingNavItem = {
  slug: string;
  title: string;
  section: string;
  href: string;
  requiredPermission?: AccountingPermission;
};

export const ACCOUNTANT_NAV_ITEMS: AccountingNavItem[] = [
  { slug: "dashboard", title: "Dashboard", section: "Overview", href: "/admin/dashboard/accountant" },
  { slug: "tally-connector", title: "Tally ERP Connector", section: "Integration", href: "/admin/dashboard/accountant/tally-connector", requiredPermission: "finance.view" },
  { slug: "today-transactions", title: "Today's Transactions", section: "Transactions", href: "/admin/dashboard/accountant/today-transactions" },
  { slug: "all-transactions", title: "All Transactions", section: "Transactions", href: "/admin/dashboard/accountant/all-transactions" },
  { slug: "new-admissions", title: "New Admissions", section: "Students & Fees", href: "/admin/dashboard/accountant/new-admissions" },
  { slug: "student-fees", title: "Student Fee Management", section: "Students & Fees", href: "/admin/dashboard/accountant/student-fees" },
  { slug: "pending-fees", title: "Pending Fees", section: "Students & Fees", href: "/admin/dashboard/accountant/pending-fees" },
  { slug: "fee-structure", title: "Fee Structure", section: "Students & Fees", href: "/admin/dashboard/accountant/fee-structure" },
  { slug: "receipts", title: "Receipts and Invoices", section: "Students & Fees", href: "/admin/dashboard/accountant/receipts" },
  { slug: "income", title: "Income Management", section: "Accounting", href: "/admin/dashboard/accountant/income" },
  { slug: "expenses", title: "Expense Management", section: "Accounting", href: "/admin/dashboard/accountant/expenses" },
  { slug: "payment-vouchers", title: "Payment Vouchers", section: "Vouchers", href: "/admin/dashboard/accountant/payment-vouchers" },
  { slug: "receipt-vouchers", title: "Receipt Vouchers", section: "Vouchers", href: "/admin/dashboard/accountant/receipt-vouchers" },
  { slug: "journal-vouchers", title: "Journal Vouchers", section: "Vouchers", href: "/admin/dashboard/accountant/journal-vouchers" },
  { slug: "contra-vouchers", title: "Contra Vouchers", section: "Vouchers", href: "/admin/dashboard/accountant/contra-vouchers" },
  { slug: "ledgers", title: "Ledger Management", section: "Accounting", href: "/admin/dashboard/accountant/ledgers" },
  { slug: "cash-bank", title: "Cash and Bank Accounts", section: "Accounting", href: "/admin/dashboard/accountant/cash-bank" },
  { slug: "salary", title: "Salary Management", section: "Operations", href: "/admin/dashboard/accountant/salary" },
  { slug: "refunds", title: "Refund Management", section: "Operations", href: "/admin/dashboard/accountant/refunds" },
  { slug: "reconciliation", title: "Bank Reconciliation", section: "Controls", href: "/admin/dashboard/accountant/reconciliation" },
  { slug: "reports", title: "Financial Reports", section: "Controls", href: "/admin/dashboard/accountant/reports" },
  { slug: "analytics", title: "Analytics & Budgets", section: "Controls", href: "/admin/dashboard/accountant/analytics" },
  { slug: "approvals", title: "Approval Requests", section: "Governance", href: "/admin/dashboard/accountant/approvals" },
  { slug: "sync-history", title: "Synchronization History", section: "Integration", href: "/admin/dashboard/accountant/sync-history" },
  { slug: "notifications", title: "Notifications", section: "Governance", href: "/admin/dashboard/accountant/notifications" },
  { slug: "settings", title: "Settings", section: "Governance", href: "/admin/dashboard/accountant/settings" },
];

export const PRINCIPAL_NAV_ITEMS: AccountingNavItem[] = [
  { slug: "dashboard", title: "Dashboard", section: "Overview", href: "/admin/dashboard/principal" },
  { slug: "today-transactions", title: "Today's Transactions", section: "Monitoring", href: "/admin/dashboard/principal/today-transactions" },
  { slug: "new-admissions", title: "New Student Admissions", section: "Monitoring", href: "/admin/dashboard/principal/new-admissions" },
  { slug: "fee-collection", title: "Fee Collection", section: "Monitoring", href: "/admin/dashboard/principal/fee-collection" },
  { slug: "pending-fees", title: "Pending Fees", section: "Monitoring", href: "/admin/dashboard/principal/pending-fees" },
  { slug: "income-expenses", title: "Income and Expenses", section: "Monitoring", href: "/admin/dashboard/principal/income-expenses" },
  { slug: "reports", title: "Financial Reports", section: "Governance", href: "/admin/dashboard/principal/reports" },
  { slug: "approvals", title: "Approval Requests", section: "Governance", href: "/admin/dashboard/principal/approvals" },
  { slug: "activity", title: "Accountant Activity", section: "Governance", href: "/admin/dashboard/principal/activity" },
  { slug: "notifications", title: "Notifications", section: "Governance", href: "/admin/dashboard/principal/notifications" },
];

export const REPORT_TYPES = [
  { key: "daily_collection", label: "Daily Collection Report" },
  { key: "daily_transaction", label: "Daily Transaction Report" },
  { key: "daily_closing", label: "Daily Closing Report" },
  { key: "monthly_collection", label: "Monthly Collection Report" },
  { key: "annual_collection", label: "Annual Collection Report" },
  { key: "admission_collection", label: "Admission Collection Report" },
  { key: "class_wise_fee", label: "Class-Wise Fee Report" },
  { key: "student_wise_fee", label: "Student-Wise Fee Report" },
  { key: "pending_fee", label: "Pending Fee Report" },
  { key: "income_expenditure", label: "Income and Expenditure Report" },
  { key: "cash_book", label: "Cash Book" },
  { key: "bank_book", label: "Bank Book" },
  { key: "day_book", label: "Day Book" },
  { key: "ledger_statement", label: "Ledger Statements" },
  { key: "salary", label: "Salary Report" },
  { key: "refund", label: "Refund Report" },
  { key: "expense_category", label: "Expense Category Report" },
  { key: "trial_balance", label: "Trial Balance" },
  { key: "profit_loss", label: "Income & Expenditure Statement" },
  { key: "balance_sheet", label: "Balance Sheet" },
  { key: "budget_vs_actual", label: "Budget vs Actual Report" },
  { key: "tally_reconciliation", label: "Tally Reconciliation Report" },
] as const;

export type ReportTypeKey = (typeof REPORT_TYPES)[number]["key"];

export function formatINR(value: string | number | null | undefined): string {
  const num = typeof value === "number" ? value : Number.parseFloat(String(value ?? "0"));
  if (!Number.isFinite(num)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateIN(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function formatDateTimeIN(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function getBusinessDate(timeZone = "Asia/Kolkata"): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function toDecimalString(value: unknown): string {
  const num = typeof value === "number" ? value : Number.parseFloat(String(value ?? "0"));
  if (!Number.isFinite(num)) return "0.00";
  return num.toFixed(2);
}

export function addDecimals(a: string | number, b: string | number): string {
  const ca = Math.round(Number(a || 0) * 100);
  const cb = Math.round(Number(b || 0) * 100);
  return ((ca + cb) / 100).toFixed(2);
}
