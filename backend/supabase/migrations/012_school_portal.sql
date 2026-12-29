begin;
create table if not exists website_settings (
  id text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


alter table website_settings enable row level security;

-- Migration 008: Manual Web Design live visual editor state (theme, element overrides, custom CSS).

create table if not exists web_design_state (
  id text primary key,
  design jsonb not null default '{}'::jsonb,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table web_design_state enable row level security;

-- Migration 017: Student portal accounts, temporary passwords, ID card number login, and class/year filtering.

create table if not exists students (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) <= 120),
  email text not null check (char_length(email) <= 254),
  login_id text not null check (char_length(login_id) <= 60),
  id_card_number text not null default '' check (char_length(id_card_number) <= 60),
  class_name text not null check (char_length(class_name) <= 40),
  academic_year text not null check (char_length(academic_year) <= 20),
  section text not null default '' check (char_length(section) <= 20),
  roll_number text not null default '' check (char_length(roll_number) <= 40),
  phone text not null default '' check (char_length(phone) <= 30),
  password_hash text not null,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  password_changed_at timestamptz,
  last_login_at timestamptz,
  session_valid_after timestamptz,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists students_email_unique_idx
  on students (lower(email));

create unique index if not exists students_login_id_unique_idx
  on students (lower(login_id));

create unique index if not exists students_id_card_unique_idx
  on students (lower(id_card_number))
  where id_card_number <> '';

create index if not exists students_class_year_idx
  on students (academic_year desc, class_name, name);

alter table students enable row level security;


create table if not exists security_events (
  id text primary key default gen_random_uuid()::text,
  event_type text not null check (char_length(event_type) <= 80),
  severity text not null default 'info' check (severity in ('info', 'warning', 'high', 'critical')),
  actor text not null default '' check (char_length(actor) <= 254),
  ip_address text not null default '' check (char_length(ip_address) <= 120),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  path text not null default '' check (char_length(path) <= 300),
  summary text not null check (char_length(summary) <= 500),
  details jsonb not null default '{}'::jsonb,
  occurrence_count integer not null default 1,
  last_seen_at timestamptz not null default now(),
  resolved boolean not null default false,
  resolved_by text not null default '',
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

alter table security_events
  add column if not exists occurrence_count integer not null default 1,
  add column if not exists last_seen_at timestamptz not null default now();

create index if not exists security_events_created_idx
  on security_events (created_at desc);

create index if not exists security_events_type_created_idx
  on security_events (event_type, created_at desc);

create index if not exists security_events_unresolved_idx
  on security_events (resolved, severity, created_at desc);

create index if not exists security_events_last_seen_idx
  on security_events (last_seen_at desc);

create index if not exists security_events_type_last_seen_idx
  on security_events (event_type, last_seen_at desc);

create index if not exists security_events_ip_last_seen_idx
  on security_events (ip_address, last_seen_at desc)
  where ip_address <> '';

create index if not exists security_events_unresolved_alert_idx
  on security_events (last_seen_at desc)
  where resolved = false and severity in ('warning', 'high', 'critical');

alter table security_events enable row level security;
revoke all on website_settings,web_design_state,students,security_events from public,anon,authenticated;
-- Stores uploaded images and disclosure documents in Supabase PostgreSQL
-- when SUPABASE_SERVICE_ROLE_KEY is not configured for Supabase Storage REST API.
create table if not exists app_storage_objects (
  bucket text not null,
  object_path text not null,
  content_type text not null default 'application/octet-stream',
  data bytea not null,
  size_bytes integer not null,
  updated_at timestamptz not null default now(),
  primary key (bucket, object_path)
);

alter table app_storage_objects enable row level security;
revoke all on app_storage_objects from public,anon,authenticated;
commit;
