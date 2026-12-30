# Backup, Recovery & Disaster Readiness — School Accounting System

## 1. PostgreSQL / Supabase Backup Procedure
- Automated backups are handled by Supabase Point-in-Time Recovery (PITR) / daily snapshots.
- For manual encrypted schema + accounting data export (read-only, non-destructive):
  ```powershell
  pg_dump --format=custom --no-owner --no-acl `
    -t "accounting_*" -t "student_fee_*" -t "student_ledger_mappings" -t "admission_transactions" -t "financial_*" `
    $env:DATABASE_URL -f "backups\depaul-accounting-$(Get-Date -Format 'yyyyMMdd-HHmm').dump"
  ```
- **Never** run destructive restores directly against production. Always restore to an isolated staging database first, run `node scripts/accounting-security.test.mjs` and `node scripts/accounting-calculations.test.mjs`, and verify reconciliation totals against Tally.

## 2. Offline SQLite Queue Recovery
- Queue path: `C:\ProgramData\DePaulSchool\TallyConnector\offline-queue.db` (WAL mode, DPAPI-encrypted payloads).
- To inspect integrity without losing records:
  ```powershell
  Copy-Item "C:\ProgramData\DePaulSchool\TallyConnector\offline-queue.db*" "C:\Temp\queue-backup\" -Force
  ```
- Because every sync request uses a deterministic `Idempotency-Key` and PostgreSQL unique constraints (`company_id, tally_guid`), replaying a backed-up queue will **never** duplicate financial totals.

## 3. Synchronization Checkpoint Recovery
- If a Tally company is restored from an older backup or vouchers were altered before the last checkpoint:
  1. Reset the checkpoint for that stream (`accounting_sync_checkpoints.last_alter_id = 0`).
  2. Trigger **Sync Now** from the System Tray app.
  3. Existing vouchers are skipped or versioned in `accounting_voucher_versions` cleanly without duplicating transactions.

## 4. Connector Device Replacement & Token Revocation
1. In **Admin Dashboard → Financial Control Panel** (or Accountant → Tally ERP Connector), click **Disconnect** on the old PC (or **Emergency Revoke All Devices** during a security incident).
2. All active Bearer tokens and unused activation codes are invalidated immediately.
3. Install `School-Tally-Connector-Setup.exe` on the replacement PC, verify SHA-256 checksum, generate a fresh 15-minute activation code, and complete the Setup Wizard.
