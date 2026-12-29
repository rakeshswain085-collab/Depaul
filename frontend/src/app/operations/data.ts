import { query } from "@/lib/database";
import { getCurrentAdmin } from "@/lib/auth";
import { can, defaults } from "@/lib/operations";
export async function records(
  k: string,
  q: string,
  page: number,
  download = false,
) {
  const a = await getCurrentAdmin(true);
  if (
    !a ||
    !can(a, k) ||
    (download && !can(a, k, "export")) ||
    (k !== "emergency" && a.flags.includes("sensitive"))
  )
    throw Error("Denied");
  if (
    !(
      await query("select 1 where erp_allowed($1,$2) and erp_allowed($1,$3)", [
        a.sid,
        k + ".view",
        k + (download ? ".export" : ".view"),
      ])
    ).rowCount
  )
    throw Error("Denied");
  if (download || k === "accounts")
    await query("insert into erp_log(actor,event) values($1,$2)", [
      a.id,
      k + (download ? ".export" : ".view"),
    ]);
  const list = async (sql: string, args: unknown[] = []) =>
    (
      await query(
        "select * from (" +
          sql +
          ") as report limit " +
          (download ? 501 : 21) +
          " offset " +
          (download ? 0 : page * 20),
        args,
      )
    ).rows;
  switch (k) {
    case "enquiries":
      return list(
        `select e.*, (follow_up<=current_date) as due,
 (select string_agg(concat(at,' ',actor,' ',note),chr(10) order by at desc) from erp_notes where enquiry=e.id) notes,
 (select string_agg(concat(at,' ',actor,' ',event),chr(10) order by at desc) from erp_log where target=e.id) history
 from admission_enquiries e where e::text ilike $1 order by follow_up nulls last,created_at desc`,
        ["%" + q + "%"],
      );
    case "admins":
      return list(
        "select id,name,email,role,erp_role,grants,is_active,suspended from admins order by email",
      );
    case "roles":
      return Object.entries(defaults).map(([role, permissions]) => ({
        role,
        permissions,
      }));
    case "staff":
      return list(
        "select * from erp_staff s where s::text ilike $1 order by name,id",
        ["%" + q + "%"],
      );
    case "inbox":
      return list(
        "select * from erp_messages where recipient is null or recipient in(select id from erp_staff where account=$1 and active) order by id desc",
        [a.id],
      );
    case "settings":
      return list(
        "select id,at,author,published,data from erp_settings order by id desc",
      );
    case "audit":
      return list(
        "select * from erp_log l where l::text ilike $1 order by id desc",
        ["%" + q + "%"],
      );
    case "accounts":
      return list(
        `select company,guid,voucher_date,kind,ledger,greatest(amount,0) debit,greatest(-amount,0) credit,received from erp_vouchers join erp_lines using(company,guid) where concat_ws(' ',company,ledger,kind,voucher_date) ilike $1 order by voucher_date desc,company,guid,line_no`,
        ["%" + q + "%"],
      );
    case "security":
      return list(
        "select i.*,l.event,l.source from erp_incidents i join erp_log l on l.id=i.event_id order by i.id desc",
      );
    case "emergency":
      return list(
        "select id,actor,issued,expires,mfa from erp_sessions where expires>now() and revoked is null order by issued desc",
      );
    case "monitor": {
      const t = performance.now();
      const r = await list(
        "select now() as database_time,pg_size_pretty(pg_database_size(current_database())) database_size,(select max(received) from erp_vouchers) last_import",
      );
      return [{ ...r[0], round_trip_ms: Math.round(performance.now() - t) }];
    }
    case "backup":
      return list(
        "select at,event,target from erp_log where event like 'backup.%' order by id desc",
      );
    case "finance":
      return list(
        "select date_trunc('day',at) day,count(*) requests,sum(tokens) tokens,sum(reserved_micro_usd) reserved_micro_usd,outcome from erp_usage group by 1,outcome order by 1 desc",
      );
    default:
      throw Error("Unknown module");
  }
}
