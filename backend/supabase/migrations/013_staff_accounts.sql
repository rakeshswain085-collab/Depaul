begin;
alter table public.admins add column must_change_password boolean not null default false;
alter table public.erp_staff
  add column email text,
  add column reporting_manager text references public.erp_staff(id),
  add constraint staff_manager_not_self check (reporting_manager <> id);

alter function public.erp_allowed(uuid,text) rename to erp_allowed_before_staff_accounts;
create function public.erp_allowed(session_id uuid, capability text)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
  select erp_allowed_before_staff_accounts(session_id, capability)
    and exists (
      select from erp_sessions s join admins a on a.id=s.actor
      where s.id=session_id and not a.must_change_password
    )
$$;
revoke execute on function public.erp_allowed(uuid,text) from public,anon,authenticated;
commit;
