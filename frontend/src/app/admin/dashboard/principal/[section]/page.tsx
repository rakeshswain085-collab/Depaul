import { notFound } from "next/navigation";
import { TransactionsView } from "@/components/accounting/TransactionsView";
import {
  AdmissionsModule,
  ApprovalsModule,
  AuditModule,
  FeesModule,
  NotificationsModule,
  ReportsModule,
} from "@/components/accounting/ModulesClient";

export const dynamic = "force-dynamic";

export default async function PrincipalSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;

  switch (section) {
    case "today-transactions":
      return (
        <TransactionsView
          title="Today's Transactions (Read-Only)"
          scope="today"
          reportType="daily_transaction"
        />
      );
    case "new-admissions":
      return <AdmissionsModule />;
    case "fee-collection":
      return (
        <TransactionsView
          title="Fee Collection Monitoring"
          fixedDirection="credit"
          reportType="daily_collection"
        />
      );
    case "pending-fees":
      return <FeesModule view="pending" />;
    case "income-expenses":
      return (
        <TransactionsView
          title="Income & Expenses Summary"
          scope="all"
          reportType="income_expenditure"
        />
      );
    case "reports":
      return <ReportsModule />;
    case "approvals":
      return <ApprovalsModule canApprove={true} />;
    case "activity":
      return <AuditModule />;
    case "notifications":
      return <NotificationsModule />;
    default:
      notFound();
  }
}
