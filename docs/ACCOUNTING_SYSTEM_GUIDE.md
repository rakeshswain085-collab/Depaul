# De-Paul Senior Secondary School — Accounting & Tally ERP System Guide

## 1. Architecture Overview
- **Frontend & Versioned APIs:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS under `frontend/`.
- **Database:** Supabase PostgreSQL (`backend/supabase/migrations/014_school_accounting_system.sql` — 38 normalized tables, RLS enabled, append-only audit log trigger, DB-level RBAC via `accounting_has_permission()`).
- **Real-Time Updates:** Server-Sent Events (`/api/v1/accounting/realtime`) backed by `accounting_realtime_events` with automatic reconnection and cache refresh across Accountant, Principal, and Admin dashboards.
- **Tally Connector:** C# .NET 10 Windows Background Service + System Tray App + DPAPI-encrypted SQLite offline queue under `connector/`.
- **Read-Only Integrity:** Tally ERP 9 / TallyPrime remains the primary accounting source of truth. No automatic write-back into Tally is performed.

## 2. Tally Version Compatibility
| Version | Interface | Status / Notes |
| --- | --- | --- |
| **Tally.ERP 9 (Rel 6.x)** | XML over HTTP (Port 9000) / ODBC | Supported. Enable `F12 → Advanced Configuration → Enable ODBC Server`. Modification detection via payload hash. |
| **TallyPrime** | XML over HTTP (Port 9000) / ODBC | Supported. Enable `F1 (Help) → Settings → Connectivity → Client/Server Configuration → Port 9000`. Uses incremental `$AlterID` checkpoints. |
| **TallyPrime Edit Log** | XML over HTTP (Port 9000) | Supported. All alterations are recorded immutably in `accounting_voucher_versions`. |

**Limitations:**
- Live Tally sync requires a real Windows PC running Tally with local loopback HTTP/ODBC enabled. Port 9000 is **never** exposed to the public internet.
- Tally licensing/activation keys are never read or transmitted.

## 3. Role-Based Access Control (7 Roles)
- **Super Admin / Admin:** Full access to Accountant, Principal, and Admin Financial Control Panel.
- **Principal:** Read-only financial monitoring + configurable approval permissions (`finance.expenses.approve`, `finance.refunds.approve`).
- **Accountant:** Operational accounting, connector pairing, fee management, reconciliation, reports, approval submissions.
- **Assistant Accountant:** View records, student payments, admissions, and submit approval requests.
- **Financial Auditor:** Read-only access to all records, reports, and immutable audit logs.
- **Custom Authorized User:** Granular permissions configured in Admin → Financial Control Panel.

## 4. User Guides
### Accountant
1. Open **Admin Dashboard → Accountant Portal** (`/admin/dashboard/accountant`).
2. Navigate to **Tally ERP Connector**, download `School-Tally-Connector-Setup.exe`, and generate a 15-minute single-use activation code.
3. Run the installer on the Accounts PC, click **Test Tally & Load Companies**, select the school company, and paste the activation code.
4. Monitor Today's Transactions, New Admissions, Pending Fees, Vouchers, Cash & Bank Balances, Reconciliation, and 22 PDF/Excel/CSV reports.

### Principal
1. Open **Admin Dashboard → Principal Finance** (`/admin/dashboard/principal`).
2. Monitor real-time daily/monthly collection, admissions, pending fees, cash & bank balances, and Accountant activity.
3. Review **Approval Requests** to approve or reject large expenses, refunds, concessions, and adjustments.

### Admin
1. Open **Admin Dashboard → Financial Control Panel** (`/admin/dashboard/accounting`).
2. Manage accounting settings (timezone `Asia/Kolkata`, sync interval default `30s`, thresholds, data retention).
3. Manage custom financial roles and per-user granular permissions.
4. Use **Emergency Revoke All Devices** immediately if a connector PC is compromised.

## 5. Building the Windows Installer (`School-Tally-Connector-Setup.exe`)
1. Install **.NET 10 SDK** and **Inno Setup 6** (`winget install JRSoftware.InnoSetup`).
2. Run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File connector\installer\build-installer.ps1
   ```
3. The compiled installer is written to `connector/installer/Output/School-Tally-Connector-Setup.exe` and copied to `frontend/public/downloads/School-Tally-Connector-Setup.exe`, where `/api/v1/accounting/connector/download` serves it to authorized users.

## 6. Deployment & Troubleshooting
- Run database migrations safely using: `node backend/scripts/run-accounting-migration.mjs`.
- Required server env vars: `DATABASE_URL`, `SUPABASE_URL`, `ADMIN_SESSION_SECRET`. Never embed `SUPABASE_SERVICE_ROLE_KEY` in the connector or frontend.
- If **Tally Not Running** appears: verify Tally is open on the Accounts PC and Port 9000 responds on `http://127.0.0.1:9000`.
- If **Internet Unavailable** appears: the connector continues queueing DPAPI-encrypted payloads in SQLite (`C:\ProgramData\DePaulSchool\TallyConnector\offline-queue.db`) and replays them FIFO once connectivity returns.
- Check diagnostic logs in `C:\ProgramData\DePaulSchool\TallyConnector\logs\` (tokens and passwords are automatically redacted).
