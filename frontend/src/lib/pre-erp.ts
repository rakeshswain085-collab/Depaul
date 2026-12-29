import "server-only";
import { query } from "@/lib/database";
import { createHash } from "node:crypto";

export async function preErpLogin() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.LOCAL_PRE_ERP_LOGIN !== "true" ||
    process.env.REQUIRE_MFA === "true" ||
    process.env.ADMIN_TOTP_KEYS ||
    process.env.TRUSTED_CLIENT_IP_HEADER
  )
    return false;
  // Never downgrade on database errors or on a partially upgraded database.
  const result = await query(`select not exists (
 select from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and left(c.relname,4)='erp_'
 ) and not exists (
 select from pg_catalog.pg_attribute where attrelid='public.admins'::regclass
 and attname in ('erp_role','suspended','otp_step','grants') and not attisdropped
 ) as legacy`);
  return result.rows[0]?.legacy === true;
}

const state = globalThis as typeof globalThis & {
  schoolLoginWindows?: Map<string, { expires: number; hits: number }>;
};
export function localLimit(email: string) {
  const counters = (state.schoolLoginWindows ??= new Map());
  const now = Date.now();
  for (const [k, entry] of counters)
    if (entry.expires <= now) counters.delete(k);
  const key = email
    ? createHash("sha256").update(email).digest("hex")
    : "global";
  const entry = counters.get(key) ?? {
    expires: now + (email ? 300000 : 60000),
    hits: 0,
  };
  counters.set(key, entry);
  return ++entry.hits <= (email ? 8 : 120);
}
