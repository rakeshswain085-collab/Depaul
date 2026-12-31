"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CONNECTOR_STATUS_META,
  formatDateTimeIN,
  type ConnectorStatus,
} from "@/lib/accounting/types";

type DeviceRow = {
  id: string;
  device_name: string;
  computer_name: string;
  connector_version: string;
  tally_app_name: string;
  tally_version: string;
  tally_port: number;
  tally_company_name: string;
  tally_company_guid: string;
  financial_year_label: string;
  status: ConnectorStatus;
  health_score: number;
  is_paused: boolean;
  is_revoked: boolean;
  last_heartbeat_at: string | null;
  last_successful_sync_at: string | null;
  next_scheduled_sync_at: string | null;
  total_synced_records: string | number;
  pending_records: number;
  failed_records: number;
  last_error_message: string;
};

type SyncLog = {
  id: number;
  level: string;
  event_type: string;
  message: string;
  correlation_id: string;
  created_at: string;
};

type SyncError = {
  id: string;
  entity_type: string;
  entity_ref: string;
  error_code: string;
  error_message: string;
  retry_count: number;
  created_at: string;
};

export function TallyConnectorManager() {
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [errors, setErrors] = useState<SyncError[]>([]);
  const [activationCode, setActivationCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("School Accounts Office PC");
  const [updateInfo, setUpdateInfo] = useState<{ latestVersion: string; releaseNotes: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/accounting/connector/devices");
    if (res.ok) {
      const d = await res.json();
      setDevices(d.devices ?? []);
      setLogs(d.syncLogs ?? []);
      setErrors(d.syncErrors ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
    const handler = () => void load();
    window.addEventListener("depaul-accounting-update", handler);
    return () => window.removeEventListener("depaul-accounting-update", handler);
  }, [load]);

  async function postAction(payload: Record<string, unknown>, okText: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/accounting/connector/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(`Error: ${data.error || "Action failed"}`);
        return null;
      }
      setMessage(okText);
      await load();
      return data;
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateCode() {
    const res = await postAction(
      { action: "generate_activation_code", deviceLabel, expiresMinutes: 15 },
      "Short-lived activation code generated (expires in 15 minutes).",
    );
    if (res?.activationCode) {
      setActivationCode({ code: res.activationCode, expiresAt: res.expiresAt });
    }
  }

  async function handleCheckUpdates() {
    const res = await fetch("/api/v1/accounting/connector/updates");
    if (res.ok) {
      const d = await res.json();
      setUpdateInfo({ latestVersion: d.latestVersion, releaseNotes: d.releaseNotes });
    }
  }

  function handleDownloadDiagnostics() {
    const report = {
      generatedAt: new Date().toISOString(),
      devices: devices.map((d) => ({
        deviceName: d.device_name,
        computerName: d.computer_name,
        status: d.status,
        connectorVersion: d.connector_version,
        tallyVersion: d.tally_version,
        tallyPort: d.tally_port,
        lastHeartbeatAt: d.last_heartbeat_at,
        lastSuccessfulSyncAt: d.last_successful_sync_at,
        pendingRecords: d.pending_records,
        failedRecords: d.failed_records,
      })),
      recentErrors: errors.slice(0, 20),
      recentLogs: logs.slice(0, 30),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tally-connector-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Tally ERP 9 &amp; TallyPrime Connector
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Secure outbound-only Windows service (never exposes port 9000 to the internet). Supports Tally ERP 9, TallyPrime, and TallyPrime Edit Log.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/v1/accounting/connector/download"
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-300"
          >
            Download School-Tally-Connector-Setup.exe
          </a>
          <button
            type="button"
            onClick={handleCheckUpdates}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
          >
            Check for Updates
          </button>
          <button
            type="button"
            onClick={handleDownloadDiagnostics}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
          >
            Download Diagnostic Report
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
          {message}
        </div>
      )}

      {updateInfo && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <strong>Latest Connector Version: v{updateInfo.latestVersion}</strong>
          <p className="mt-1">{updateInfo.releaseNotes}</p>
        </div>
      )}

      {/* Activation Code Generator */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Pair New Windows Computer (Activation Code)
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Generate a single-use 15-minute activation code and paste it into the School Tally Connector tray setup wizard.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <input
              type="text"
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              placeholder="Device Label (e.g. Accounts PC)"
              className="min-w-[200px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleGenerateCode}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
            >
              Generate Activation Code
            </button>
          </div>
          {activationCode && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/40">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Copy This Activation Code Now (Shown Once)
              </p>
              <p className="mt-1 select-all font-mono text-xl font-black tracking-widest text-slate-900 dark:text-white">
                {activationCode.code}
              </p>
              <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                Expires at {formatDateTimeIN(activationCode.expiresAt)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = `depaul-tally://activate?server=${encodeURIComponent(window.location.origin)}`;
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                >
                  Launch Tally Connector App
                </button>
                <a
                  href="/api/v1/accounting/connector/download"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Download Installer (.exe)
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Installation Guide */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Installation &amp; TallyPrime Privacy Guide
          </h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-xs text-slate-600 dark:text-slate-300">
            <li>Download and run <strong>School-Tally-Connector-Setup.exe</strong> once on the Windows 10/11 PC.</li>
            <li>Click <strong>Generate Activation Code</strong>, then click <strong>Launch Tally Connector App</strong> (or open from Start Menu / Tray).</li>
            <li>Paste the single-use 15-minute code inside the connector to authorize the Windows computer.</li>
            <li>Click <strong>Open TallyPrime / ERP</strong> inside the connector and enter your TallyPrime username &amp; password <strong>directly inside TallyPrime</strong> (never on this website).</li>
            <li>Ensure local XML/HTTP server is enabled on port 9000: <strong>F1 → Settings → Connectivity → Client/Server Configuration</strong>. Port 9000 is never exposed to the internet.</li>
          </ol>
        </div>
      </div>

      {/* Connected Devices */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Connected Connector Devices ({devices.length})
          </h3>
          {devices.some((d) => !d.is_revoked) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirm("EMERGENCY: Revoke ALL active Tally connector sessions and activation codes?")) {
                  void postAction(
                    { action: "emergency_revoke_all", reason: "Emergency revocation from web dashboard" },
                    "All connector sessions revoked immediately.",
                  );
                }
              }}
              className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              Emergency Revoke All Devices
            </button>
          )}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Device / Computer</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Tally / Port</th>
                <th className="py-2 pr-3">Company / FY</th>
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 pr-3">Last Heartbeat / Sync</th>
                <th className="py-2 pr-3">Synced / Pending / Failed</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {devices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No Tally Connector devices registered yet. Generate an activation code above to pair your Windows PC.
                  </td>
                </tr>
              ) : (
                devices.map((d) => {
                  const meta = CONNECTOR_STATUS_META[d.status] ?? CONNECTOR_STATUS_META.disconnected;
                  return (
                    <tr key={d.id}>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{d.device_name}</div>
                        <div className="text-[11px] text-slate-500">{d.computer_name || "—"}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div>{d.tally_version || "Tally"}</div>
                        <div className="text-[11px] text-slate-500">Port {d.tally_port}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div>{d.tally_company_name || "—"}</div>
                        <div className="text-[11px] text-slate-500">{d.financial_year_label || "—"}</div>
                      </td>
                      <td className="py-3 pr-3">v{d.connector_version || "1.0.0"}</td>
                      <td className="py-3 pr-3 text-[11px]">
                        <div>HB: {formatDateTimeIN(d.last_heartbeat_at)}</div>
                        <div className="text-slate-500">Sync: {formatDateTimeIN(d.last_successful_sync_at)}</div>
                      </td>
                      <td className="py-3 pr-3 text-[11px]">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">{d.total_synced_records}</span> /{" "}
                        <span className="text-amber-600">{d.pending_records}</span> /{" "}
                        <span className="text-rose-600">{d.failed_records}</span>
                      </td>
                      <td className="py-3 text-right">
                        {!d.is_revoked && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                postAction(
                                  { action: d.is_paused ? "resume" : "pause", deviceId: d.id },
                                  d.is_paused ? "Synchronization resumed." : "Synchronization paused.",
                                )
                              }
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:border-slate-700"
                            >
                              {d.is_paused ? "Resume" : "Pause"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Revoke device "${d.device_name}"?`)) {
                                  void postAction({ action: "revoke", deviceId: d.id }, "Device revoked.");
                                }
                              }}
                              className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                            >
                              Disconnect
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sync Logs & Errors */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Synchronization Logs</h3>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
            {logs.length === 0 ? (
              <p className="py-6 text-center text-slate-400">No synchronization events logged yet.</p>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="rounded-lg border border-slate-100 p-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase text-slate-600 dark:text-slate-300">{l.event_type}</span>
                    <span className="text-slate-400">{formatDateTimeIN(l.created_at)}</span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">{l.message}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Open Synchronization Errors ({errors.length})
          </h3>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
            {errors.length === 0 ? (
              <p className="py-6 text-center text-emerald-600 dark:text-emerald-400">No open synchronization errors.</p>
            ) : (
              errors.map((e) => (
                <div key={e.id} className="rounded-lg border border-rose-200 bg-rose-50/50 p-2.5 dark:border-rose-900 dark:bg-rose-950/30">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-rose-700 dark:text-rose-300">
                      {e.error_code} ({e.entity_type})
                    </span>
                    <span className="text-slate-400">{formatDateTimeIN(e.created_at)}</span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">{e.error_message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
