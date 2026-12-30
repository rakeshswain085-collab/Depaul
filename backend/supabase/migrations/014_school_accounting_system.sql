-- 014_school_accounting_system.sql
-- Complete School Accounting & Financial Management System integrated with Tally ERP 9 / TallyPrime.
-- Safe, backward-compatible, idempotent migration. Does NOT reset or alter existing school records.

begin;

-- Ensure pgcrypto is available for UUID generation when needed
create extension if not exists pgcrypto;

-- ============================================================================
-- 1. CORE COMPANY, FINANCIAL YEAR, GROUPS & LEDGERS
-- ============================================================================

create table if not exists accounting_companies (
  id text primary key default gen_random_uuid()::text,
  tally_company_guid text not null,
  tally_company_name text not null check (char_length(tally_company_name) between 1 and 200),
  display_name text not null check (char_length(display_name) between 1 and 200),
  school_code text not null default 'DEPAUL-ASKA' check (char_length(school_code) <= 60),
  address text not null default '',
  state text not null default 'Odisha',
  country text not null default 'India',
  currency_code text not null default 'INR' check (char_length(currency_code) = 3),
  tally_version text not null default '',
  books_from date,
  financial_year_start date,
  is_active boolean not null default true,
  is_primary boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tally_company_guid)
);

create index if not exists accounting_companies_active_idx
  on accounting_companies (is_active, is_primary desc, tally_company_name);

create table if not exists accounting_financial_years (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  label text not null check (char_length(label) between 4 and 40),
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  is_locked boolean not null default false,
  locked_by text,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounting_fy_date_range check (end_date >= start_date),
  unique (company_id, start_date, end_date)
);

create index if not exists accounting_fy_company_current_idx
  on accounting_financial_years (company_id, is_current desc, start_date desc);

create table if not exists accounting_groups (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  tally_guid text not null,
  tally_master_id text not null default '',
  tally_alter_id bigint not null default 0,
  name text not null check (char_length(name) between 1 and 200),
  parent_group_name text not null default '',
  primary_group_type text not null default 'Other'
    check (primary_group_type in ('Assets', 'Liabilities', 'Income', 'Expenses', 'Equity', 'Cash', 'Bank', 'FeeIncome', 'Salary', 'Other')),
  is_revenue boolean not null default false,
  is_reserved boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, tally_guid)
);

create index if not exists accounting_groups_company_name_idx
  on accounting_groups (company_id, name);

create table if not exists accounting_ledgers (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  group_id text references accounting_groups(id) on delete set null,
  tally_guid text not null,
  tally_master_id text not null default '',
  tally_alter_id bigint not null default 0,
  name text not null check (char_length(name) between 1 and 250),
  alias text not null default '',
  parent_group_name text not null default '',
  ledger_type text not null default 'general'
    check (ledger_type in ('cash', 'bank', 'student', 'fee_income', 'admission_fee', 'tuition_fee', 'transport_fee', 'exam_fee', 'other_income', 'expense', 'salary', 'refund', 'general')),
  opening_balance numeric(18,2) not null default 0.00,
  closing_balance numeric(18,2) not null default 0.00,
  currency_code text not null default 'INR',
  bank_account_no_masked text not null default '',
  ifsc_code text not null default '',
  is_active boolean not null default true,
  is_deleted_in_tally boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, tally_guid)
);

create index if not exists accounting_ledgers_company_type_idx
  on accounting_ledgers (company_id, ledger_type, is_active);
create index if not exists accounting_ledgers_company_name_idx
  on accounting_ledgers (company_id, lower(name));

-- ============================================================================
-- 2. VOUCHERS, ENTRIES, VERSION HISTORY & NORMALIZED TRANSACTIONS
-- ============================================================================

create table if not exists accounting_vouchers (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  financial_year_id text references accounting_financial_years(id) on delete set null,
  tally_guid text not null,
  tally_master_id text not null default '',
  tally_alter_id bigint not null default 0,
  voucher_number text not null default '',
  voucher_type text not null check (char_length(voucher_type) between 1 and 80),
  voucher_date date not null,
  effective_date date,
  recorded_at timestamptz,
  narration text not null default '',
  party_ledger_name text not null default '',
  reference_number text not null default '',
  payment_method text not null default 'Unknown'
    check (payment_method in ('Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Card', 'DD', 'Online', 'Journal', 'Other', 'Unknown')),
  total_debit numeric(18,2) not null default 0.00 check (total_debit >= 0),
  total_credit numeric(18,2) not null default 0.00 check (total_credit >= 0),
  net_amount numeric(18,2) not null default 0.00 check (net_amount >= 0),
  status text not null default 'active'
    check (status in ('active', 'modified', 'cancelled', 'deleted_in_tally', 'optional', 'pending_review')),
  is_cancelled boolean not null default false,
  is_optional boolean not null default false,
  is_deleted_in_tally boolean not null default false,
  version_no integer not null default 1 check (version_no >= 1),
  payload_hash text not null default '',
  source_system text not null default 'tally'
    check (source_system in ('tally', 'tally_erp9', 'tally_prime', 'tally_prime_edit_log', 'website')),
  source_version text not null default '',
  created_by_tally text not null default '',
  raw_metadata jsonb not null default '{}'::jsonb,
  first_synced_at timestamptz not null default now(),
  last_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, tally_guid)
);

create index if not exists accounting_vouchers_date_idx
  on accounting_vouchers (company_id, voucher_date desc, voucher_type);
create index if not exists accounting_vouchers_fy_idx
  on accounting_vouchers (financial_year_id, voucher_date desc);
create index if not exists accounting_vouchers_status_idx
  on accounting_vouchers (company_id, status, voucher_date desc);
create index if not exists accounting_vouchers_alter_idx
  on accounting_vouchers (company_id, tally_alter_id desc);

create table if not exists accounting_voucher_entries (
  id text primary key default gen_random_uuid()::text,
  voucher_id text not null references accounting_vouchers(id) on delete cascade,
  company_id text not null references accounting_companies(id) on delete cascade,
  ledger_id text references accounting_ledgers(id) on delete set null,
  line_no integer not null check (line_no >= 1),
  ledger_name text not null,
  entry_type text not null check (entry_type in ('debit', 'credit')),
  amount numeric(18,2) not null check (amount >= 0),
  bill_reference text not null default '',
  cost_center text not null default '',
  payment_instrument_no text not null default '',
  payment_instrument_date date,
  bank_name text not null default '',
  created_at timestamptz not null default now(),
  unique (voucher_id, line_no)
);

create index if not exists accounting_voucher_entries_ledger_idx
  on accounting_voucher_entries (company_id, ledger_name, created_at desc);

create table if not exists accounting_voucher_versions (
  id bigint generated always as identity primary key,
  voucher_id text not null references accounting_vouchers(id) on delete cascade,
  company_id text not null references accounting_companies(id) on delete cascade,
  version_no integer not null check (version_no >= 1),
  tally_alter_id bigint not null default 0,
  change_type text not null check (change_type in ('created', 'modified', 'cancelled', 'deleted_in_tally', 'restored')),
  previous_status text,
  new_status text not null,
  snapshot jsonb not null,
  changed_by text not null default 'tally-connector',
  changed_at timestamptz not null default now(),
  unique (voucher_id, version_no)
);

create index if not exists accounting_voucher_versions_voucher_idx
  on accounting_voucher_versions (voucher_id, version_no desc);

create table if not exists accounting_transactions (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  financial_year_id text references accounting_financial_years(id) on delete set null,
  voucher_id text references accounting_vouchers(id) on delete set null,
  student_id text references students(id) on delete set null,
  source_unique_key text not null,
  transaction_date date not null,
  transaction_time timestamptz,
  voucher_number text not null default '',
  voucher_type text not null default 'Receipt',
  student_admission_no text not null default '',
  student_name text not null default '',
  class_name text not null default '',
  section text not null default '',
  category text not null default 'Other Income'
    check (category in (
      'Admission Fee', 'Registration Fee', 'Tuition Fee', 'Development Fee',
      'Transport Fee', 'Examination Fee', 'Library Fee', 'Laboratory Fee',
      'Hostel Fee', 'Other Fee', 'Other Income', 'Expenditure', 'Salary',
      'Refund', 'Contra', 'Journal', 'Opening Balance', 'Adjustment'
    )),
  ledger_name text not null default '',
  payment_method text not null default 'Unknown',
  amount numeric(18,2) not null check (amount >= 0),
  direction text not null check (direction in ('debit', 'credit')),
  status text not null default 'confirmed'
    check (status in ('confirmed', 'pending', 'modified', 'cancelled', 'deleted_in_tally', 'flagged')),
  source_system text not null default 'tally'
    check (source_system in ('tally', 'tally_erp9', 'tally_prime', 'tally_prime_edit_log', 'website')),
  created_by_name text not null default '',
  notes text not null default '',
  anomaly_flags jsonb not null default '[]'::jsonb,
  last_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, source_unique_key)
);

create index if not exists accounting_tx_date_idx
  on accounting_transactions (company_id, transaction_date desc, created_at desc);
create index if not exists accounting_tx_category_idx
  on accounting_transactions (company_id, category, transaction_date desc);
create index if not exists accounting_tx_student_idx
  on accounting_transactions (student_id, transaction_date desc) where student_id is not null;
create index if not exists accounting_tx_status_idx
  on accounting_transactions (company_id, status, transaction_date desc);

-- ============================================================================
-- 3. CONNECTOR DEVICES, TOKENS, ACTIVATION CODES, HEARTBEATS & SYNC ENGINE
-- ============================================================================

create table if not exists accounting_connector_devices (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete set null,
  device_name text not null check (char_length(device_name) between 1 and 150),
  computer_name text not null default '' check (char_length(computer_name) <= 150),
  os_version text not null default '',
  machine_fingerprint_hash text not null default '',
  connector_version text not null default '',
  tally_app_name text not null default '',
  tally_version text not null default '',
  tally_interface text not null default 'xml_http' check (tally_interface in ('xml_http', 'odbc', 'hybrid')),
  tally_port integer not null default 9000 check (tally_port between 1 and 65535),
  tally_company_name text not null default '',
  tally_company_guid text not null default '',
  financial_year_label text not null default '',
  sync_interval_seconds integer not null default 30 check (sync_interval_seconds between 10 and 3600),
  status text not null default 'disconnected'
    check (status in (
      'connected', 'disconnected', 'synchronizing', 'tally_not_running',
      'internet_unavailable', 'authentication_failed', 'update_required',
      'synchronization_failed', 'paused', 'revoked'
    )),
  health_score integer not null default 100 check (health_score between 0 and 100),
  is_paused boolean not null default false,
  is_revoked boolean not null default false,
  revoked_by text,
  revoked_at timestamptz,
  revoke_reason text not null default '',
  registered_by text references admins(id) on delete set null,
  last_heartbeat_at timestamptz,
  last_successful_sync_at timestamptz,
  next_scheduled_sync_at timestamptz,
  total_synced_records bigint not null default 0,
  pending_records integer not null default 0,
  failed_records integer not null default 0,
  last_error_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounting_connector_devices_status_idx
  on accounting_connector_devices (is_revoked, status, last_heartbeat_at desc);

create table if not exists accounting_connector_activation_codes (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete set null,
  code_hash text not null unique,
  code_prefix text not null,
  device_label text not null default '',
  created_by text references admins(id) on delete set null,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_device_id text references accounting_connector_devices(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists accounting_activation_codes_exp_idx
  on accounting_connector_activation_codes (expires_at desc) where used_at is null and revoked_at is null;

create table if not exists accounting_connector_tokens (
  id text primary key default gen_random_uuid()::text,
  device_id text not null references accounting_connector_devices(id) on delete cascade,
  token_hash text not null unique,
  token_family uuid not null default gen_random_uuid(),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  replaced_by_token_id text references accounting_connector_tokens(id) on delete set null
);

create index if not exists accounting_connector_tokens_device_idx
  on accounting_connector_tokens (device_id, expires_at desc) where revoked_at is null;

create table if not exists accounting_connector_heartbeats (
  id bigint generated always as identity primary key,
  device_id text not null references accounting_connector_devices(id) on delete cascade,
  status text not null,
  tally_running boolean not null default false,
  tally_port integer not null default 9000,
  tally_version text not null default '',
  connector_version text not null default '',
  company_name text not null default '',
  company_guid text not null default '',
  pending_queue_count integer not null default 0,
  failed_queue_count integer not null default 0,
  cpu_percent numeric(5,2),
  memory_mb numeric(10,2),
  ip_address text not null default '',
  received_at timestamptz not null default now()
);

create index if not exists accounting_heartbeats_device_time_idx
  on accounting_connector_heartbeats (device_id, received_at desc);

create table if not exists accounting_sync_jobs (
  id text primary key default gen_random_uuid()::text,
  device_id text references accounting_connector_devices(id) on delete set null,
  company_id text references accounting_companies(id) on delete set null,
  job_type text not null check (job_type in ('full_sync', 'incremental_sync', 'reconciliation', 'master_sync', 'voucher_sync', 'manual_sync', 'retry_failed')),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'partial', 'failed', 'cancelled')),
  started_at timestamptz,
  completed_at timestamptz,
  records_received integer not null default 0,
  records_inserted integer not null default 0,
  records_updated integer not null default 0,
  records_skipped integer not null default 0,
  records_failed integer not null default 0,
  alter_id_from bigint not null default 0,
  alter_id_to bigint not null default 0,
  correlation_id text not null default '',
  triggered_by text not null default 'scheduler',
  error_summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists accounting_sync_jobs_company_idx
  on accounting_sync_jobs (company_id, created_at desc);

create table if not exists accounting_sync_checkpoints (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  device_id text references accounting_connector_devices(id) on delete set null,
  stream_name text not null check (stream_name in ('groups', 'ledgers', 'vouchers', 'balances', 'company')),
  last_alter_id bigint not null default 0,
  last_voucher_date date,
  last_cursor text not null default '',
  last_full_reconciliation_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (company_id, stream_name)
);

create table if not exists accounting_sync_logs (
  id bigint generated always as identity primary key,
  job_id text references accounting_sync_jobs(id) on delete set null,
  device_id text references accounting_connector_devices(id) on delete set null,
  company_id text references accounting_companies(id) on delete set null,
  level text not null default 'info' check (level in ('debug', 'info', 'warning', 'error')),
  event_type text not null,
  message text not null,
  correlation_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists accounting_sync_logs_time_idx
  on accounting_sync_logs (created_at desc);

create table if not exists accounting_sync_errors (
  id text primary key default gen_random_uuid()::text,
  job_id text references accounting_sync_jobs(id) on delete set null,
  device_id text references accounting_connector_devices(id) on delete set null,
  company_id text references accounting_companies(id) on delete set null,
  entity_type text not null default 'voucher',
  entity_ref text not null default '',
  error_code text not null default '',
  error_message text not null,
  payload_sanitized jsonb not null default '{}'::jsonb,
  retry_count integer not null default 0,
  next_retry_at timestamptz,
  resolved boolean not null default false,
  resolved_by text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists accounting_sync_errors_open_idx
  on accounting_sync_errors (resolved, created_at desc);

-- ============================================================================
-- 4. RECONCILIATION, IMMUTABLE AUDIT LOGS, SETTINGS, NOTIFICATIONS & REALTIME
-- ============================================================================

create table if not exists accounting_reconciliation (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  financial_year_id text references accounting_financial_years(id) on delete set null,
  reconciliation_type text not null
    check (reconciliation_type in ('voucher_vs_transaction', 'student_fee_vs_receipt', 'cash_balance', 'bank_balance', 'admission_payment', 'cancelled_modified')),
  reference_key text not null,
  reconciliation_date date not null default current_date,
  tally_amount numeric(18,2) not null default 0.00,
  website_amount numeric(18,2) not null default 0.00,
  difference_amount numeric(18,2) generated always as (tally_amount - website_amount) stored,
  status text not null default 'matched' check (status in ('matched', 'mismatch', 'under_review', 'resolved')),
  notes text not null default '',
  reviewed_by text references admins(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounting_reconciliation_status_idx
  on accounting_reconciliation (company_id, status, reconciliation_date desc);

create table if not exists accounting_audit_logs (
  id bigint generated always as identity primary key,
  company_id text references accounting_companies(id) on delete set null,
  actor_id text,
  actor_name text not null default '',
  actor_role text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text not null default '',
  correlation_id text not null default '',
  ip_address text not null default '',
  before_state jsonb,
  after_state jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists accounting_audit_logs_time_idx
  on accounting_audit_logs (created_at desc);
create index if not exists accounting_audit_logs_entity_idx
  on accounting_audit_logs (entity_type, entity_id, created_at desc);

create or replace function accounting_prevent_audit_tamper()
returns trigger language plpgsql as $$
begin
  raise exception 'accounting_audit_logs is append-only and cannot be modified';
end $$;

drop trigger if exists preserve_accounting_audit_logs on accounting_audit_logs;
create trigger preserve_accounting_audit_logs
  before update or delete or truncate on accounting_audit_logs
  for each statement execute function accounting_prevent_audit_tamper();

create table if not exists accounting_settings (
  id text primary key default 'default',
  school_name text not null default 'De-Paul Senior Secondary School',
  timezone text not null default 'Asia/Kolkata',
  currency_code text not null default 'INR',
  sync_interval_seconds integer not null default 30 check (sync_interval_seconds between 10 and 3600),
  read_only_tally_mode boolean not null default true,
  large_transaction_threshold numeric(18,2) not null default 25000.00 check (large_transaction_threshold >= 0),
  expense_approval_threshold numeric(18,2) not null default 10000.00 check (expense_approval_threshold >= 0),
  duplicate_detection_window_minutes integer not null default 15,
  data_retention_days integer not null default 2555,
  enabled_modules jsonb not null default '{
    "tally_connector": true,
    "student_fees": true,
    "admissions": true,
    "approvals": true,
    "reports": true,
    "analytics": true,
    "notifications": true,
    "budgets": true,
    "reconciliation": true
  }'::jsonb,
  latest_connector_version text not null default '1.0.0',
  min_connector_version text not null default '1.0.0',
  updated_by text references admins(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into accounting_settings (id) values ('default') on conflict (id) do nothing;

create table if not exists accounting_notifications (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete set null,
  recipient_role text not null default 'all'
    check (recipient_role in ('all', 'superadmin', 'admin', 'principal', 'accountant', 'assistant_accountant', 'financial_auditor', 'custom')),
  recipient_user_id text references admins(id) on delete cascade,
  notification_type text not null,
  severity text not null default 'info' check (severity in ('info', 'success', 'warning', 'critical')),
  title text not null check (char_length(title) <= 200),
  message text not null check (char_length(message) <= 1000),
  link_href text not null default '',
  entity_ref text not null default '',
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists accounting_notifications_unread_idx
  on accounting_notifications (is_read, created_at desc);

create table if not exists accounting_notification_preferences (
  user_id text primary key references admins(id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  muted_types text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists accounting_realtime_events (
  id bigint generated always as identity primary key,
  company_id text,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text,
  created_at timestamptz not null default now()
);

create unique index if not exists accounting_realtime_dedupe_idx
  on accounting_realtime_events (dedupe_key) where dedupe_key is not null;
create index if not exists accounting_realtime_created_idx
  on accounting_realtime_events (id desc);

create table if not exists accounting_idempotency_keys (
  key_hash text primary key,
  scope text not null,
  status_code integer not null default 200,
  response_body jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists accounting_idempotency_exp_idx
  on accounting_idempotency_keys (expires_at);

-- ============================================================================
-- 5. GRANULAR RBAC: CUSTOM ROLES & PER-USER PERMISSION OVERRIDES
-- ============================================================================

create table if not exists accounting_custom_roles (
  id text primary key default gen_random_uuid()::text,
  name text not null unique check (char_length(name) between 2 and 80),
  description text not null default '',
  permissions text[] not null default '{}',
  created_by text references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists accounting_user_permissions (
  user_id text primary key references admins(id) on delete cascade,
  accounting_role text not null default 'Custom Authorized User'
    check (accounting_role in (
      'Super Admin', 'Admin', 'Principal', 'Accountant',
      'Assistant Accountant', 'Financial Auditor', 'Custom Authorized User'
    )),
  custom_role_id text references accounting_custom_roles(id) on delete set null,
  granted_permissions text[] not null default '{}',
  revoked_permissions text[] not null default '{}',
  updated_by text references admins(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 6. APPROVAL WORKFLOWS
-- ============================================================================

create table if not exists accounting_approval_requests (
  id text primary key default gen_random_uuid()::text,
  request_number text not null unique,
  company_id text references accounting_companies(id) on delete set null,
  request_type text not null
    check (request_type in (
      'expense', 'refund', 'fee_concession', 'scholarship',
      'adjustment', 'unusual_transaction', 'reconciliation_discrepancy', 'settings_change'
    )),
  title text not null check (char_length(title) between 2 and 200),
  reason text not null,
  requested_amount numeric(18,2) not null default 0.00 check (requested_amount >= 0),
  supporting_documents jsonb not null default '[]'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'under_review', 'approved', 'rejected', 'awaiting_tally_sync', 'completed', 'cancelled')),
  submitted_by text references admins(id) on delete set null,
  submitted_by_name text not null default '',
  reviewed_by text references admins(id) on delete set null,
  reviewed_by_name text not null default '',
  reviewed_at timestamptz,
  review_comments text not null default '',
  final_voucher_id text references accounting_vouchers(id) on delete set null,
  final_voucher_ref text not null default '',
  student_id text references students(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accounting_approval_requests_status_idx
  on accounting_approval_requests (status, created_at desc);

create table if not exists accounting_approval_history (
  id bigint generated always as identity primary key,
  request_id text not null references accounting_approval_requests(id) on delete cascade,
  previous_status text,
  new_status text not null,
  actor_id text references admins(id) on delete set null,
  actor_name text not null default '',
  comments text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists accounting_approval_history_req_idx
  on accounting_approval_history (request_id, created_at desc);

-- ============================================================================
-- 7. STUDENT LEDGER MAPPING, FEES, ASSESSMENTS, PAYMENTS, RECEIPTS & ADMISSIONS
-- ============================================================================

create table if not exists student_ledger_mappings (
  id text primary key default gen_random_uuid()::text,
  company_id text not null references accounting_companies(id) on delete cascade,
  student_id text not null references students(id) on delete cascade,
  ledger_id text references accounting_ledgers(id) on delete set null,
  tally_ledger_name text not null,
  admission_number text not null,
  verification_status text not null default 'verified'
    check (verification_status in ('pending_review', 'verified', 'rejected')),
  verified_by text references admins(id) on delete set null,
  verified_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, student_id),
  unique (company_id, tally_ledger_name)
);

create table if not exists student_fee_categories (
  id text primary key default gen_random_uuid()::text,
  code text not null unique,
  name text not null unique check (char_length(name) between 2 and 100),
  description text not null default '',
  frequency text not null default 'monthly'
    check (frequency in ('one_time', 'monthly', 'quarterly', 'annual', 'custom')),
  is_admission_fee boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into student_fee_categories (code, name, frequency, is_admission_fee, sort_order) values
  ('ADMISSION', 'Admission Fee', 'one_time', true, 1),
  ('REGISTRATION', 'Registration Fee', 'one_time', true, 2),
  ('TUITION', 'Tuition Fee', 'monthly', false, 3),
  ('DEVELOPMENT', 'Development Fee', 'annual', true, 4),
  ('TRANSPORT', 'Transport Fee', 'monthly', false, 5),
  ('EXAM', 'Examination Fee', 'quarterly', false, 6),
  ('LIBRARY', 'Library Fee', 'annual', false, 7),
  ('LAB', 'Laboratory Fee', 'annual', false, 8),
  ('HOSTEL', 'Hostel Fee', 'monthly', false, 9),
  ('OTHER', 'Other Fee', 'custom', false, 10)
on conflict (code) do nothing;

create table if not exists student_fee_structures (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete set null,
  academic_year text not null,
  class_name text not null,
  category_id text not null references student_fee_categories(id) on delete restrict,
  amount numeric(18,2) not null check (amount >= 0),
  frequency text not null default 'monthly'
    check (frequency in ('one_time', 'monthly', 'quarterly', 'annual', 'custom')),
  due_day_of_month integer check (due_day_of_month between 1 and 31),
  late_fee_amount numeric(18,2) not null default 0.00 check (late_fee_amount >= 0),
  is_active boolean not null default true,
  created_by text references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year, class_name, category_id)
);

create table if not exists student_fee_assessments (
  id text primary key default gen_random_uuid()::text,
  student_id text not null references students(id) on delete cascade,
  structure_id text references student_fee_structures(id) on delete set null,
  category_id text not null references student_fee_categories(id) on delete restrict,
  academic_year text not null,
  billing_period text not null default 'Annual',
  base_amount numeric(18,2) not null check (base_amount >= 0),
  discount_amount numeric(18,2) not null default 0.00 check (discount_amount >= 0),
  late_fee_amount numeric(18,2) not null default 0.00 check (late_fee_amount >= 0),
  net_payable numeric(18,2) generated always as (greatest(base_amount - discount_amount + late_fee_amount, 0)) stored,
  paid_amount numeric(18,2) not null default 0.00 check (paid_amount >= 0),
  due_date date,
  status text not null default 'pending' check (status in ('pending', 'partial', 'paid', 'waived', 'overdue', 'cancelled')),
  notes text not null default '',
  created_by text references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists student_fee_assessments_student_idx
  on student_fee_assessments (student_id, academic_year, status);

create table if not exists student_fee_payments (
  id text primary key default gen_random_uuid()::text,
  student_id text not null references students(id) on delete cascade,
  assessment_id text references student_fee_assessments(id) on delete set null,
  company_id text references accounting_companies(id) on delete set null,
  tally_voucher_id text references accounting_vouchers(id) on delete set null,
  external_ref text,
  payment_date date not null,
  amount numeric(18,2) not null check (amount > 0),
  payment_method text not null default 'Cash',
  payment_type text not null default 'regular' check (payment_type in ('regular', 'partial', 'advance', 'admission', 'late_fee')),
  source_system text not null default 'tally' check (source_system in ('tally', 'website')),
  status text not null default 'confirmed' check (status in ('confirmed', 'pending', 'cancelled', 'refunded')),
  notes text not null default '',
  created_by text references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, external_ref)
);

create index if not exists student_fee_payments_student_idx
  on student_fee_payments (student_id, payment_date desc);

create table if not exists student_fee_receipts (
  id text primary key default gen_random_uuid()::text,
  receipt_number text not null unique,
  payment_id text not null unique references student_fee_payments(id) on delete cascade,
  student_id text not null references students(id) on delete cascade,
  company_id text references accounting_companies(id) on delete set null,
  tally_voucher_id text references accounting_vouchers(id) on delete set null,
  issue_date date not null,
  amount numeric(18,2) not null check (amount > 0),
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  receipt_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists student_fee_concessions (
  id text primary key default gen_random_uuid()::text,
  student_id text not null references students(id) on delete cascade,
  assessment_id text references student_fee_assessments(id) on delete set null,
  concession_type text not null check (concession_type in ('scholarship', 'discount', 'sibling', 'staff_ward', 'merit', 'custom')),
  amount numeric(18,2) not null check (amount >= 0),
  percentage numeric(5,2) check (percentage between 0 and 100),
  reason text not null,
  approval_request_id text references accounting_approval_requests(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'applied', 'revoked')),
  approved_by text references admins(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists student_fee_refunds (
  id text primary key default gen_random_uuid()::text,
  student_id text not null references students(id) on delete cascade,
  payment_id text references student_fee_payments(id) on delete set null,
  approval_request_id text references accounting_approval_requests(id) on delete set null,
  tally_voucher_id text references accounting_vouchers(id) on delete set null,
  refund_amount numeric(18,2) not null check (refund_amount > 0),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'completed_in_tally', 'cancelled')),
  requested_by text references admins(id) on delete set null,
  approved_by text references admins(id) on delete set null,
  approved_at timestamptz,
  refund_date date,
  created_at timestamptz not null default now()
);

create table if not exists admission_transactions (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete set null,
  student_id text references students(id) on delete set null,
  enquiry_id text references admission_enquiries(id) on delete set null,
  admission_number text not null,
  student_name text not null,
  class_name text not null,
  section text not null default '',
  admission_date date not null,
  admission_fee numeric(18,2) not null default 0.00 check (admission_fee >= 0),
  registration_fee numeric(18,2) not null default 0.00 check (registration_fee >= 0),
  tuition_fee numeric(18,2) not null default 0.00 check (tuition_fee >= 0),
  development_fee numeric(18,2) not null default 0.00 check (development_fee >= 0),
  transport_fee numeric(18,2) not null default 0.00 check (transport_fee >= 0),
  other_fees numeric(18,2) not null default 0.00 check (other_fees >= 0),
  total_payable numeric(18,2) generated always as (admission_fee + registration_fee + tuition_fee + development_fee + transport_fee + other_fees) stored,
  total_paid numeric(18,2) not null default 0.00 check (total_paid >= 0),
  payment_method text not null default 'Unknown',
  receipt_number text not null default '',
  payment_status text not null default 'pending' check (payment_status in ('pending', 'partial', 'paid', 'refunded')),
  tally_voucher_id text references accounting_vouchers(id) on delete set null,
  tally_voucher_ref text not null default '',
  mapping_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (admission_number)
);

create index if not exists admission_transactions_date_idx
  on admission_transactions (admission_date desc, payment_status);

-- ============================================================================
-- 8. BUDGETS & REPORT EXPORT AUDIT
-- ============================================================================

create table if not exists financial_budgets (
  id text primary key default gen_random_uuid()::text,
  company_id text references accounting_companies(id) on delete set null,
  financial_year_id text references accounting_financial_years(id) on delete set null,
  academic_year text not null,
  category text not null,
  budget_type text not null check (budget_type in ('income', 'expense')),
  allocated_amount numeric(18,2) not null check (allocated_amount >= 0),
  notes text not null default '',
  created_by text references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year, category, budget_type)
);

create table if not exists financial_report_exports (
  id text primary key default gen_random_uuid()::text,
  report_type text not null,
  format text not null check (format in ('pdf', 'xlsx', 'csv', 'print')),
  date_from date,
  date_to date,
  financial_year_label text not null default '',
  row_count integer not null default 0,
  exported_by text references admins(id) on delete set null,
  exported_by_name text not null default '',
  filters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 9. DATABASE-LEVEL RBAC FUNCTIONS
-- ============================================================================

create or replace function accounting_role_permissions(p_role text)
returns text[] language sql immutable as $$
  select case p_role
    when 'Super Admin' then array[
      'finance.view','finance.payments.view','finance.admissions.view','finance.connector.download',
      'finance.devices.manage','finance.requests.create','finance.expenses.approve','finance.refunds.approve',
      'finance.reports.export','finance.audit.view','finance.settings.manage','finance.permissions.manage',
      'finance.fees.manage','finance.reconcile.manage','finance.budgets.manage'
    ]
    when 'Admin' then array[
      'finance.view','finance.payments.view','finance.admissions.view','finance.connector.download',
      'finance.devices.manage','finance.requests.create','finance.expenses.approve','finance.refunds.approve',
      'finance.reports.export','finance.audit.view','finance.settings.manage','finance.permissions.manage',
      'finance.fees.manage','finance.reconcile.manage','finance.budgets.manage'
    ]
    when 'Principal' then array[
      'finance.view','finance.payments.view','finance.admissions.view',
      'finance.expenses.approve','finance.refunds.approve','finance.reports.export','finance.audit.view'
    ]
    when 'Accountant' then array[
      'finance.view','finance.payments.view','finance.admissions.view','finance.connector.download',
      'finance.devices.manage','finance.requests.create','finance.reports.export',
      'finance.fees.manage','finance.reconcile.manage','finance.budgets.manage'
    ]
    when 'Assistant Accountant' then array[
      'finance.view','finance.payments.view','finance.admissions.view','finance.requests.create'
    ]
    when 'Financial Auditor' then array[
      'finance.view','finance.payments.view','finance.admissions.view','finance.reports.export','finance.audit.view'
    ]
    else array[]::text[]
  end
$$;

create or replace function accounting_has_permission(p_admin_id text, p_permission text)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
  select exists (
    select 1
    from admins a
    left join accounting_user_permissions up on up.user_id = a.id
    left join accounting_custom_roles cr on cr.id = up.custom_role_id
    where a.id = p_admin_id
      and coalesce(a.is_active, true)
      and not coalesce((to_jsonb(a)->>'suspended')::boolean, false)
      and not (p_permission = any(coalesce(up.revoked_permissions, '{}'::text[])))
      and (
        a.role in ('superadmin', 'admin')
        or p_permission = any(coalesce(up.granted_permissions, '{}'::text[]))
        or p_permission = any(coalesce(cr.permissions, '{}'::text[]))
        or p_permission = any(accounting_role_permissions(coalesce(up.accounting_role, a.erp_role, '')))
      )
  )
$$;

revoke execute on function accounting_role_permissions(text) from public, anon, authenticated;
revoke execute on function accounting_has_permission(text, text) from public, anon, authenticated;

-- ============================================================================
-- 10. ROW LEVEL SECURITY & PRIVILEGE HARDENING
-- ============================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'accounting_companies','accounting_financial_years','accounting_groups','accounting_ledgers',
    'accounting_vouchers','accounting_voucher_entries','accounting_voucher_versions','accounting_transactions',
    'accounting_connector_devices','accounting_connector_activation_codes','accounting_connector_tokens',
    'accounting_connector_heartbeats','accounting_sync_jobs','accounting_sync_checkpoints',
    'accounting_sync_logs','accounting_sync_errors','accounting_reconciliation','accounting_audit_logs',
    'accounting_settings','accounting_notifications','accounting_notification_preferences',
    'accounting_realtime_events','accounting_idempotency_keys','accounting_custom_roles',
    'accounting_user_permissions','accounting_approval_requests','accounting_approval_history',
    'student_ledger_mappings','student_fee_categories','student_fee_structures',
    'student_fee_assessments','student_fee_payments','student_fee_receipts',
    'student_fee_concessions','student_fee_refunds','admission_transactions',
    'financial_budgets','financial_report_exports'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;

commit;
