"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { destroyAdminSession, getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";

export async function changePassword(form: FormData) {
  const account = await getCurrentAdmin(true, true);
  if (!account?.mustChangePassword) redirect("/admin/login");

  const password = form.get("password");
  if (typeof password !== "string" || password.length < 14 || Buffer.byteLength(password) > 72) {
    redirect("/admin/staff-password?error=1");
  }

  const existing = await query<{ password_hash: string }>(
    "select password_hash from admins where id=$1 and must_change_password",
    [account.id],
  );
  const hash = existing.rows[0]?.password_hash;
  if (!hash) redirect("/admin/login");
  if (await bcrypt.compare(password, hash)) redirect("/admin/staff-password?error=1");

  await query(
    `with changed as (
      update admins set password_hash=$3, must_change_password=false
      where id=$1 and password_hash=$4 and must_change_password and is_active and not suspended
      and exists (select from erp_sessions where id=$2 and actor=$1 and revoked is null and expires>now())
      and not exists (select from erp_staff where account=$1 and not active)
      returning id
    ) insert into erp_log(actor,event,target) select id,'password.changed',id from changed`,
    [account.id, account.sid, await bcrypt.hash(password, 12), hash],
  );
  await destroyAdminSession();
  redirect("/admin/login");
}
