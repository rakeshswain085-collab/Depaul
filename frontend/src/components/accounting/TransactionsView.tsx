"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateIN, formatDateTimeIN, formatINR } from "@/lib/accounting/types";

type TxItem = {
  id: string;
  transaction_date: string;
  voucher_number: string;
  voucher_type: string;
  student_admission_no: string;
  student_name: string;
  class_name: string;
  section: string;
  category: string;
  ledger_name: string;
  payment_method: string;
  amount: string;
  direction: "debit" | "credit";
  status: string;
  source_system: string;
  created_by_name: string;
  last_synced_at: string;
};

export function TransactionsView({
  title,
  subtitle,
  scope = "all",
  fixedVoucherType,
  fixedCategory,
  fixedDirection,
  reportType = "daily_transaction",
}: {
  title: string;
  subtitle?: string;
  scope?: "today" | "all";
  fixedVoucherType?: string;
  fixedCategory?: string;
  fixedDirection?: "debit" | "credit";
  reportType?: string;
}) {
  const [items, setItems] = useState<TxItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState("0.00");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [voucherType, setVoucherType] = useState(fixedVoucherType ?? "");
  const [status, setStatus] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [financialYearId, setFinancialYearId] = useState("");
  const [financialYears, setFinancialYears] = useState<{ id: string; label: string; is_current: boolean }[]>([]);

  useEffect(() => {
    if (scope !== "all") return;
    fetch("/api/v1/accounting/financial-years")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.financialYears) setFinancialYears(d.financialYears);
      })
      .catch(() => {});
  }, [scope]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        scope,
        page: String(page),
        pageSize: "25",
        sortDir,
      });
      if (search.trim()) sp.set("search", search.trim());
      if (financialYearId) sp.set("financialYearId", financialYearId);
      if (dateFrom) sp.set("dateFrom", dateFrom);
      if (dateTo) sp.set("dateTo", dateTo);
      if (paymentMethod) sp.set("paymentMethod", paymentMethod);
      if (voucherType) sp.set("voucherType", voucherType);
      if (fixedCategory) sp.set("category", fixedCategory);
      if (fixedDirection) sp.set("direction", fixedDirection);
      if (status) sp.set("status", status);

      const res = await fetch(`/api/v1/accounting/transactions?${sp.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        setTotalAmount(data.totalAmount ?? "0.00");
        setTotalPages(data.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [scope, page, sortDir, search, financialYearId, dateFrom, dateTo, paymentMethod, voucherType, fixedCategory, fixedDirection, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load();
    window.addEventListener("depaul-accounting-update", handler);
    return () => window.removeEventListener("depaul-accounting-update", handler);
  }, [load]);

  const exportUrl = (fmt: "pdf" | "xlsx" | "csv") => {
    const sp = new URLSearchParams({ type: reportType, format: fmt });
    if (financialYearId) sp.set("financialYearId", financialYearId);
    if (dateFrom) sp.set("dateFrom", dateFrom);
    if (dateTo) sp.set("dateTo", dateTo);
    return `/api/v1/accounting/reports?${sp.toString()}`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href={exportUrl("pdf")}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Export PDF
          </a>
          <a
            href={exportUrl("xlsx")}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Export Excel
          </a>
          <a
            href={exportUrl("csv")}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
          >
            Print Report
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900 print:hidden">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="Search student, voucher, ledger..."
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs lg:col-span-2 dark:border-slate-700 dark:bg-slate-950"
        />
        {scope === "all" && (
          <>
            <select
              aria-label="Financial Year"
              value={financialYearId}
              onChange={(e) => {
                setPage(1);
                setFinancialYearId(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">All Financial Years</option>
              {financialYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {fy.label}{fy.is_current ? " (Current)" : ""}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </>
        )}
        <select
          value={paymentMethod}
          onChange={(e) => {
            setPage(1);
            setPaymentMethod(e.target.value);
          }}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">All Methods</option>
          <option value="Cash">Cash</option>
          <option value="UPI">UPI</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Cheque">Cheque</option>
          <option value="Card">Card</option>
          <option value="Online">Online</option>
        </select>
        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">All Statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="modified">Modified</option>
          <option value="cancelled">Cancelled</option>
          <option value="flagged">Flagged</option>
          <option value="deleted_in_tally">Deleted in Tally</option>
        </select>
        {!fixedVoucherType && (
          <select
            value={voucherType}
            onChange={(e) => {
              setPage(1);
              setVoucherType(e.target.value);
            }}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">All Voucher Types</option>
            <option value="Receipt">Receipt</option>
            <option value="Payment">Payment</option>
            <option value="Journal">Journal</option>
            <option value="Contra">Contra</option>
            <option value="Sales">Sales</option>
            <option value="Purchase">Purchase</option>
            <option value="Credit Note">Credit Note</option>
            <option value="Debit Note">Debit Note</option>
          </select>
        )}
      </div>

      {/* Summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>
          Showing <strong>{items.length}</strong> of <strong>{total}</strong> records
        </span>
        <span>
          Filtered Total:{" "}
          <strong className="text-slate-900 dark:text-white">{formatINR(totalAmount)}</strong>
        </span>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase tracking-wider text-slate-200">
              <tr>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                    className="font-semibold hover:text-amber-300"
                  >
                    Voucher Date {sortDir === "desc" ? "↓" : "↑"}
                  </button>
                </th>
                <th className="px-3 py-2.5">Voucher No / Type</th>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5">Ledger</th>
                <th className="px-3 py-2.5">Method</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Source / Synced</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={`sk-${idx}`} className="animate-pulse">
                    {Array.from({ length: 9 }).map((__, c) => (
                      <td key={c} className="px-3 py-3">
                        <div className="h-3.5 rounded bg-slate-100 dark:bg-slate-800" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    No matching transactions found. Synchronize Tally via the Tally ERP Connector to populate live records.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {formatDateIN(row.transaction_date)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.voucher_number || "—"}
                      </div>
                      <div className="text-[11px] text-slate-500">{row.voucher_type}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      {row.student_name ? (
                        <>
                          <div className="font-medium text-slate-800 dark:text-slate-200">{row.student_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.student_admission_no} {row.class_name && `• ${row.class_name}`}
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{row.category}</td>
                    <td className="max-w-[180px] truncate px-3 py-2.5" title={row.ledger_name}>
                      {row.ledger_name || "—"}
                    </td>
                    <td className="px-3 py-2.5">{row.payment_method}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                      <span className={row.direction === "credit" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>
                        {row.direction === "credit" ? "+" : "-"}
                        {formatINR(row.amount)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {row.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-slate-500">
                      <div>{row.source_system}</div>
                      <div>{formatDateTimeIN(row.last_synced_at)}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs dark:border-slate-800 print:hidden">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700"
          >
            Previous
          </button>
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-slate-700"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
