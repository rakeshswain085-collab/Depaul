import { notFound } from "next/navigation";
import { TallyConnectorManager } from "@/components/accounting/TallyConnectorManager";
import { TransactionsView } from "@/components/accounting/TransactionsView";
import {
  AdmissionsModule,
  ApprovalsModule,
  FeesModule,
  LedgersModule,
  NotificationsModule,
  ReconciliationModule,
  ReportsModule,
  SettingsAndPermissionsModule,
} from "@/components/accounting/ModulesClient";
import { getAnalyticsData, getDashboardSummary } from "@/lib/accounting/queries";
import { DashboardClient } from "@/components/accounting/DashboardClient";

export const dynamic = "force-dynamic";

export default async function AccountantSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;

  switch (section) {
    case "tally-connector":
    case "sync-history":
      return <TallyConnectorManager />;
    case "today-transactions":
      return (
        <TransactionsView
          title="Today's Transactions"
          subtitle="All authorized accounting entries for the current school business date (Asia/Kolkata)."
          scope="today"
          reportType="daily_transaction"
        />
      );
    case "all-transactions":
      return (
        <TransactionsView
          title="All Transactions"
          subtitle="Complete historical ledger synced from Tally ERP 9 / TallyPrime."
          scope="all"
          reportType="daily_transaction"
        />
      );
    case "new-admissions":
      return <AdmissionsModule />;
    case "student-fees":
      return <FeesModule view="overview" />;
    case "pending-fees":
      return <FeesModule view="pending" />;
    case "fee-structure":
      return <FeesModule view="structures" />;
    case "receipts":
      return <FeesModule view="receipts" />;
    case "refunds":
      return <FeesModule view="refunds" />;
    case "income":
      return (
        <TransactionsView
          title="Income Management"
          subtitle="All credit/income receipts recorded in Tally."
          fixedDirection="credit"
          reportType="monthly_collection"
        />
      );
    case "expenses":
      return (
        <TransactionsView
          title="Expense Management"
          subtitle="All expenditure and payment entries synced from Tally."
          fixedDirection="debit"
          reportType="expense_category"
        />
      );
    case "payment-vouchers":
      return <TransactionsView title="Payment Vouchers" fixedVoucherType="Payment" />;
    case "receipt-vouchers":
      return <TransactionsView title="Receipt Vouchers" fixedVoucherType="Receipt" />;
    case "journal-vouchers":
      return <TransactionsView title="Journal Vouchers" fixedVoucherType="Journal" />;
    case "contra-vouchers":
      return <TransactionsView title="Contra Vouchers" fixedVoucherType="Contra" />;
    case "ledgers":
      return <LedgersModule />;
    case "cash-bank":
      return <LedgersModule filterType="cash_bank" />;
    case "salary":
      return (
        <TransactionsView
          title="Salary Management"
          subtitle="Synchronized payroll and salary disbursements."
          fixedCategory="Salary"
          reportType="salary"
        />
      );
    case "reconciliation":
      return <ReconciliationModule />;
    case "reports":
      return <ReportsModule />;
    case "analytics": {
      const [summary, analytics] = await Promise.all([
        getDashboardSummary(),
        getAnalyticsData(),
      ]);
      return (
        <DashboardClient
          variant="accountant"
          initialSummary={summary}
          initialAnalytics={{
            dailyTrends: analytics.dailyTrends,
            monthlyTrends: analytics.monthlyTrends,
            paymentMethods: analytics.paymentMethods,
            classWise: analytics.classWise,
            forecast: analytics.forecast,
          }}
        />
      );
    }
    case "approvals":
      return <ApprovalsModule canApprove={true} />;
    case "notifications":
      return <NotificationsModule />;
    case "settings":
      return <SettingsAndPermissionsModule showPermissions={false} />;
    default:
      notFound();
  }
}
