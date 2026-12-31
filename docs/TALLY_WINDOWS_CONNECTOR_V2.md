# De-Paul School TallyPrime Windows Connector (v2.0.0)

Brand-new C# .NET 10 LTS **WPF + MVVM** desktop application under [`windows-connector/`](../windows-connector/).

## Accountant Workflow
1. Sign into the De-Paul School website. Accounts with the `Accountant` ERP role are routed directly to `/admin/dashboard/accountant`.
2. Click **Login to TallyPrime / ERP** to generate a single-use, 15-minute activation code.
3. First time only: download and install **`School-Tally-Connector-Setup.exe`** (self-contained `win-x64`; no .NET SDK or Visual Studio required).
4. Click **Launch Tally Connector** (`depaul-tally://activate?server=<origin>` — never transmits the activation code or tokens in the URI).
5. Paste the activation code into the connector window and click **Verify & Activate Device**.
6. Only after device activation, click **Open TallyPrime / ERP** inside the connector.
7. Enter your TallyPrime ID & password **directly inside TallyPrime** (never entered on the website or stored in the connector).
8. Enable Tally's local XML/HTTP server on port `9000` (F1 → Settings → Connectivity → Client/Server Configuration).
9. Click **Test Connection & Verify Access**, select the authorized school company, and start synchronization.

## Privacy & TallyPrime Compatibility Notes
- **Strictly read-only**: Only sends `Export` XML/HTTP requests to `127.0.0.1:<port>`. Never modifies Tally records.
- **Zero credential capture**: Never asks for, intercepts, logs, or stores TallyPrime usernames/passwords.
- **XXE Disabled**: `DtdProcessing.Prohibit` and `XmlResolver = null` on all XML parsing.
- **Authorization honesty**: An open TCP port `9000` alone is **never** treated as proof of authorized company access. The connector queries the loaded company list and explicitly rejects access-denied/empty responses. Note that Tally's local XML/HTTP interface exposes companies loaded in the currently active Tally session; per-user authorization must be configured inside TallyPrime Security Control.
- **Supported editions**: Tally.ERP 9, TallyPrime, and TallyPrime Edit Log on Windows 10/11 (64-bit). Live verification against an actual school Tally installation is still required before declaring production readiness.

## Historical & Incremental Sync
- Dynamically discovers financial years from `BOOKSFROM` up to the current Indian FY (e.g., `FY 2010-11` through `FY 2026-27`) without hardcoding dates.
- Syncs completed historical FYs in resumable 150-voucher batches, recording progress per FY.
- Incremental sync runs every 30 seconds by default with a 3-day overlap window to catch modified/cancelled vouchers.
- Offline queue uses SQLite (WAL mode) with DPAPI-encrypted payloads at rest (`%LocalAppData%\DePaulTallyConnector\offline_queue.db`), preserved across upgrades and restarts.

## Security & Updates
- Device access tokens are stored encrypted with Windows DPAPI (`CurrentUser`).
- Custom URI launches (`depaul-tally://`) strictly reject query parameters named `code`, `token`, `password`, `secret`, `key`, `exe`, `path`, or `cmd`, and only allow HTTPS (or loopback `localhost` for dev).
- Software updates check `/api/v1/accounting/connector/updates`, verify SHA-256, and **block unattended auto-installation** whenever the installer is unsigned (`digitalSignatureStatus != "signed"`).
- **Database migration**: Apply `backend/supabase/migrations/015_tally_connector_v2.sql` (non-destructive) via `node backend/scripts/run-tally-connector-v2-migration.mjs` when approved.
