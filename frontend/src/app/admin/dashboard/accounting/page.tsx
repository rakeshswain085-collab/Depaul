import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveAccountingActor } from "@/lib/accounting/auth";
import { getAnalyticsData, getDashboardSummary } from "@/lib/accounting/queries";
import { DashboardClient } from "@/components/accounting/DashboardClient";
import {
  AuditModule,
  SettingsAndPermissionsModule,
} from "@/components/accounting/ModulesClient";
import { TallyConnectorManager } from "@/components/accounting/TallyConnectorManager";

export const dynamic = "force-dynamic";

export default async function AdminFinancialControlPage() {
  const actor = await resolveAccountingActor(true);
  if (!actor) redirect("/admin/login");

  const [summary, analytics] = await Promise.all([
    getDashboardSummary(),
    getAnalyticsData(),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
            Admin Financial Control Panel
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            School Accounting &amp; Tally ERP Control Center
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Full access to Accountant &amp; Principal portals, Tally Connector device control, RBAC permissions, audit logs, and emergency session revocation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/dashboard/accountant"
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
          >
            Open Accountant Portal →
          </Link>
          <Link
            href="/admin/dashboard/principal"
            className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800"
          >
            Open Principal Portal →
          </Link>
        </div>
      </div>

      <DashboardClient
        variant="admin"
        initialSummary={summary}
        initialAnalytics={{
          dailyTrends: analytics.dailyTrends,
          monthlyTrends: analytics.monthlyTrends,
          paymentMethods: analytics.paymentMethods,
          classWise: analytics.classWise,
          forecast: analytics.forecast,
        }}
      />

      <TallyConnectorManager />
      <SettingsAndPermissionsModule showPermissions={true} />
      <AuditModule />
    </div>
  );
}
