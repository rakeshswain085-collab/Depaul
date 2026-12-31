-- 015_tally_connector_v2.sql
-- Non-destructive extensions for the new WPF TallyPrime Windows Connector:
--   * Historical multi-FY sync tracking
--   * Device Tally authorization verification status
--   * Configurable ledger-to-category mappings
--   * Redacted connector diagnostic reports
-- Safe, idempotent, backward-compatible. Does NOT delete or alter existing financial rows.

begin;

-- 1. Extend accounting_connector_devices with historical sync & auth verification fields
alter table accounting_connector_devices
  add column if not exists install_channel text not null default 'stable',
  add column if not exists last_historical_sync_at timestamptz,
  add column if not exists historical_fy_range text not null default '',
  add column if not exists auth_verified boolean not null default false,
  add column if not exists auth_verification_note text not null default '';

-- 2. Extend accounting_financial_years with sync metadata for dynamic multi-FY history
alter table accounting_financial_years
  add column if not exists is_historical boolean not null default false,
  add column if not exists voucher_count integer not null default 0,
  add column if not exists last_synced_at timestamptz;

-- 3. Configurable ledger-to-category mappings (so custom Tally ledger names classify accurately)
create table if not exists accounting_ledger_category_mappings (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete cascade,
  ledger_name_pattern text not null check (char_length(ledger_name_pattern) between 2 and 200),
  match_type text not null default 'contains' check (match_type in ('exact', 'contains', 'prefix')),
  target_category text not null check (target_category in (
    'Admission Fee', 'Registration Fee', 'Tuition Fee', 'Development Fee',
    'Transport Fee', 'Examination Fee', 'Library Fee', 'Laboratory Fee',
    'Hostel Fee', 'Other Fee', 'Other Income', 'Expenditure', 'Salary',
    'Refund', 'Contra', 'Journal', 'Opening Balance', 'Adjustment'
  )),
  priority integer not null default 100 check (priority between 1 and 1000),
  is_active boolean not null default true,
  created_by text references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounting_ledger_cat_map_active_idx
  on accounting_ledger_category_mappings (is_active, priority asc, ledger_name_pattern);

-- Avoid duplicate exact rules for the same company scope
create unique index if not exists accounting_ledger_cat_map_uniq_idx
  on accounting_ledger_category_mappings (coalesce(company_id, '__global__'), lower(ledger_name_pattern), match_type);

-- 4. Redacted connector diagnostic reports uploaded from Windows Connector
create table if not exists accounting_diagnostic_reports (
  id text primary key default gen_random_uuid()::text,
  device_id text references accounting_connector_devices(id) on delete set null,
  company_id text references accounting_companies(id) on delete set null,
  connector_version text not null default '',
  tally_app_name text not null default '',
  tally_version text not null default '',
  os_version text not null default '',
  report_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists accounting_diag_reports_device_idx
  on accounting_diagnostic_reports (device_id, created_at desc);

-- 5. Enable RLS & revoke direct public access (backend accesses via privileged server role after RBAC checks)
alter table accounting_ledger_category_mappings enable row level security;
alter table accounting_diagnostic_reports enable row level security;

revoke all on accounting_ledger_category_mappings from public, anon, authenticated;
revoke all on accounting_diagnostic_reports from public, anon, authenticated;

-- 6. Seed default school fee classification mappings safely (only if missing)
insert into accounting_ledger_category_mappings (company_id, ledger_name_pattern, match_type, target_category, priority)
values
  (null, 'admission fee', 'contains', 'Admission Fee', 10),
  (null, 'registration fee', 'contains', 'Registration Fee', 20),
  (null, 'tuition fee', 'contains', 'Tuition Fee', 30),
  (null, 'development fee', 'contains', 'Development Fee', 40),
  (null, 'transport fee', 'contains', 'Transport Fee', 50),
  (null, 'bus fee', 'contains', 'Transport Fee', 55),
  (null, 'exam fee', 'contains', 'Examination Fee', 60),
  (null, 'examination fee', 'contains', 'Examination Fee', 61),
  (null, 'library fee', 'contains', 'Library Fee', 70),
  (null, 'lab fee', 'contains', 'Laboratory Fee', 80),
  (null, 'laboratory fee', 'contains', 'Laboratory Fee', 81),
  (null, 'hostel fee', 'contains', 'Hostel Fee', 90),
  (null, 'salary', 'contains', 'Salary', 100),
  (null, 'payroll', 'contains', 'Salary', 101),
  (null, 'refund', 'contains', 'Refund', 110)
on conflict do nothing;

commit;
