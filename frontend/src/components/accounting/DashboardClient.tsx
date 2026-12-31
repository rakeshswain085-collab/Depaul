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
  const [selectedFyId, setSelectedFyId] = useState<string>(initialSummary.financialYearId ?? "");
  const [refreshing, setRefreshing] = useState(false);

  // "Login to TallyPrime / ERP" activation flow state
  const [tallyBusy, setTallyBusy] = useState(false);
  const [tallyError, setTallyError] = useState<string | null>(null);
  const [activation, setActivation] = useState<{ code: string; expiresAt: string } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const refresh = useCallback(async (fyIdOverride?: string) => {
    setRefreshing(true);
    const fy = fyIdOverride !== undefined ? fyIdOverride : selectedFyId;
    try {
      const sUrl = fy
        ? `/api/v1/accounting/summary?financialYearId=${encodeURIComponent(fy)}`
        : "/api/v1/accounting/summary";
      const [sRes, aRes] = await Promise.all([
        fetch(sUrl),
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
  }, [selectedFyId]);

  useEffect(() => {
    const handler = () => {
      void refresh();
    };
    window.addEventListener("depaul-accounting-update", handler);
    return () => window.removeEventListener("depaul-accounting-update", handler);
  }, [refresh]);

  useEffect(() => {
    if (!activation) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(activation.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activation]);

  async function handleLoginToTally() {
    setTallyBusy(true);
    setTallyError(null);
    try {
      const res = await fetch("/api/v1/accounting/connector/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_activation_code",
          deviceLabel: "School Accountant PC",
          expiresMinutes: 15,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.activationCode) {
        setTallyError(data.error || "Could not generate activation code.");
        return;
      }
      setActivation({ code: data.activationCode, expiresAt: data.expiresAt });
    } catch {
      setTallyError("Network error while contacting server.");
    } finally {
      setTallyBusy(false);
    }
  }

  function handleLaunchConnector() {
    if (typeof window === "undefined") return;
    const serverOrigin = encodeURIComponent(window.location.origin);
    // Custom URI passes ONLY non-secret validated server origin — never the activation code!
    window.location.href = `depaul-tally://activate?server=${serverOrigin}`;
  }

  const statusMeta = CONNECTOR_STATUS_META[summary.tallyStatus] ?? CONNECTOR_STATUS_META.disconnected;

  const cards = [
    { label: "Today's Transactions", value: String(summary.todayTotalTransactions), accent: "border-l-sky-500" },
    { label: "Today's Receipts", value: formatINR(summary.todayReceiptsTotal), accent: "border-l-emerald-500" },
    { label: "Today's Payments", value: formatINR(summary.todayPaymentsTotal), accent: "border-l-rose-500" },
    { label: "Today's Fee Collection", value: formatINR(summary.todayFeeCollection), accent: "border-l-emerald-600" },
    { label: "Today's New Admissions", value: String(summary.todayNewAdmissions), accent: "border-l-indigo-500" },
    { label: "Today's Admission Fee", value: formatINR(summary.todayAdmissionFeeCollection), accent: "border-l-teal-500" },
    { label: "Today's Tuition Fee", value: formatINR(summary.todayTuitionFeeCollection), accent: "border-l-emerald-700" },
    { label: "Today's Transport Fee", value: formatINR(summary.todayTransportFeeCollection), accent: "border-l-cyan-500" },
    { label: "Today's Exam Fee", value: formatINR(summary.todayExamFeeCollection), accent: "border-l-blue-500" },
    { label: "Today's Other Income", value: formatINR(summary.todayOtherIncome), accent: "border-l-lime-500" },
    { label: "Today's Expenditure", value: formatINR(summary.todayExpenditure), accent: "border-l-rose-600" },
    { label: "Today's Refunds", value: formatINR(summary.todayRefunds), accent: "border-l-orange-500" },
    { label: "Total Outstanding Fees", value: formatINR(summary.totalOutstandingFees), accent: "border-l-amber-500" },
    { label: "Total Cash Balance", value: formatINR(summary.totalCashBalance), accent: "border-l-green-600" },
    { label: "Total Bank Balance", value: formatINR(summary.totalBankBalance), accent: "border-l-blue-700" },
    { label: "Monthly Income", value: formatINR(summary.monthlyIncome), accent: "border-l-emerald-500" },
    { label: "Monthly Expenditure", value: formatINR(summary.monthlyExpenditure), accent: "border-l-red-500" },
    { label: "Annual Income (FY)", value: formatINR(summary.annualIncome), accent: "border-l-teal-600" },
    { label: "Annual Expenditure (FY)", value: formatINR(summary.annualExpenditure), accent: "border-l-rose-700" },
    { label: "Pending Approvals", value: String(summary.pendingApprovals), accent: "border-l-amber-600" },
  ];

  const basePath =
    variant === "principal"
      ? "/admin/dashboard/principal"
      : "/admin/dashboard/accountant";

  const countdownLabel = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Status Banner + Login to TallyPrime / ERP CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}>
              <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
              Tally: {statusMeta.label}
            </span>
            {summary.authVerified && (
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                Access Verified
              </span>
            )}
            {summary.activeCompanyName && (
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {summary.activeCompanyName}
              </span>
            )}
            {summary.historicalFyRange && (
              <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                History: {summary.historicalFyRange}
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

        <div className="flex flex-wrap items-center gap-2">
          {/* Financial Year Selector */}
          <select
            aria-label="Financial Year"
            value={selectedFyId}
            onChange={(e) => {
              const nextFy = e.target.value;
              setSelectedFyId(nextFy);
              void refresh(nextFy);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">All Financial Years</option>
            {summary.availableFinancialYears.map((fy) => (
              <option key={fy.id} value={fy.id}>
                {fy.label}{fy.isCurrent ? " (Current)" : ""} — {fy.voucherCount} vouchers
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>

          {variant !== "principal" && (
            <button
              type="button"
              disabled={tallyBusy}
              onClick={handleLoginToTally}
              className="rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-300 disabled:opacity-60"
            >
              {tallyBusy ? "Generating Code..." : "Login to TallyPrime / ERP"}
            </button>
          )}

          <Link
            href="/admin/dashboard/accountant/tally-connector"
            className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700"
          >
            Connector Setup
          </Link>
        </div>
      </div>

      {tallyError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {tallyError}
        </div>
      )}

      {/* Activation Modal / Inline Card */}
      {activation && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/90 p-5 shadow-md dark:border-amber-600 dark:bg-amber-950/40">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Single-Use Tally Connector Activation Code • Expires in {countdownLabel}
              </p>
              <p className="select-all font-mono text-2xl font-black tracking-widest text-slate-900 dark:text-white">
                {activation.code}
              </p>
              <p className="max-w-xl text-xs text-slate-700 dark:text-slate-300">
                1. Click <strong>Launch Tally Connector</strong> (or install it first if not installed). 2. Paste this activation code inside the connector window. 3. Click <strong>Open TallyPrime / ERP</strong> inside the connector and sign in directly inside TallyPrime. Your Tally password is never entered on this website.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleLaunchConnector}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
              >
                Launch Tally Connector
              </button>
              <a
                href="/api/v1/accounting/connector/download"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-center text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Download Connector (.exe)
              </a>
              <button
                type="button"
                onClick={() => setActivation(null)}
                className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Distinct Sync / Data State Notice */}
      {summary.dataState === "disconnected" && (
        <div className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
          <strong>Tally Disconnected:</strong> No authenticated Windows Connector has synced yet. Click <strong>Login to TallyPrime / ERP</strong> to authorize your office computer. No simulated or fabricated figures are shown.
        </div>
      )}
      {summary.dataState === "stale" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <strong>Offline / Stale Sync Notice:</strong> The office Tally Connector is currently offline or delayed. Figures below show previously synchronized PostgreSQL records only (last sync: {summary.lastSuccessfulSyncAt ? formatDateTimeIN(summary.lastSuccessfulSyncAt) : "Never"}).
        </div>
      )}
      {summary.dataState === "incomplete" && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-200">
          <strong>Synchronization In Progress:</strong> Historical or pending records are still uploading ({summary.pendingSyncRecords} queued, {summary.failedSyncRecords} failed). Totals will update automatically as batches complete.
        </div>
      )}
      {summary.dataState === "empty" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          <strong>Connected — Zero Transactions Recorded:</strong> The Tally Connector is online and verified, and zero transactions exist for the selected period/financial year.
        </div>
      )}

      {/* 20 Summary Cards */}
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
