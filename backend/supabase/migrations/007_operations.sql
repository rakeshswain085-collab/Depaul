begin;
alter table admins add column erp_role text, add column grants text[] not null default '{}',
 add column suspended boolean not null default false, add column otp_step bigint not null default -1;
create table erp_sessions(
 id uuid primary key, actor text references admins not null, issued timestamptz default now(),
 expires timestamptz not null, revoked timestamptz, mfa boolean not null);
create index on erp_sessions(actor,expires);
create table erp_log(id bigint generated always as identity primary key, at timestamptz default now(),
 actor text, event text not null, target text, source text);
create index on erp_log(target,at);
create function erp_immutable() returns trigger language plpgsql as $$
begin raise exception 'Append only'; end $$;
create trigger preserve_log before update or delete or truncate on erp_log for each statement execute function erp_immutable();
create function erp_protect() returns trigger language plpgsql as $$
begin
 if old.role='superadmin' and old.is_active and not old.suspended and
 (tg_op='DELETE' or new.role!='superadmin' or not new.is_active or new.suspended) then
 perform pg_advisory_xact_lock(928134);
 if not exists(select from admins where id<>old.id and role='superadmin' and is_active and not suspended)
 then raise exception 'Last super administrator'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 if (old.password_hash,old.role,old.erp_role,old.grants,old.is_active,old.suspended,old.email)
 is distinct from (new.password_hash,new.role,new.erp_role,new.grants,new.is_active,new.suspended,new.email)
 then update erp_sessions set revoked=now() where actor=old.id and revoked is null; end if;
 return new;
end $$;
create trigger protect_admin before update or delete on admins for each row execute function erp_protect();
create table erp_staff(id text primary key, name text not null, department text, designation text,
 category text check(category in ('Teaching','Non-teaching')), joined date, active boolean default true,
 account text unique references admins, phone text, photo text);
alter table admission_enquiries add column student text, add column parent text, add column grade text,
 add column assigned text references erp_staff, add column follow_up date;
create index on admission_enquiries(follow_up);
create table erp_notes(id bigint generated always as identity primary key, enquiry text references admission_enquiries on delete set null,
 actor text references admins, note text not null, at timestamptz default now());
create table erp_messages(id bigint generated always as identity primary key, recipient text references erp_staff,
 body text not null, due date, done boolean default false, at timestamptz default now());
create table erp_settings(id bigint generated always as identity primary key, data jsonb not null,
 author text references admins, at timestamptz default now(), published timestamptz);
create table erp_control(id boolean primary key default true check(id), flags text[] default '{}' not null);
insert into erp_control default values;
create table erp_limits(bucket text primary key, hits int not null, expires timestamptz not null);
create index on erp_limits(expires);
create table erp_incidents(id bigint generated always as identity primary key, event_id bigint unique references erp_log,
 severity text check(severity in ('Normal','Low','Medium','High','Critical')), state text default 'Suspected',
 recommendation text, at timestamptz default now());
create table erp_usage(id bigint generated always as identity primary key, at timestamptz default now(),
 reserved_micro_usd bigint check(reserved_micro_usd>0), tokens integer, outcome text);
create table erp_vouchers(company text, guid text, voucher_date date not null, kind text not null,
 received timestamptz default now(), primary key(company,guid));
create table erp_lines(company text,guid text,line_no int,ledger text not null, amount numeric(18,2) not null,
 primary key(company,guid,line_no), foreign key(company,guid) references erp_vouchers);
do $$ declare t text;
begin foreach t in array array['admins','admission_enquiries','erp_staff','erp_notes','erp_messages','erp_sessions','erp_log','erp_settings','erp_control','erp_limits','erp_incidents','erp_usage','erp_vouchers','erp_lines'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public,anon,authenticated',t);
end loop; end $$;
commit;