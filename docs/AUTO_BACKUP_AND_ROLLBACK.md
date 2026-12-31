# Automatic Backups & Automatic Rollbacks

## 1. Automated Configuration Snapshots & Transactional Rollback
- **Engine:** `frontend/src/lib/backup-manager.ts`
- **Protected API:** `GET/POST /api/v1/system/backups` (Super Admin session or server-only `JOB_WORKER_SECRET`).
- **Storage:** Private PostgreSQL `app_storage_objects` bucket (`system-backups`, **never** exposed in `/api/local-storage/`). Automatically retains the latest **30** snapshots with SHA-256 digests.
- **Safety:** Never stores password hashes, API keys, or session tokens. Every rollback automatically creates a **`pre-rollback`** safety snapshot first, executes inside a PostgreSQL transaction (`BEGIN` / `COMMIT` / `ROLLBACK`), and invalidates Redis/memory caches.

## 2. Daily Scheduled Backup (GitHub Actions)
Workflow: `.github/workflows/auto-backup-rollback.yml` (runs daily at **07:30 AM IST / 02:00 UTC**).

To activate:
1. Add **`JOB_WORKER_SECRET`** (long random string, 32+ chars) in **Vercel → Settings → Environment Variables**.
2. Add **`APP_BASE_URL`** (e.g., `https://frontend-taupe-mu-74.vercel.app`) and the same **`JOB_WORKER_SECRET`** in **GitHub → Settings → Secrets and variables → Actions**.

## 3. Full Database & Deployment Rollbacks
- **Supabase Database:** Daily automated backups & restore are managed inside **Supabase Dashboard → Database → Backups** (enable Point-in-Time Recovery on Pro plans for second-level rollback).
- **Vercel App Deployment:** Open **Vercel → Deployments → choose last working build → ⋯ → Instant Rollback**.
- **TallyPrime Source of Truth:** The Windows Connector is strictly **read-only** against TallyPrime; historical vouchers remain safely in Tally and in the DPAPI-protected local SQLite offline queue (`%LocalAppData%\DePaulTallyConnector\offline_queue.db`).
