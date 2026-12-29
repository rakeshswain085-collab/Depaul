begin;
create table public.leadership_messages (
  role text primary key check (role in ('chairman','principal')),
  name text not null check (length(trim(name)) between 1 and 120),
  designation text not null check (length(trim(designation)) between 1 and 160),
  heading text not null check (length(trim(heading)) between 1 and 200),
  body text not null check (length(trim(body)) between 1 and 10000),
  updated_by text not null references public.admins(id),
  updated_at timestamptz not null default now()
);
alter table public.leadership_messages enable row level security;
revoke all on public.leadership_messages from public, anon, authenticated;
commit;