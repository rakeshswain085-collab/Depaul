begin;
create table erp_blocks(source inet primary key, expires timestamptz not null);
alter table erp_blocks enable row level security;
revoke all on erp_blocks from public,anon,authenticated;
commit;