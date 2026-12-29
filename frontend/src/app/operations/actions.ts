"use server";
import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { getCurrentAdmin } from "@/lib/auth";
import { db } from "@/lib/database";
import { can, defaults } from "@/lib/operations";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
export async function save(f: FormData) {
  const a = await getCurrentAdmin(true);
  const v = (k: string) =>
    String(f.get(k) ?? "")
      .trim()
      .slice(0, 1500);
  const key = v("module"),
    id = v("id"),
    action = v("action");
  if (!a || !can(a, key) || !can(a, key, action)) throw Error("Denied");
  const c = await db.connect();
  try {
    await c.query("begin");
    const run = async (sql: string, args: unknown[] = []) => {
      const r = await c.query(sql, args);
      if (!r.rowCount) throw Error("No matching record");
      return r.rows[0];
    };
    const current = await run(
      "select flags from erp_control cross join erp_sessions s where s.id=$1 and revoked is null and expires>now() for update",
      [a.sid],
    );
    if (
      key !== "emergency" &&
      current.flags.some((x: string) =>
        ["readonly", "writes", "sensitive"].includes(x),
      )
    )
      throw Error("Locked");
    await run("select 1 where erp_allowed($1,$2) and erp_allowed($1,$3)", [
      a.sid,
      key + ".view",
      key + "." + action,
    ]);
    let target = id;
    switch (key + "." + action) {
      case "admins.create":
      case "admins.edit": {
        const role = v("role"),
          password = String(f.get("password") ?? "");
        if (
          !Object.hasOwn(defaults, role) ||
          !v("name") ||
          !/^\S+@\S+\.\S+$/.test(v("email")) ||
          ((password || !id) &&
            (password.length < 14 || Buffer.byteLength(password) > 72))
        )
          throw Error("Invalid account");
        const values = [
          v("name"),
          v("email").toLowerCase(),
          role,
          password ? await bcrypt.hash(password, 12) : null,
          v("state") !== "Inactive",
          v("state") === "Suspended",
          f.getAll("grant").map(String),
        ];
        if (action === "create") {
          if (current.flags.includes("registration") || id)
            throw Error("Denied");
          target = (
            await run(
              "insert into admins(name,email,erp_role,password_hash,is_active,suspended,grants,must_change_password) values($1,$2,$3,$4,$5,$6,$7,true) returning id",
              values,
            )
          ).id;
        } else
          await run(
            "update admins set name=$1,email=$2,erp_role=$3,password_hash=coalesce($4,password_hash),must_change_password=must_change_password or $4 is not null,is_active=$5,suspended=$6,grants=$7 where id=$8 and role='admin' and erp_role is not null",
            [...values, id],
          );
        break;
      }
      case "staff.create":
      case "staff.edit": {
        if (!v("name") || (action === "edit" && !id)) throw Error("Missing staff details");
        target = action === "create" ? randomUUID() : id;
        const email = v("email").toLowerCase();
        if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
          throw Error("Invalid staff email");
        let linkedAccount = v("account") || null;
        if (action === "create" && v("create_login") === "on") {
          if (a.role !== "superadmin" || current.flags.includes("registration") || linkedAccount)
            throw Error("Denied");
          const role = v("role");
          const password = String(f.get("password") ?? "");
          if (!email || !Object.hasOwn(defaults, role) || password.length < 14 || Buffer.byteLength(password) > 72)
            throw Error("Invalid login details");
          linkedAccount = (await run(
            "insert into admins(name,email,erp_role,password_hash,must_change_password) values($1,$2,$3,$4,true) returning id",
            [v("name"), email, role, await bcrypt.hash(password, 12)],
          )).id;
        }
        const data = [
          target,
          v("name"),
          v("department"),
          v("designation"),
          v("category"),
          v("joined") || null,
          v("active") === "on",
          linkedAccount,
          v("phone"),
          v("photo"),
          email || null,
          v("reporting_manager") || null,
        ];
        if (a.role !== "superadmin") {
          if (action === "edit")
            data[7] = (
              await run("select account from erp_staff where id=$1", [id])
            ).account;
          else data[7] = null;
        }
        if (data[7])
          await run(
            "select id from admins where id=$1 and role='admin' and erp_role is not null",
            [data[7]],
          );
        await run(
          action === "create"
            ? "insert into erp_staff(id,name,department,designation,category,joined,active,account,phone,photo,email,reporting_manager) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)"
            : "update erp_staff set name=$2,department=$3,designation=$4,category=$5,joined=$6,active=$7,account=$8,phone=$9,photo=$10,email=$11,reporting_manager=$12 where id=$1",
          data,
        );
        break;
      }
      case "staff.assign":
        if (!v("body")) throw Error("Empty message");
        await run(
          "insert into erp_messages(recipient,body,due) values($1,$2,$3)",
          [id || null, v("body"), v("due") || null],
        );
        break;
      case "inbox.edit":
        await run(
          "update erp_messages set done=true where id=$1 and recipient in(select id from erp_staff where account=$2 and active)",
          [id, a.id],
        );
        break;
      case "enquiries.edit":
        await run(
          "update admission_enquiries set student=$2,parent=$3,grade=$4,assigned=$5,follow_up=$6,status=$7,updated_at=now() where id=$1",
          [
            id,
            v("student"),
            v("parent"),
            v("grade"),
            v("assigned") || null,
            v("follow_up") || null,
            v("status"),
          ],
        );
        if (v("note"))
          await run(
            "insert into erp_notes(enquiry,actor,note) values($1,$2,$3)",
            [id, a.id, v("note")],
          );
        break;
      case "settings.create": {
        const data = Object.fromEntries(
          [
            "school",
            "logo",
            "phone",
            "email",
            "address",
            "social",
            "map",
            "headline",
            "banner",
            "admissions",
            "seo",
            "maintenance",
          ].map((k) => [k, v(k)]),
        );
        target = (
          await run(
            "insert into erp_settings(data,author) values($1,$2) returning id",
            [data, a.id],
          )
        ).id;
        break;
      }
      case "settings.publish":
        await run(
          "insert into erp_settings(data,author,published) select data,$2,clock_timestamp() from erp_settings where id=$1",
          [id, a.id],
        );
        break;
      case "security.edit":
        if (!["Verified", "Resolved", "Dismissed"].includes(v("state")))
          throw Error("Invalid state");
        await run("update erp_incidents set state=$2 where id=$1", [
          id,
          v("state"),
        ]);
        target += " " + v("state");
        break;
      case "emergency.block":
        if (!isIP(v("source"))) throw Error("Invalid address");
        target = v("source");
        await run(
          "insert into erp_blocks(source,expires) values($1,now()+interval '15 minutes') on conflict(source) do update set expires=excluded.expires",
          [target],
        );
        break;
      case "emergency.revoke":
        await run("update erp_sessions set revoked=now() where id=$1", [id]);
        break;
      case "emergency.edit":
        if (
          f
            .getAll("flag")
            .some(
              (x) =>
                ![
                  "login",
                  "sensitive",
                  "writes",
                  "uploads",
                  "registration",
                  "ai",
                  "paid",
                  "tally",
                  "readonly",
                ].includes(String(x)),
            )
        )
          throw Error("Unknown restriction");
        target = f.getAll("flag").map(String).join(",");
        await run("update erp_control set flags=$1", [f.getAll("flag")]);
        break;
      default:
        throw Error("Invalid operation");
    }
    await run("insert into erp_log(actor,event,target) values($1,$2,$3)", [
      a.id,
      key + "." + action,
      target,
    ]);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
  revalidatePath("/operations");
}
