"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ACCOUNTING_PERMISSIONS,
  ACCOUNTING_ROLES,
  PERMISSION_LABELS,
  REPORT_TYPES,
  formatDateIN,
  formatDateTimeIN,
  formatINR,
} from "@/lib/accounting/types";

export function AdmissionsModule() {
  const [items, setItems] = useState<Record<string, string | boolean>[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    admissionNumber: "",
    studentName: "",
    className: "",
    section: "",
    admissionDate: new Date().toISOString().slice(0, 10),
    admissionFee: "0",
    registrationFee: "0",
    tuitionFee: "0",
    developmentFee: "0",
    transportFee: "0",
    otherFees: "0",
    totalPaid: "0",
    paymentMethod: "Cash",
    tallyVoucherRef: "",
  });
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/v1/accounting/admissions?search=${encodeURIComponent(search)}`);
    if (res.ok) setItems((await res.json()).items ?? []);
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/accounting/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    setMsg(res.ok ? "Admission transaction saved." : `Error: ${d.error}`);
    if (res.ok) {
      setForm({ ...form, admissionNumber: "", studentName: "", tallyVoucherRef: "" });
      await load();
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <h2 className="text-xl font-bold">New Student Joining &amp; Admission Transactions</h2>
      {msg && <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900">{msg}</div>}

      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <input required placeholder="Admission Number *" value={form.admissionNumber} onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input required placeholder="Student Name *" value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input required placeholder="Class *" value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input type="date" value={form.admissionDate} onChange={(e) => setForm({ ...form, admissionDate: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input type="number" step="0.01" placeholder="Admission Fee" value={form.admissionFee} onChange={(e) => setForm({ ...form, admissionFee: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input type="number" step="0.01" placeholder="Tuition Fee" value={form.tuitionFee} onChange={(e) => setForm({ ...form, tuitionFee: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input type="number" step="0.01" placeholder="Amount Paid" value={form.totalPaid} onChange={(e) => setForm({ ...form, totalPaid: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input placeholder="Tally Voucher Ref" value={form.tallyVoucherRef} onChange={(e) => setForm({ ...form, tallyVoucherRef: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-2 lg:col-span-4 dark:bg-amber-400 dark:text-slate-950">
          Record / Link Admission Transaction
        </button>
      </form>

      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search admission no, student, receipt..." className="w-full max-w-sm rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="bg-slate-900 text-[11px] uppercase text-slate-200">
            <tr>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5">Adm No</th>
              <th className="px-3 py-2.5">Student / Class</th>
              <th className="px-3 py-2.5 text-right">Payable</th>
              <th className="px-3 py-2.5 text-right">Paid</th>
              <th className="px-3 py-2.5 text-right">Pending</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Tally Ref</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">No admission transactions recorded yet.</td></tr>
            ) : items.map((r) => (
              <tr key={String(r.id)}>
                <td className="px-3 py-2">{formatDateIN(String(r.admission_date))}</td>
                <td className="px-3 py-2 font-mono">{String(r.admission_number)}</td>
                <td className="px-3 py-2"><div className="font-semibold">{String(r.student_name)}</div><div className="text-[11px] text-slate-500">{String(r.class_name)}</div></td>
                <td className="px-3 py-2 text-right">{formatINR(String(r.total_payable))}</td>
                <td className="px-3 py-2 text-right text-emerald-700">{formatINR(String(r.total_paid))}</td>
                <td className="px-3 py-2 text-right text-amber-700">{formatINR(String(r.pending_amount))}</td>
                <td className="px-3 py-2 uppercase">{String(r.payment_status)}</td>
                <td className="px-3 py-2 font-mono text-[11px]">{String(r.tally_voucher_ref || "Unlinked")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FeesModule({ view = "overview" }: { view?: "overview" | "pending" | "structures" | "receipts" | "refunds" }) {
  const [data, setData] = useState<Record<string, unknown[]>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/v1/accounting/fees?view=${view}`);
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, [view]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = ((data.items ?? data.assessments ?? data.structures ?? []) as Record<string, string>[]);
  const titles: Record<string, string> = {
    overview: "Student Fee Management",
    pending: "Pending & Overdue Student Fees",
    structures: "Class-Wise Fee Structures & Categories",
    receipts: "Fee Receipts & Invoices",
    refunds: "Student Fee Refunds",
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{titles[view]}</h2>
        <button type="button" onClick={() => window.print()} className="rounded-lg border px-3 py-1.5 text-xs font-semibold dark:border-slate-700">
          Print View
        </button>
      </div>

      {view === "structures" && Array.isArray(data.categories) && (
        <div className="flex flex-wrap gap-2">
          {(data.categories as Record<string, string>[]).map((c) => (
            <span key={c.id} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-900">
              {c.name} ({c.frequency})
            </span>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <p className="p-8 text-center text-xs text-slate-400">Loading fee records...</p>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-xs text-slate-400">
            No records found for this fee view yet. Assessments and verified Tally fee receipts appear here automatically.
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-900 text-[11px] uppercase text-slate-200">
              <tr>
                {Object.keys(rows[0]).slice(0, 7).map((k) => (
                  <th key={k} className="px-3 py-2.5">{k.replace(/_/g, " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r, i) => (
                <tr key={r.id ?? i}>
                  {Object.keys(rows[0]).slice(0, 7).map((k) => (
                    <td key={k} className="px-3 py-2">
                      {k.includes("amount") || k.includes("payable") || k.includes("due") && !k.includes("date")
                        ? formatINR(r[k])
                        : String(r[k] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function LedgersModule({ filterType }: { filterType?: string }) {
  const [ledgers, setLedgers] = useState<Record<string, string>[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const sp = new URLSearchParams();
    if (filterType) sp.set("type", filterType);
    if (search) sp.set("search", search);
    fetch(`/api/v1/accounting/ledgers?${sp.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setLedgers(d.ledgers ?? []);
          setMappings(d.mappings ?? []);
        }
      });
  }, [filterType, search]);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          {filterType === "cash_bank" ? "Cash & Bank Accounts" : "Ledger Management & Student Mapping"}
        </h2>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ledgers..." className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="bg-slate-900 text-[11px] uppercase text-slate-200">
            <tr>
              <th className="px-3 py-2.5">Ledger Name</th>
              <th className="px-3 py-2.5">Group</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5 text-right">Opening Balance</th>
              <th className="px-3 py-2.5 text-right">Closing Balance</th>
              <th className="px-3 py-2.5">Last Synced</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ledgers.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">No Tally ledgers synchronized yet.</td></tr>
            ) : ledgers.map((l) => (
              <tr key={l.id}>
                <td className="px-3 py-2 font-semibold">{l.name}</td>
                <td className="px-3 py-2">{l.parent_group_name || "—"}</td>
                <td className="px-3 py-2 uppercase text-[11px]">{l.ledger_type}</td>
                <td className="px-3 py-2 text-right">{formatINR(l.opening_balance)}</td>
                <td className="px-3 py-2 text-right font-bold">{formatINR(l.closing_balance)}</td>
                <td className="px-3 py-2 text-[11px] text-slate-500">{formatDateTimeIN(l.synced_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!filterType && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold">Verified Student-to-Ledger Mappings ({mappings.length})</h3>
          <p className="mt-1 text-xs text-slate-500">New Tally ledgers are never auto-classified as students without verified admission number mapping.</p>
          {mappings.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">No student ledger mappings verified yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs">
              {mappings.map((m) => (
                <li key={m.id} className="flex justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800">
                  <span><strong>{m.student_name}</strong> ({m.admission_number})</span>
                  <span className="font-mono text-slate-500">→ {m.tally_ledger_name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ApprovalsModule({ canApprove = true }: { canApprove?: boolean }) {
  const [items, setItems] = useState<Record<string, string>[]>([]);
  const [form, setForm] = useState({ requestType: "expense", title: "", reason: "", requestedAmount: "" });
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/accounting/approvals");
    if (res.ok) setItems((await res.json()).items ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/accounting/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", ...form }),
    });
    const d = await res.json();
    setMsg(res.ok ? `Approval request ${d.requestNumber} submitted.` : `Error: ${d.error}`);
    if (res.ok) {
      setForm({ requestType: "expense", title: "", reason: "", requestedAmount: "" });
      await load();
    }
  }

  async function decide(requestId: string, action: "approve" | "reject") {
    const comments = prompt(`Optional comments to ${action}:`) ?? "";
    const res = await fetch("/api/v1/accounting/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, requestId, comments }),
    });
    const d = await res.json();
    setMsg(res.ok ? `Request ${action}d.` : `Error: ${d.error}`);
    await load();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <h2 className="text-xl font-bold">Financial Approval Requests</h2>
      {msg && <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900">{msg}</div>}

      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <select value={form.requestType} onChange={(e) => setForm({ ...form, requestType: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
          <option value="expense">Large Expense</option>
          <option value="refund">Refund Request</option>
          <option value="fee_concession">Fee Concession</option>
          <option value="scholarship">Scholarship</option>
          <option value="adjustment">Financial Adjustment</option>
          <option value="reconciliation_discrepancy">Reconciliation Discrepancy</option>
        </select>
        <input required placeholder="Request Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input required type="number" step="0.01" placeholder="Amount (INR) *" value={form.requestedAmount} onChange={(e) => setForm({ ...form, requestedAmount: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input required placeholder="Reason / Justification *" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white sm:col-span-2 lg:col-span-4 dark:bg-amber-400 dark:text-slate-950">
          Submit Approval Request
        </button>
      </form>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-400">
            No financial approval requests submitted yet.
          </div>
        ) : items.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-500">{r.request_number}</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">{r.status}</span>
                <span className="text-[11px] uppercase text-slate-400">{r.request_type}</span>
              </div>
              <p className="text-sm font-bold">{r.title} — {formatINR(r.requested_amount)}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">{r.reason}</p>
              <p className="text-[11px] text-slate-400">Submitted by {r.submitted_by_name} • {formatDateTimeIN(r.created_at)}</p>
            </div>
            {canApprove && r.status === "pending" && (
              <div className="flex gap-2">
                <button type="button" onClick={() => decide(r.id, "approve")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">Approve</button>
                <button type="button" onClick={() => decide(r.id, "reject")} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700">Reject</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportsModule() {
  const [selected, setSelected] = useState<string>("daily_collection");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [preview, setPreview] = useState<{ title: string; columns: { key: string; label: string }[]; rows: Record<string, string>[] } | null>(null);

  const buildUrl = (fmt: string) => {
    const sp = new URLSearchParams({ type: selected, format: fmt });
    if (dateFrom) sp.set("dateFrom", dateFrom);
    if (dateTo) sp.set("dateTo", dateTo);
    return `/api/v1/accounting/reports?${sp.toString()}`;
  };

  async function runPreview() {
    const res = await fetch(buildUrl("json"));
    if (res.ok) setPreview(await res.json());
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <h2 className="text-xl font-bold">Financial Reports (22 Reports — PDF, Excel, CSV, Print)</h2>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <select value={selected} onChange={(e) => setSelected(e.target.value)} className="rounded-lg border px-3 py-2 text-xs lg:col-span-2 dark:border-slate-700 dark:bg-slate-950">
          {REPORT_TYPES.map((r) => (
            <option key={r.key} value={r.key}>{r.label}</option>
          ))}
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-lg border px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-lg border px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
          <button type="button" onClick={runPreview} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-amber-400 dark:text-slate-950">Preview Report</button>
          <a href={buildUrl("pdf")} className="rounded-lg border px-4 py-2 text-xs font-semibold dark:border-slate-700">Download PDF</a>
          <a href={buildUrl("xlsx")} className="rounded-lg border px-4 py-2 text-xs font-semibold dark:border-slate-700">Download Excel</a>
          <a href={buildUrl("csv")} className="rounded-lg border px-4 py-2 text-xs font-semibold dark:border-slate-700">Download CSV</a>
          <button type="button" onClick={() => window.print()} className="rounded-lg border px-4 py-2 text-xs font-semibold dark:border-slate-700">Print</button>
        </div>
      </div>

      {preview && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b p-4 dark:border-slate-800">
            <h3 className="text-sm font-bold">{preview.title}</h3>
            <p className="text-xs text-slate-500">{preview.rows.length} rows</p>
          </div>
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-slate-900 text-[11px] uppercase text-slate-200">
              <tr>{preview.columns.map((c) => <th key={c.key} className="px-3 py-2">{c.label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {preview.rows.length === 0 ? (
                <tr><td colSpan={preview.columns.length} className="p-8 text-center text-slate-400">No records for selected criteria.</td></tr>
              ) : preview.rows.map((r, i) => (
                <tr key={i}>{preview.columns.map((c) => <td key={c.key} className="px-3 py-2">{String(r[c.key] ?? "—")}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ReconciliationModule() {
  const [items, setItems] = useState<Record<string, string>[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/accounting/reconciliation");
    if (res.ok) setItems((await res.json()).items ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function runCheck() {
    const res = await fetch("/api/v1/accounting/reconciliation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "run_check" }),
    });
    const d = await res.json();
    setMsg(d.message || `Reconciliation check complete: ${d.status}`);
    await load();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Bank &amp; Tally Reconciliation</h2>
        <button type="button" onClick={runCheck} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-amber-400 dark:text-slate-950">Run Reconciliation Check</button>
      </div>
      {msg && <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900">{msg}</div>}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="bg-slate-900 text-[11px] uppercase text-slate-200">
            <tr>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Ref</th>
              <th className="px-3 py-2.5 text-right">Tally</th>
              <th className="px-3 py-2.5 text-right">Website</th>
              <th className="px-3 py-2.5 text-right">Difference</th>
              <th className="px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr><td colSpan={7} className="p-10 text-center text-slate-400">No reconciliation checks run yet.</td></tr>
            ) : items.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2">{formatDateIN(r.reconciliation_date)}</td>
                <td className="px-3 py-2">{r.reconciliation_type}</td>
                <td className="px-3 py-2 font-mono">{r.reference_key}</td>
                <td className="px-3 py-2 text-right">{formatINR(r.tally_amount)}</td>
                <td className="px-3 py-2 text-right">{formatINR(r.website_amount)}</td>
                <td className="px-3 py-2 text-right font-bold">{formatINR(r.difference_amount)}</td>
                <td className="px-3 py-2 uppercase">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function NotificationsModule() {
  const [items, setItems] = useState<Record<string, string | boolean>[]>([]);
  const load = useCallback(async () => {
    const res = await fetch("/api/v1/accounting/notifications");
    if (res.ok) setItems((await res.json()).items ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Notifications &amp; Financial Alerts</h2>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/v1/accounting/notifications", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "mark_all_read" }),
            });
            await load();
          }}
          className="rounded-lg border px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
        >
          Mark All Read
        </button>
      </div>
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-400">No notifications yet.</div>
        ) : items.map((n) => (
          <div key={String(n.id)} className={`rounded-xl border p-4 text-xs ${n.is_read ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" : "border-amber-300 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-950/30"}`}>
            <div className="flex justify-between">
              <strong className="text-sm">{String(n.title)}</strong>
              <span className="text-slate-400">{formatDateTimeIN(String(n.created_at))}</span>
            </div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{String(n.message)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuditModule() {
  const [items, setItems] = useState<Record<string, string>[]>([]);
  const [search, setSearch] = useState("");
  useEffect(() => {
    fetch(`/api/v1/accounting/audit?search=${encodeURIComponent(search)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setItems(d.items ?? []); });
  }, [search]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Immutable Financial Audit &amp; Activity Logs</h2>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search action, actor, entity..." className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="bg-slate-900 text-[11px] uppercase text-slate-200">
            <tr>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Actor</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Entity</th>
              <th className="px-3 py-2">Correlation ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-400">No audit events recorded yet.</td></tr>
            ) : items.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap px-3 py-2">{formatDateTimeIN(a.created_at)}</td>
                <td className="px-3 py-2 font-medium">{a.actor_name || "System"}</td>
                <td className="px-3 py-2">{a.actor_role || "—"}</td>
                <td className="px-3 py-2 font-mono">{a.action}</td>
                <td className="px-3 py-2">{a.entity_type}</td>
                <td className="px-3 py-2 font-mono text-[10px] text-slate-500">{a.correlation_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsAndPermissionsModule({ showPermissions = false }: { showPermissions?: boolean }) {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/accounting/settings").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setSettings(d.settings); });
    if (showPermissions) {
      fetch("/api/v1/accounting/permissions").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setUsers(d.users ?? []); });
    }
  }, [showPermissions]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    const res = await fetch("/api/v1/accounting/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        schoolName: settings.school_name,
        timezone: settings.timezone,
        syncIntervalSeconds: settings.sync_interval_seconds,
        largeTransactionThreshold: settings.large_transaction_threshold,
        expenseApprovalThreshold: settings.expense_approval_threshold,
        dataRetentionDays: settings.data_retention_days,
      }),
    });
    setMsg(res.ok ? "Accounting settings saved." : "Failed to save settings.");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h2 className="text-xl font-bold">{showPermissions ? "Accounting Settings & Role Permissions" : "Accounting Settings"}</h2>
      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">{msg}</div>}

      {settings && (
        <form onSubmit={saveSettings} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
          <label className="text-xs font-semibold">School Name
            <input value={String(settings.school_name ?? "")} onChange={(e) => setSettings({ ...settings, school_name: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="text-xs font-semibold">Timezone
            <input value={String(settings.timezone ?? "Asia/Kolkata")} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="text-xs font-semibold">Sync Interval (seconds)
            <input type="number" min={10} max={3600} value={String(settings.sync_interval_seconds ?? 30)} onChange={(e) => setSettings({ ...settings, sync_interval_seconds: Number(e.target.value) })} className="mt-1 w-full rounded-lg border px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="text-xs font-semibold">Large Transaction Alert Threshold (INR)
            <input type="number" value={String(settings.large_transaction_threshold ?? 25000)} onChange={(e) => setSettings({ ...settings, large_transaction_threshold: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="text-xs font-semibold">Expense Approval Threshold (INR)
            <input type="number" value={String(settings.expense_approval_threshold ?? 10000)} onChange={(e) => setSettings({ ...settings, expense_approval_threshold: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="text-xs font-semibold">Data Retention (Days)
            <input type="number" min={365} value={String(settings.data_retention_days ?? 2555)} onChange={(e) => setSettings({ ...settings, data_retention_days: Number(e.target.value) })} className="mt-1 w-full rounded-lg border px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white sm:col-span-2 dark:bg-amber-400 dark:text-slate-950">Save Accounting Settings</button>
        </form>
      )}

      {showPermissions && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold">Financial Role &amp; Permission Assignments</h3>
          <p className="mt-1 text-xs text-slate-500">Enforced at both API middleware and PostgreSQL `accounting_has_permission()` function level.</p>
          <div className="mt-4 space-y-3">
            {users.map((u) => (
              <div key={String(u.id)} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
                <div>
                  <div className="font-bold">{String(u.name)}</div>
                  <div className="text-slate-500">{String(u.email)}</div>
                </div>
                <select
                  defaultValue={String(u.accounting_role)}
                  onChange={async (e) => {
                    const res = await fetch("/api/v1/accounting/permissions", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "assign_user", userId: u.id, accountingRole: e.target.value }),
                    });
                    setMsg(res.ok ? `Updated role for ${u.name}.` : "Failed to update role.");
                  }}
                  className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {ACCOUNTING_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t pt-4 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Granular Permission Matrix ({ACCOUNTING_PERMISSIONS.length} Keys)</h4>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ACCOUNTING_PERMISSIONS.map((p) => (
                <div key={p} className="rounded-lg border border-slate-100 p-2.5 text-[11px] dark:border-slate-800">
                  <div className="font-bold">{PERMISSION_LABELS[p].label}</div>
                  <div className="font-mono text-[10px] text-slate-400">{p}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
