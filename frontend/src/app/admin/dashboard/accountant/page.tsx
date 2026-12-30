import { getAnalyticsData, getDashboardSummary } from "@/lib/accounting/queries";
import { DashboardClient } from "@/components/accounting/DashboardClient";

export const dynamic = "force-dynamic";

export default async function AccountantDashboardPage() {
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
