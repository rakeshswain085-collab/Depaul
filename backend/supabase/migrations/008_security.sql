begin;
create index on erp_usage(at);
create index on erp_log(event,at);
create function erp_alert() returns trigger language plpgsql as $$
begin
 if new.event='login_limited' then
 perform pg_advisory_xact_lock(123921);
 if not exists(select from erp_incidents where at>now()-interval '5 minutes') then
 insert into erp_incidents(event_id,severity) values(new.id,'Medium');
 end if;
 end if;
 return new;
end $$;
create trigger detect_limits after insert on erp_log for each row execute function erp_alert();
create function erp_reserve(cost bigint,daily bigint,monthly bigint)
returns bigint language plpgsql as $$
declare reservation bigint;
begin
 if cost is null or daily is null or monthly is null or cost<=0 then return null; end if;
 perform pg_advisory_xact_lock(121791);
 if exists(select from erp_control where flags && array['paid','ai','writes','readonly','sensitive'])
 or exists(select from erp_usage where outcome='failed' and at>now()-interval '1 hour')
 or cost+coalesce((select sum(reserved_micro_usd) from erp_usage where at>=date_trunc('day',now())),0)>daily
 or cost+coalesce((select sum(reserved_micro_usd) from erp_usage where at>=date_trunc('month',now())),0)>monthly
 then return null; end if;
 insert into erp_usage(reserved_micro_usd,outcome) values(cost,'reserved') returning id into reservation;
 return reservation;
end $$;
revoke execute on function erp_reserve(bigint,bigint,bigint) from public,anon,authenticated;
commit;