begin;
create function erp_allowed(session_id uuid, capability text)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
 select exists(
 select 1 from admins a join erp_sessions s on s.actor=a.id cross join erp_control c
 where s.id=session_id and s.revoked is null and s.expires>now() and a.is_active and not a.suspended
 and not exists(select from erp_staff where account=a.id and not active)
 and case
 when split_part(capability,'.',1)='emergency' then a.role='superadmin' and s.mfa
 when 'sensitive'=any(c.flags) then false
 when c.flags && array['readonly','writes'] and split_part(capability,'.',2) not in ('view','export') then false
 when a.role='superadmin' then true
 when split_part(capability,'.',1) in ('admins','roles') then false
 else capability in ('inbox.view','inbox.edit') or capability=any(a.grants) or
 capability=any(case a.erp_role
 when 'Principal' then array['staff.view','staff.edit','enquiries.view','enquiries.edit','accounts.view','audit.view']
 when 'Vice Principal' then array['staff.view','enquiries.view']
 when 'Accountant' then array['accounts.view','accounts.export']
 when 'Admission Officer' then array['enquiries.view','enquiries.edit']
 when 'Website Manager' then array['settings.view','settings.create','settings.publish']
 when 'Security Administrator' then array['security.view','security.edit','monitor.view','audit.view','finance.view']
 else array[]::text[] end)
 end)
$$;
revoke execute on function erp_allowed(uuid,text) from public,anon,authenticated;
create function erp_staff_revoke() returns trigger language plpgsql as $$
begin
 if (old.active,old.account) is distinct from (new.active,new.account) then
 update erp_sessions set revoked=now() where actor in (old.account,new.account) and revoked is null;
 end if;
 return new;
end $$;
create trigger staff_revoke after update on erp_staff for each row execute function erp_staff_revoke();
commit;