"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  CONNECTOR_STATUS_META,
  formatDateTimeIN,
  formatINR,
  type DashboardSummary,
} from "@/lib/accounting/types";
import { BarComparisonChart, DistributionListChart } from "./SummaryCharts";

export function DashboardClient({
  variant,
  initialSummary,
  initialAnalytics,
}: {
  variant: "accountant" | "principal" | "admin";
  initialSummary: DashboardSummary;
  initialAnalytics: {
    dailyTrends: { day: string; income: string; expense: string }[];
    monthlyTrends: { month: string; income: string; expense: string }[];
    paymentMethods: { method: string; total: string; count: number }[];
    classWise: { class_name: string; collected: string; pending: string }[];
    forecast?: { isEstimate: boolean; method: string; projectedNextMonthIncome: string };
  };
}) {
  const [summary, setSummary] = useState(initialSummary);
  const [analytics, setAnalytics] = useState(initialAnalytics);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [sRes, aRes] = await Promise.all([
        fetch("/api/v1/accounting/summary"),
        fetch("/api/v1/accounting/analytics"),
      ]);
      if (sRes.ok) {
        const sJson = await sRes.json();
        if (sJson.summary) setSummary(sJson.summary);
      }
      if (aRes.ok) {
        const aJson = await aRes.json();
        setAnalytics({
          dailyTrends: aJson.dailyTrends ?? [],
          monthlyTrends: aJson.monthlyTrends ?? [],
          paymentMethods: aJson.paymentMethods ?? [],
          classWise: aJson.classWise ?? [],
          forecast: aJson.forecast,
        });
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const handler = () => {
      void refresh();
    };
    window.addEventListener("depaul-accounting-update", handler);
    return () => window.removeEventListener("depaul-accounting-update", handler);
  }, [refresh]);

  const statusMeta = CONNECTOR_STATUS_META[summary.tallyStatus] ?? CONNECTOR_STATUS_META.disconnected;

  const cards = [
    { label: "Today's Transactions", value: String(summary.todayTotalTransactions), accent: "border-l-sky-500" },
    { label: "Today's Fee Collection", value: formatINR(summary.todayFeeCollection), accent: "border-l-emerald-500" },
    { label: "Today's New Admissions", value: String(summary.todayNewAdmissions), accent: "border-l-indigo-500" },
    { label: "Today's Admission Fee", value: formatINR(summary.todayAdmissionFeeCollection), accent: "border-l-teal-500" },
    { label: "Today's Tuition Fee", value: formatINR(summary.todayTuitionFeeCollection), accent: "border-l-emerald-600" },
    { label: "Today's Transport Fee", value: formatINR(summary.todayTransportFeeCollection), accent: "border-l-cyan-500" },
    { label: "Today's Exam Fee", value: formatINR(summary.todayExamFeeCollection), accent: "border-l-blue-500" },
    { label: "Today's Other Income", value: formatINR(summary.todayOtherIncome), accent: "border-l-lime-500" },
    { label: "Today's Expenditure", value: formatINR(summary.todayExpenditure), accent: "border-l-rose-500" },
    { label: "Today's Refunds", value: formatINR(summary.todayRefunds), accent: "border-l-orange-500" },
    { label: "Total Outstanding Fees", value: formatINR(summary.totalOutstandingFees), accent: "border-l-amber-500" },
    { label: "Total Cash Balance", value: formatINR(summary.totalCashBalance), accent: "border-l-green-600" },
    { label: "Total Bank Balance", value: formatINR(summary.totalBankBalance), accent: "border-l-blue-700" },
    { label: "Monthly Income", value: formatINR(summary.monthlyIncome), accent: "border-l-emerald-500" },
    { label: "Monthly Expenditure", value: formatINR(summary.monthlyExpenditure), accent: "border-l-red-500" },
    { label: "Pending Approvals", value: String(summary.pendingApprovals), accent: "border-l-amber-600" },
  ];

  const basePath =
    variant === "principal"
      ? "/admin/dashboard/principal"
      : "/admin/dashboard/accountant";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}>
              <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
              Tally: {statusMeta.label}
            </span>
            {summary.activeCompanyName && (
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {summary.activeCompanyName}
              </span>
            )}
            <span className="text-xs text-slate-400">
              Business Date: {summary.businessDate} ({summary.timezone})
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Last successful sync:{" "}
            <strong className="text-slate-700 dark:text-slate-200">
              {summary.lastSuccessfulSyncAt ? formatDateTimeIN(summary.lastSuccessfulSyncAt) : "Never synchronized yet"}
            </strong>
            {summary.pendingSyncRecords > 0 && ` • ${summary.pendingSyncRecords} pending in offline queue`}
            {summary.failedSyncRecords > 0 && ` • ${summary.failedSyncRecords} failed`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <Link
            href="/admin/dashboard/accountant/tally-connector"
            className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
          >
            Tally Connector
          </Link>
        </div>
      </div>

      {summary.isDataStale && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <strong>Sync notice:</strong> Live Tally connector heartbeat is not currently active. Displayed figures reflect the latest synchronized PostgreSQL records only — zero simulated data is shown.
        </div>
      )}

      {/* 16 + 2 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className={`rounded-2xl border border-slate-200 border-l-4 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900 ${c.accent}`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {c.label}
            </p>
            <p className="mt-1.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {c.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        <BarComparisonChart
          title="Daily Collection vs Expenditure (Last 14 Days)"
          subtitle="Verified synchronized records"
          data={analytics.dailyTrends}
          labelKey="day"
          seriesA={{ key: "income", label: "Income", color: "#059669" }}
          seriesB={{ key: "expense", label: "Expenditure", color: "#e11d48" }}
        />
        <BarComparisonChart
          title="Monthly Income vs Expenditure (12 Months)"
          subtitle={
            analytics.forecast
              ? `Next month projection (Estimate — ${analytics.forecast.method}): ${formatINR(analytics.forecast.projectedNextMonthIncome)}`
              : undefined
          }
          data={analytics.monthlyTrends}
          labelKey="month"
          seriesA={{ key: "income", label: "Income", color: "#0284c7" }}
          seriesB={{ key: "expense", label: "Expenditure", color: "#f59e0b" }}
        />
        <DistributionListChart
          title="Payment Method Distribution"
          items={analytics.paymentMethods.map((p) => ({
            label: `${p.method} (${p.count})`,
            value: Number(p.total || 0),
          }))}
        />
        <DistributionListChart
          title="Class-Wise Fee Collection"
          items={analytics.classWise.map((c) => ({
            label: c.class_name,
            value: Number(c.collected || 0),
          }))}
        />
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-2">
        <Link
          href={`${basePath}/today-transactions`}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          Today&apos;s Transactions →
        </Link>
        <Link
          href={`${basePath}/new-admissions`}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          New Admissions →
        </Link>
        <Link
          href={`${basePath}/reports`}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          Financial Reports →
        </Link>
        <Link
          href={`${basePath}/approvals`}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          Approval Requests ({summary.pendingApprovals}) →
        </Link>
      </div>
    </div>
  );
}
