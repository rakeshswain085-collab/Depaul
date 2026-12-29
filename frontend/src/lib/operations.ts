import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { query } from "./database";
export const modules = {
  enquiries: "Admission Enquiries",
  settings: "Website Settings",
  admins: "Manage Admins",
  staff: "Staff Management",
  roles: "Roles & Permissions",
  accounts: "Tally ERP & Accounts",
  security: "Security Center",
  emergency: "Emergency Defense",
  finance: "Financial Protection",
  audit: "Activity & Audit Logs",
  monitor: "Server & Database Monitoring",
  backup: "Backup & Disaster Recovery",
  inbox: "Staff Notifications",
};
export const defaults: Record<string, string[]> = {
  Principal: [
    "staff.view",
    "staff.edit",
    "enquiries.view",
    "enquiries.edit",
    "accounts.view",
    "audit.view",
  ],
  "Vice Principal": ["staff.view", "enquiries.view"],
  Accountant: ["accounts.view", "accounts.export"],
  Teacher: [],
  "Admission Officer": ["enquiries.view", "enquiries.edit"],
  "Website Manager": ["settings.view", "settings.create", "settings.publish"],
  "Security Administrator": [
    "security.view",
    "security.edit",
    "monitor.view",
    "audit.view",
    "finance.view",
  ],
  Librarian: [],
  "Examination Officer": [],
  "Office Staff": [],
  "HR Manager": [],
  "IT Administrator": [],
  "General Staff": [],
  "Custom Staff Role": [],
};
export type Actor = {
  role: string;
  erp_role: string | null;
  grants: string[];
  mfa: boolean;
  flags: string[];
};
export function can(a: Actor, key: string, action = "view") {
  if (!Object.hasOwn(modules, key)) return false;
  if (key === "emergency") return a.role === "superadmin" && a.mfa;
  if (a.role === "superadmin") return true;
  if (["admins", "roles"].includes(key)) return false;
  if (key === "inbox") return true;
  return [...(defaults[a.erp_role ?? ""] ?? []), ...a.grants].includes(
    key + "." + action,
  );
}
export async function limit(
  scope: string,
  value: string,
  max: number,
  seconds: number,
) {
  const bucket = scope + ":" + createHash("sha256").update(value).digest("hex");
  const r = await query(
    "insert into erp_limits(bucket,hits,expires) values($1,1,now()+$2*interval '1 second') on conflict(bucket) do update set hits=case when erp_limits.expires<=now() then 1 else erp_limits.hits+1 end,expires=case when erp_limits.expires<=now() then excluded.expires else erp_limits.expires end returning hits",
    [bucket, seconds],
  );
  return r.rows[0].hits <= max;
}
export function otp(id: string, code: unknown, now = Date.now()) {
  const seed = JSON.parse(process.env.ADMIN_TOTP_KEYS || "{}")[id];
  if (
    typeof seed !== "string" ||
    !/^[A-Z2-7]{32}$/.test(seed) ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code)
  )
    return -1;
  const bits = Array.from(seed, (x) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(x).toString(2).padStart(5, "0"),
  ).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  const step = Math.floor(now / 30000),
    counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", key).update(counter).digest(),
    offset = hash[19] & 15;
  return timingSafeEqual(
    Buffer.from(
      String((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(
        6,
        "0",
      ),
    ),
    Buffer.from(code),
  )
    ? step
    : -1;
}
