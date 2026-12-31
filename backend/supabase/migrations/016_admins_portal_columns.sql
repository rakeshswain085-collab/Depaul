-- 016_admins_portal_columns.sql
-- Non-destructive migration adding Manage Admins & Tasks portal columns to public.admins
-- and creating public.admin_tasks if missing.

begin;

alter table public.admins
  add column if not exists login_id text,
  add column if not exists designation text not null default '',
  add column if not exists permissions jsonb not null default '[]'::jsonb,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists password_changed_at timestamptz,
  add column if not exists last_login_at timestamptz,
  add column if not exists created_by text;

create unique index if not exists admins_login_id_unique_idx
  on public.admins (lower(login_id))
  where login_id is not null and btrim(login_id) <> '';

create table if not exists public.admin_tasks (
  id text primary key default gen_random_uuid()::text,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  assigned_to_id text references public.admins(id) on delete set null,
  assigned_to_name text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  due_date date,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_tasks_status_idx
  on public.admin_tasks (status, created_at desc);

alter table public.admin_tasks enable row level security;
revoke all on public.admin_tasks from public, anon, authenticated;

commit;
