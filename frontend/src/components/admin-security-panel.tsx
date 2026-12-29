"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type {
  AiProviderPreference,
  AllowedDeepSeekModel,
  AllowedNvidiaModel,
  BlockedIpRecord,
  SecurityAiPublicStatus,
} from "@/lib/security-ai";
import type {
  SecurityAuditReport,
  SecurityCheckStatus,
  SecuritySeverity,
} from "@/lib/security-audit";

type Props = {
  initialReport: SecurityAuditReport;
  initialAiStatus: SecurityAiPublicStatus;
  initialBlockedIps: BlockedIpRecord[];
  currentAdminId: string;
};

const CHECK_BADGE: Record<SecurityCheckStatus, string> = {
  pass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  warn: "bg-amber-100 text-amber-800 border-amber-200",
  fail: "bg-red-100 text-red-800 border-red-200",
};

const CHECK_LABEL: Record<SecurityCheckStatus, string> = {
  pass: "PASSED",
  warn: "WARNING",
  fail: "CRITICAL",
};

const SEVERITY_BADGE: Record<SecuritySeverity, string> = {
  info: "bg-slate-100 text-slate-700",
  warning: "bg-amber-100 text-amber-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

const AI_THREAT_BADGE: Record<string, string> = {
  none: "bg-emerald-100 text-emerald-800",
  low: "bg-sky-100 text-sky-800",
  elevated: "bg-amber-100 text-amber-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "Never";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function AdminSecurityPanel({
  initialReport,
  initialAiStatus,
  initialBlockedIps,
  currentAdminId,
}: Props) {
  const router = useRouter();
  const [report, setReport] = useState<SecurityAuditReport>(initialReport);
  const [aiStatus, setAiStatus] =
    useState<SecurityAiPublicStatus>(initialAiStatus);
  const [blockedIps, setBlockedIps] =
    useState<BlockedIpRecord[]>(initialBlockedIps);

  // AI configuration form state
  const [nvidiaApiKey, setNvidiaApiKey] = useState("");
  const [nvidiaModel, setNvidiaModel] = useState<AllowedNvidiaModel>(
    initialAiStatus.nvidiaModel,
  );
  const [deepseekApiKey, setDeepseekApiKey] = useState("");
  const [deepSeekModel, setDeepSeekModel] = useState<AllowedDeepSeekModel>(
    initialAiStatus.deepSeekModel,
  );
  const [preferredProvider, setPreferredProvider] =
    useState<AiProviderPreference>(initialAiStatus.preferredProvider);
  const [autoDefendEnabled, setAutoDefendEnabled] = useState(
    initialAiStatus.autoDefendEnabled,
  );
  const [autoBlockIpEnabled, setAutoBlockIpEnabled] = useState(
    initialAiStatus.autoBlockIpEnabled,
  );
  const [autoHealContentEnabled, setAutoHealContentEnabled] = useState(
    initialAiStatus.autoHealContentEnabled,
  );
  const [autoLockSuspiciousAdmin, setAutoLockSuspiciousAdmin] = useState(
    initialAiStatus.autoLockSuspiciousAdmin,
  );

  // Manual IP block input
  const [manualBlockIp, setManualBlockIp] = useState("");
  const [manualBlockReason, setManualBlockReason] = useState("");

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: "amber" | "red";
    actionKey: string;
    payload: Record<string, unknown>;
  } | null>(null);
  const [checkFilter, setCheckFilter] = useState<"all" | "issues" | "pass">(
    "all",
  );
  const [severityFilter, setSeverityFilter] = useState<
    "all" | "alerts" | SecuritySeverity
  >("all");

  async function runAction(
    actionKey: string,
    payload: Record<string, unknown>,
  ): Promise<boolean> {
    setBusyAction(actionKey);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status === 401) {
        setError("Admin session expired. Redirecting to login…");
        router.push("/admin/login");
        router.refresh();
        return false;
      }
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Security action failed.");
      }
      if (data.signedOutSelf) {
        router.push("/admin/login");
        router.refresh();
        return true;
      }
      if (data.report) setReport(data.report);
      if (data.aiStatus) {
        setAiStatus(data.aiStatus);
        setNvidiaModel(data.aiStatus.nvidiaModel);
        setDeepSeekModel(data.aiStatus.deepSeekModel);
        setPreferredProvider(data.aiStatus.preferredProvider);
        setAutoDefendEnabled(data.aiStatus.autoDefendEnabled);
        setAutoBlockIpEnabled(data.aiStatus.autoBlockIpEnabled);
        setAutoHealContentEnabled(data.aiStatus.autoHealContentEnabled);
        setAutoLockSuspiciousAdmin(data.aiStatus.autoLockSuspiciousAdmin);
      }
      if (Array.isArray(data.blockedIps)) {
        setBlockedIps(data.blockedIps);
      }
      if (data.message) {
        setMessage(data.message);
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Security action failed.");
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveAiConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await runAction("save-ai-config", {
      action: "save-ai-config",
      nvidiaApiKey: nvidiaApiKey.trim() || undefined,
      nvidiaModel,
      deepseekApiKey: deepseekApiKey.trim() || undefined,
      deepSeekModel,
      preferredProvider,
      autoDefendEnabled,
      autoBlockIpEnabled,
      autoHealContentEnabled,
      autoLockSuspiciousAdmin,
    });
    if (ok) {
      setNvidiaApiKey("");
      setDeepseekApiKey("");
    }
  }

  async function handleManualBlockIp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manualBlockIp.trim()) return;
    const ok = await runAction("manual-block-ip", {
      action: "block-ip",
      ipAddress: manualBlockIp.trim(),
      reason: manualBlockReason.trim() || "Manually blocked by Super Admin",
    });
    if (ok) {
      setManualBlockIp("");
      setManualBlockReason("");
    }
  }

  function handleDownloadReport() {
    setError("");
    try {
      const blob = new Blob(
        [JSON.stringify({ report, aiStatus, blockedIps }, null, 2)],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `school-security-audit-${report.scannedAt.slice(0, 10)}.json`;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Security audit report exported as JSON.");
    } catch {
      setError("Unable to export JSON report in this browser.");
    }
  }

  const filteredChecks = report.checks.filter((check) => {
    if (checkFilter === "issues") return check.status !== "pass";
    if (checkFilter === "pass") return check.status === "pass";
    return true;
  });

  const filteredEvents = report.recentEvents.filter((event) => {
    if (severityFilter === "all") return true;
    if (severityFilter === "alerts") return event.severity !== "info";
    return event.severity === severityFilter;
  });

  const scoreRingColor =
    report.status === "secure"
      ? "border-emerald-500 text-emerald-700 bg-emerald-50"
      : report.status === "warning"
        ? "border-amber-500 text-amber-800 bg-amber-50"
        : "border-red-500 text-red-700 bg-red-50";

  const latestAi = aiStatus.lastAiAnalysis;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
            Cyber Defense &amp; Autonomous AI Protection
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Security &amp; Breach Check
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">
            Monitor hacking attempts, brute-force logins, XSS/SQLi tampering,
            and database protection—powered by NVIDIA NIM &amp; DeepSeek AI
            automatic threat defense and content self-correction.
          </p>
          <p suppressHydrationWarning className="mt-1.5 text-xs text-slate-500">
            Last full scan: {formatDateTime(report.scannedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              setPendingConfirm({
                title: "Run 1-Click Fast Lockdown?",
                description:
                  "This will immediately heal tampered content from clean snapshots, block external attacker IPs for 24h, sign out all teacher/other admin sessions, and resolve open alerts.",
                confirmLabel: "Confirm & Run Lockdown",
                tone: "amber",
                actionKey: "fast-lockdown",
                payload: { action: "fast-lockdown" },
              })
            }
            className="rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
          >
            {busyAction === "fast-lockdown"
              ? "Locking Down & Healing…"
              : "⚡ Defend, Heal & Resolve All"}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runAction("ai-defend", { action: "ai-defend" })}
            className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {busyAction === "ai-defend"
              ? "AI Analyzing & Defending…"
              : "🤖 AI Scan & Auto-Defend"}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runAction("scan", { action: "scan" })}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            {busyAction === "scan" ? "Scanning…" : "Quick Audit Scan"}
          </button>

          <button
            type="button"
            onClick={handleDownloadReport}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Export JSON
          </button>

          <Link
            href="/admin/dashboard"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            ← Back
          </Link>
        </div>
      </header>

      {busyAction && (
        <div
          role="status"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900"
        >
          Processing security action ({busyAction})… Please wait.
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {/* Security Score & Summary Cards */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div
            className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 ${scoreRingColor}`}
          >
            <span className="text-3xl font-black leading-none">
              {report.overallScore}
            </span>
            <span className="mt-1 text-[10px] font-bold uppercase tracking-widest">
              / 100
            </span>
          </div>
          <div className="min-w-0">
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                report.status === "secure"
                  ? "bg-emerald-100 text-emerald-800"
                  : report.status === "warning"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-red-100 text-red-800"
              }`}
            >
              {report.status === "secure"
                ? "Protected & Clean"
                : report.status === "warning"
                  ? "Warnings Detected"
                  : "Critical Breach Risk"}
            </span>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              System Security Posture
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              {report.summary.rlsProtectedTables}/{report.summary.totalTables}{" "}
              PostgreSQL tables RLS-protected · {blockedIps.length} blocked IP(s).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          {[
            {
              label: "Checks Passed",
              value: report.summary.passed,
              tone: "text-emerald-700 bg-emerald-50/70 border-emerald-200",
            },
            {
              label: "Warnings / Critical",
              value: report.summary.warnings + report.summary.critical,
              tone:
                report.summary.critical > 0
                  ? "text-red-700 bg-red-50/70 border-red-200"
                  : report.summary.warnings > 0
                    ? "text-amber-800 bg-amber-50/70 border-amber-200"
                    : "text-slate-800 bg-white border-slate-200",
            },
            {
              label: "Failed Logins (24h)",
              value: report.summary.failedLogins24h,
              tone:
                report.summary.failedLogins24h >= 5
                  ? "text-red-700 bg-red-50/70 border-red-200"
                  : "text-slate-800 bg-white border-slate-200",
            },
            {
              label: "Blocked Attacks (24h)",
              value: report.summary.blockedAttacks24h,
              tone:
                report.summary.blockedAttacks24h > 0
                  ? "text-orange-800 bg-orange-50/70 border-orange-200"
                  : "text-slate-800 bg-white border-slate-200",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`flex flex-col justify-between rounded-2xl border p-4 shadow-sm ${stat.tone}`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                {stat.label}
              </p>
              <p className="mt-2 text-3xl font-black">{stat.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Multi-Provider AI Auto-Defense & Self-Healing Engine */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                AI Auto-Defender &amp; Self-Healing Guard
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  aiStatus.hasNvidiaKey
                    ? "bg-lime-100 text-lime-900"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {aiStatus.hasNvidiaKey
                  ? `NVIDIA Connected (${aiStatus.maskedNvidiaKey})`
                  : "NVIDIA Key Not Set"}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  aiStatus.hasDeepSeekKey
                    ? "bg-sky-100 text-sky-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {aiStatus.hasDeepSeekKey
                  ? `DeepSeek Connected (${aiStatus.maskedDeepSeekKey})`
                  : "DeepSeek Key Not Set"}
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Connect NVIDIA NIM and/or DeepSeek API keys below (stored AES-256
              encrypted on the server and never exposed to browsers). When
              hacking, tampering, or suspicious probes occur, AI automatically
              blocks attacker IPs, sanitizes compromised content/links, and
              fails over cleanly between providers.
            </p>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void runAction("auto-heal", { action: "auto-heal" })}
            className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-60"
          >
            {busyAction === "auto-heal"
              ? "Healing…"
              : "🧹 Auto-Heal Tampered Content Now"}
          </button>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          {/* Left: NVIDIA & DeepSeek API Keys & Auto-Defense Config Form */}
          <form
            onSubmit={handleSaveAiConfig}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6"
          >
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Preferred AI Provider &amp; Failover
              </label>
              <select
                value={preferredProvider}
                onChange={(e) =>
                  setPreferredProvider(e.target.value as AiProviderPreference)
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500"
              >
                <option value="auto">
                  Auto (NVIDIA NIM Primary → DeepSeek Failover)
                </option>
                <option value="nvidia">
                  NVIDIA NIM First (Nemotron-3 Ultra → DeepSeek Backup)
                </option>
                <option value="deepseek">
                  DeepSeek First (with NVIDIA NIM Backup)
                </option>
              </select>
            </div>

            <div className="grid gap-3 rounded-xl border border-lime-200 bg-lime-50/40 p-3.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  NVIDIA NIM API Key{" "}
                  {aiStatus.hasNvidiaKey
                    ? "(Saved — paste new key to replace)"
                    : "(Primary)"}
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={
                    aiStatus.hasNvidiaKey
                      ? `Current key: ${aiStatus.maskedNvidiaKey} (leave blank to keep)`
                      : "nvapi-..."
                  }
                  value={nvidiaApiKey}
                  onChange={(e) => setNvidiaApiKey(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-lime-600 focus:ring-2 focus:ring-lime-100"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Verified directly with NVIDIA NIM
                  (`integrate.api.nvidia.com/v1`) before AES-256-GCM encryption.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  NVIDIA Model
                </label>
                <select
                  value={nvidiaModel}
                  onChange={(e) =>
                    setNvidiaModel(e.target.value as AllowedNvidiaModel)
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-lime-600"
                >
                  <option value="nvidia/nemotron-3-ultra-550b-a55b">
                    nvidia/nemotron-3-ultra-550b-a55b (Recommended Flagship)
                  </option>
                  <option value="nvidia/nemotron-3.5-lightning-30b-a3b">
                    nvidia/nemotron-3.5-lightning-30b-a3b (Ultra-Fast)
                  </option>
                  <option value="nvidia/nemotron-3.5-bolt-e4b">
                    nvidia/nemotron-3.5-bolt-e4b (Lightweight)
                  </option>
                  <option value="nvidia/llama-3.1-nemotron-safety-guard-8b-v3">
                    nvidia/llama-3.1-nemotron-safety-guard-8b-v3 (Safety Guard)
                  </option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50/40 p-3.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  DeepSeek API Key{" "}
                  {aiStatus.hasDeepSeekKey
                    ? "(Saved — paste new key to replace)"
                    : "(Optional)"}
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={
                    aiStatus.hasDeepSeekKey
                      ? `Current key: ${aiStatus.maskedDeepSeekKey} (leave blank to keep)`
                      : "sk-..."
                  }
                  value={deepseekApiKey}
                  onChange={(e) => setDeepseekApiKey(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Verified directly with DeepSeek API (`api.deepseek.com`)
                  before AES-256-GCM encryption.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  DeepSeek Model
                </label>
                <select
                  value={deepSeekModel}
                  onChange={(e) =>
                    setDeepSeekModel(e.target.value as AllowedDeepSeekModel)
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-sky-500"
                >
                  <option value="deepseek-flash">
                    deepseek-flash (Recommended Default)
                  </option>
                  <option value="deepseek-v4-pro">
                    deepseek-v4-pro (Deep Threat Analysis)
                  </option>
                  <option value="deepseek-chat">deepseek-chat</option>
                  <option value="deepseek-reasoner">deepseek-reasoner</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs">
              <p className="font-bold uppercase tracking-wider text-slate-700">
                Autonomous Defense Rules
              </p>
              {[
                {
                  checked: autoDefendEnabled,
                  onChange: setAutoDefendEnabled,
                  label:
                    "Enable AI Auto-Defense (automatically respond on attacks)",
                },
                {
                  checked: autoBlockIpEnabled,
                  onChange: setAutoBlockIpEnabled,
                  label:
                    "Auto-Block Attacking External IPs (24h lockout on brute-force/XSS)",
                },
                {
                  checked: autoHealContentEnabled,
                  onChange: setAutoHealContentEnabled,
                  label:
                    "Auto-Heal & Correct Tampered Content, CSS & Social Links",
                },
                {
                  checked: autoLockSuspiciousAdmin,
                  onChange: setAutoLockSuspiciousAdmin,
                  label:
                    "Auto-Revoke Sessions on Repeated Unauthorized Admin Probes",
                },
              ].map((toggle) => (
                <label
                  key={toggle.label}
                  className="flex cursor-pointer items-center gap-2.5 text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.onChange(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-500"
                  />
                  <span>{toggle.label}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                disabled={busyAction !== null}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {busyAction === "save-ai-config"
                  ? "Verifying & Saving…"
                  : nvidiaApiKey.trim() || deepseekApiKey.trim()
                    ? "Verify & Save AI Key(s)"
                    : "Save Auto-Defense Settings"}
              </button>

              <div className="flex flex-wrap gap-2">
                {aiStatus.nvidiaKeySource === "database" && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      setPendingConfirm({
                        title: "Remove Stored NVIDIA NIM API Key?",
                        description:
                          "The encrypted NVIDIA NIM API key will be removed from the server. DeepSeek (if configured) and built-in heuristic defenses will remain active.",
                        confirmLabel: "Remove NVIDIA Key",
                        tone: "red",
                        actionKey: "clear-nvidia-key",
                        payload: {
                          action: "save-ai-config",
                          clearNvidiaKey: true,
                        },
                      })
                    }
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Remove NVIDIA Key
                  </button>
                )}

                {aiStatus.deepSeekKeySource === "database" && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      setPendingConfirm({
                        title: "Remove Stored DeepSeek API Key?",
                        description:
                          "The encrypted DeepSeek API key will be removed from the server. NVIDIA NIM (if configured) and built-in heuristic defenses will remain active.",
                        confirmLabel: "Remove DeepSeek Key",
                        tone: "red",
                        actionKey: "clear-deepseek-key",
                        payload: {
                          action: "save-ai-config",
                          clearDeepSeekKey: true,
                        },
                      })
                    }
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Remove DeepSeek Key
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Right: Latest AI Threat Assessment */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Latest AI Threat Assessment
                </h3>
                {latestAi && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      AI_THREAT_BADGE[latestAi.threatLevel] ??
                      "bg-slate-100 text-slate-700"
                    }`}
                  >
                    Threat: {latestAi.threatLevel} · {latestAi.provider}
                  </span>
                )}
              </div>

              {!latestAi ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No AI scan run yet. Click{" "}
                  <strong>🤖 AI Scan &amp; Auto-Defend</strong> above to run a
                  full AI security analysis (NVIDIA NIM / DeepSeek) and
                  automatic remediation.
                </div>
              ) : (
                <div className="mt-3 space-y-3 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="font-bold text-slate-900">
                      {latestAi.headline}
                    </p>
                    <p className="mt-1.5 leading-5 text-slate-700">
                      {latestAi.analysis}
                    </p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Model: {latestAi.model} · Run:{" "}
                      {formatDateTime(latestAi.analyzedAt)}
                    </p>
                  </div>

                  {latestAi.executedDefenses?.length > 0 && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <p className="font-bold text-emerald-900">
                        Automatic Defenses &amp; Corrections Executed:
                      </p>
                      <ul className="mt-1.5 space-y-1 text-emerald-800">
                        {latestAi.executedDefenses.map((d, i) => (
                          <li key={i}>✓ {d}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {latestAi.recommendedActions?.length > 0 && (
                    <div>
                      <p className="font-bold uppercase tracking-wider text-slate-600">
                        AI Recommendations
                      </p>
                      <ul className="mt-1.5 space-y-1.5">
                        {latestAi.recommendedActions.map((rec, i) => (
                          <li
                            key={i}
                            className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-slate-700"
                          >
                            <span className="font-bold uppercase text-slate-900">
                              [{rec.priority}] {rec.actionType}
                            </span>{" "}
                            ({rec.target}): {rec.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Emergency Breach Response Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Emergency Breach Response Controls
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Suspect stolen credentials or unauthorized access? Immediately force
            sign-out across admin sessions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              setPendingConfirm({
                title: "Sign Out All Other Admin Sessions?",
                description:
                  "This will immediately terminate active browser sessions for all other teacher/admin accounts across all devices while keeping you signed in.",
                confirmLabel: "Sign Out Others",
                tone: "amber",
                actionKey: "revoke-others",
                payload: {
                  action: "revoke-sessions",
                  scope: "others",
                },
              })
            }
            className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
          >
            Sign Out All Other Admins
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              setPendingConfirm({
                title: "Emergency Sign Out Everyone?",
                description:
                  "This will immediately terminate EVERY admin session, including your own current browser session. You will need to log in again.",
                confirmLabel: "Sign Out Everyone",
                tone: "red",
                actionKey: "revoke-all",
                payload: {
                  action: "revoke-sessions",
                  scope: "all",
                },
              })
            }
            className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            Emergency Sign Out Everyone
          </button>
        </div>
      </section>

      {/* Blocked Attacking IPs Manager */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Blocked Attacking IPs ({blockedIps.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Blocked IPs are automatically rejected (`403`) on admin login and
              public form endpoints.
            </p>
          </div>

          <form
            onSubmit={handleManualBlockIp}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              placeholder="IP to block (e.g. 203.0.113.5)"
              value={manualBlockIp}
              onChange={(e) => setManualBlockIp(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-500"
            />
            <input
              type="text"
              placeholder="Reason (optional)"
              value={manualBlockReason}
              onChange={(e) => setManualBlockReason(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-500"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !manualBlockIp.trim()}
              className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
            >
              Block IP
            </button>
          </form>
        </div>

        {blockedIps.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
            No IPs are currently blocked.
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {blockedIps.map((item) => (
              <div
                key={item.ipAddress}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 p-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {item.ipAddress}
                    </span>
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-800">
                      {item.source}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      By {item.blockedBy} ·{" "}
                      {item.expiresAt
                        ? `Expires ${formatDateTime(item.expiresAt)}`
                        : "Permanent"}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{item.reason}</p>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(`unblock-${item.ipAddress}`, {
                      action: "unblock-ip",
                      ipAddress: item.ipAddress,
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Deep Security Audit Checks */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Deep Security &amp; Breach Checks
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Covers database RLS, session secret entropy, brute-force blocks,
              stored XSS/SQLi tampering, and upload path safety.
            </p>
          </div>
          <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                ["all", `All (${report.checks.length})`],
                [
                  "issues",
                  `Issues (${report.summary.warnings + report.summary.critical})`,
                ],
                ["pass", `Passed (${report.summary.passed})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCheckFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  checkFilter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {filteredChecks.map((check) => (
            <article
              key={check.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {check.category}
                    </p>
                    <h3 className="mt-1 font-bold text-slate-900">
                      {check.title}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider ${CHECK_BADGE[check.status]}`}
                  >
                    {CHECK_LABEL[check.status]}
                  </span>
                </div>

                <p className="mt-2.5 text-sm leading-6 text-slate-700">
                  {check.summary}
                </p>

                <ul className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs text-slate-600">
                  {check.details.map((line, idx) => (
                    <li key={idx} className="break-words">
                      • {line}
                    </li>
                  ))}
                </ul>
              </div>

              {check.recommendation && (
                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  Recommended action: {check.recommendation}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Content Tampering & Malware Scan Results */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Content Tampering, Malicious Link &amp; Payload Findings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Inspects school settings, social links, manual web design CSS/blocks,
              notices, events, disclosure files, and enquiries.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              report.tamperFindings.length === 0
                ? "bg-emerald-100 text-emerald-800"
                : "bg-red-100 text-red-800"
            }`}
          >
            {report.tamperFindings.length === 0
              ? "0 Threats Found"
              : `${report.tamperFindings.length} Finding(s)`}
          </span>
        </div>

        {report.tamperFindings.length === 0 ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
            All scanned website records, social media URLs, custom web design
            overrides, and uploaded storage paths are clean.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-bold uppercase">Severity</th>
                  <th className="py-2 pr-4 font-bold uppercase">Source</th>
                  <th className="py-2 pr-4 font-bold uppercase">Field</th>
                  <th className="py-2 pr-4 font-bold uppercase">Detection</th>
                  <th className="py-2 font-bold uppercase">Snippet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.tamperFindings.map((item, idx) => (
                  <tr key={`${item.source}-${item.recordId}-${idx}`}>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${SEVERITY_BADGE[item.severity]}`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-700">
                      {item.source} ({item.recordId.slice(0, 12)})
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">
                      {item.field}
                    </td>
                    <td className="py-2.5 pr-4 text-red-700">{item.reason}</td>
                    <td className="max-w-xs truncate py-2.5 font-mono text-slate-500">
                      {item.snippet}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Suspicious IPs & Admin Account Hygiene */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Suspicious IP Activity (Last 7 Days)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            IP addresses with failed logins, rate-limit blocks, or injection
            probes.
          </p>

          {report.suspiciousIps.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No suspicious IP activity recorded in the last 7 days.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {report.suspiciousIps.map((ip) => (
                <div
                  key={ip.ipAddress}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-slate-900">
                      {ip.ipAddress}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Events: {ip.sampleTypes.join(", ")} · Last seen:{" "}
                      {formatDateTime(ip.lastSeenAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-bold text-amber-800">
                      {ip.failedLogins24h} failed (24h)
                    </span>
                    <span className="rounded-lg bg-red-100 px-2.5 py-1 font-bold text-red-800">
                      {ip.attackEvents7d} total (7d)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Admin Account Access Control
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Quickly lock suspicious accounts or revoke active tokens.
              </p>
            </div>
            <Link
              href="/admin/dashboard/admins"
              className="text-xs font-bold text-amber-700 hover:underline"
            >
              Full Manager →
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {report.adminAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900">{acc.name}</span>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {acc.role}
                    </span>
                    {!acc.isActive && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">
                        LOCKED
                      </span>
                    )}
                    {acc.mustChangePassword && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                        TEMP PASSWORD
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {acc.loginId ? `${acc.loginId} · ` : ""}
                    {acc.email} · Last login: {formatDateTime(acc.lastLoginAt)}
                  </p>
                </div>

                {acc.id !== currentAdminId && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction(`revoke-${acc.id}`, {
                          action: "revoke-sessions",
                          targetAdminId: acc.id,
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Revoke Session
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction(`lock-${acc.id}`, {
                          action: "toggle-admin-lock",
                          targetAdminId: acc.id,
                          lock: acc.isActive,
                        })
                      }
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        acc.isActive
                          ? "bg-red-100 text-red-700 hover:bg-red-200"
                          : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                      }`}
                    >
                      {acc.isActive ? "Lock" : "Unlock"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Security & Audit Events Log */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Live Security &amp; Audit Events Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Real-time trail of logins, failed attempts, blocked injection
              probes, AI auto-defenses, and content corrections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter security events by severity"
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(
                  e.target.value as "all" | "alerts" | SecuritySeverity,
                )
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Events</option>
              <option value="alerts">Only Alerts (Warning/High/Critical)</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>

            {report.summary.unresolvedAlerts > 0 && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction("resolve-all", { action: "resolve-all" })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Mark All Resolved
              </button>
            )}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            No security events match this filter yet.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-bold uppercase">Time</th>
                  <th className="py-2 pr-3 font-bold uppercase">Severity</th>
                  <th className="py-2 pr-3 font-bold uppercase">Event</th>
                  <th className="py-2 pr-3 font-bold uppercase">Actor / IP</th>
                  <th className="py-2 pr-3 font-bold uppercase">Summary</th>
                  <th className="py-2 font-bold uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">
                      <div>{formatDateTime(ev.lastSeenAt || ev.createdAt)}</div>
                      {ev.lastSeenAt && ev.lastSeenAt !== ev.createdAt && (
                        <div className="text-[10px] text-slate-400">
                          First: {formatDateTime(ev.createdAt)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${SEVERITY_BADGE[ev.severity]}`}
                      >
                        {ev.severity}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono font-semibold text-slate-800">
                      <span>{ev.eventType}</span>
                      {(ev.occurrenceCount ?? 1) > 1 && (
                        <span
                          title={`${ev.occurrenceCount} grouped occurrences within 60s window`}
                          className="ml-1.5 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800"
                        >
                          ×{ev.occurrenceCount}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      <div>{ev.actor || "—"}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {ev.ipAddress || "—"}
                      </div>
                    </td>
                    <td className="max-w-md py-2.5 pr-3 text-slate-800">
                      {ev.summary}
                    </td>
                    <td className="whitespace-nowrap py-2.5">
                      {ev.resolved ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Resolved
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void runAction(`resolve-${ev.id}`, {
                              action: "resolve-event",
                              eventId: ev.id,
                            })
                          }
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                        >
                          Resolve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* In-app Confirmation Modal (works even when native browser confirm() is blocked) */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="security-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3
              id="security-confirm-title"
              className="text-lg font-bold text-slate-900"
            >
              {pendingConfirm.title}
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {pendingConfirm.description}
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingConfirm;
                  setPendingConfirm(null);
                  void runAction(target.actionKey, target.payload);
                }}
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white ${
                  pendingConfirm.tone === "red"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Feedback Toast (visible at any scroll position) */}
      {(busyAction || error || message) && (
        <div className="fixed bottom-4 right-4 z-40 max-w-sm">
          {busyAction ? (
            <div className="rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-900 shadow-lg">
              Processing security action…
            </div>
          ) : error ? (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 shadow-lg">
              <span>{error}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
                className="font-bold text-red-700 hover:text-red-900"
              >
                ✕
              </button>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 shadow-lg">
              <span>{message}</span>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setMessage("")}
                className="font-bold text-emerald-700 hover:text-emerald-900"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
