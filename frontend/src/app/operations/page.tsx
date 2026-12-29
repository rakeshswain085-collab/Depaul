import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminDashboardShell } from "@/components/admin-dashboard-shell";
import { destroyAdminSession, getCurrentAdmin } from "@/lib/auth";
import { modules, can, defaults } from "@/lib/operations";
import { query } from "@/lib/database";
import { records } from "./data";
import { save } from "./actions";
const choices: Record<string, string[]> = {
  admissions: ["Open", "Closed"],
  role: Object.keys(defaults),
  state: ["Active", "Suspended", "Inactive"],
  category: ["Teaching", "Non-teaching"],
  grade: [
    "",
    "Nursery",
    "LKG",
    "UKG",
    ...Array.from({ length: 12 }, (_, i) => String(i + 1)),
  ],
  status: [
    "new",
    "in_progress",
    "awaiting_response",
    "replied",
    "follow_up",
    "admitted",
    "not_admitted",
    "closed",
  ],
};
const fields: Record<string, string> = {
  staff:
    "name email phone department designation category joined reporting_manager account photo active",
  admins: "name email role state password",
  settings:
    "school logo phone email address social map headline banner admissions seo maintenance",
  enquiries: "student parent grade assigned follow_up status note",
};
function show(x: unknown): string {
  return x instanceof Date
    ? x.toISOString()
    : typeof x === "object"
      ? JSON.stringify(x)
      : String(x ?? "");
}
export default async function Operations({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const a = await getCurrentAdmin(true);
  if (!a) redirect("/admin/login");
  const { m = "inbox", q = "", p = "0" } = await searchParams;
  const page = Math.min(100000, Math.max(0, parseInt(p) || 0));
  const k = m as keyof typeof modules;
  if (!can(a, k)) redirect("/operations");
  const locked = a.flags.includes("sensitive") && k !== "emergency";
  const rows: Record<string, unknown>[] = locked
    ? []
    : await records(k, q.slice(0, 100), page);
  const writable =
    k === "emergency" ||
    !a.flags.some((x) => ["writes", "readonly", "sensitive"].includes(x));
  const metrics =
    !locked && k === "security"
      ? (
          await query(
            "select count(*) filter(where event='login_failed') failures,count(*) filter(where event='login_limited') limited,(select count(*) from erp_sessions where revoked is null and expires>now()) sessions from erp_log where at>=now()-interval '24 hours'",
          )
        ).rows[0]
      : null;
  const spending =
    !locked && k === "finance"
      ? (
          await query(
            "select coalesce(sum(reserved_micro_usd),0) monthly,coalesce(sum(reserved_micro_usd) filter(where at>=date_trunc('day',now())),0) daily,exists(select from erp_usage where outcome='failed' and at>now()-interval '1 hour') breaker from erp_usage where at>=date_trunc('month',now())",
          )
        ).rows[0]
      : null;
  const staff =
    (k === "enquiries" || k === "staff") && !locked
      ? (
          await query(
            "select id,name from erp_staff where active order by name",
          )
        ).rows
      : [];
  function form(
    action: string,
    label: string,
    r: Record<string, unknown> = {},
    names = "",
  ) {
    if (!writable || !a || !can(a, k, action)) return null;
    return (
      <form action={save} className="my-3 flex flex-wrap items-end gap-3">
        <input type="hidden" name="module" value={k} />
        <input type="hidden" name="action" value={action} />
        {!names.split(" ").includes("id") && (
          <input type="hidden" name="id" value={show(r.id)} />
        )}
        {names &&
          names.split(" ").map((n) => {
            if (n === "account" && a.role !== "superadmin") return null;
            const value =
              n === "role"
                ? r.erp_role
                : n === "state"
                  ? r.suspended
                    ? "Suspended"
                    : r.is_active === false
                      ? "Inactive"
                      : "Active"
                  : r[n];
            const date = ["joined", "due", "follow_up"].includes(n);
            const options =
              n === "state" && k === "security"
                ? ["Verified", "Dismissed", "Resolved"]
                : choices[n];
            return (
              <label
                key={n}
                className="flex flex-col gap-1 text-xs font-semibold capitalize"
              >
                {n.replace("_", " ")}
                {["assigned", "reporting_manager"].includes(n) ? (
                  <select name={n} defaultValue={String(value ?? "")}>
                    <option value="">Unassigned</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : options ? (
                  <select name={n} defaultValue={String(value ?? "")}>
                    {options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : ["active", "maintenance"].includes(n) ? (
                  <input
                    type="checkbox"
                    name={n}
                    defaultChecked={Boolean(value ?? n === "active")}
                  />
                ) : (
                  <input
                    name={n}
                    readOnly={n === "id" && action === "edit"}
                    type={
                      date
                        ? "date"
                        : ["password", "email"].includes(n)
                          ? n
                          : "text"
                    }
                    defaultValue={
                      date && value
                        ? new Date(String(value)).toLocaleDateString("sv-SE")
                        : String(value ?? "")
                    }
                    autoComplete={n === "password" ? "new-password" : "off"}
                  />
                )}
              </label>
            );
          })}
        {k === "staff" && action === "create" && a.role === "superadmin" && (
          <fieldset className="flex flex-wrap gap-3 rounded border p-3">
            <legend>Staff login</legend>
            <label className="flex items-center gap-2">
              <input name="create_login" type="checkbox" />
              Create a login account with this profile
            </label>
            <label className="grid gap-1">
              Assigned role
              <select name="role">
                {Object.keys(defaults).map((role) => <option key={role}>{role}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              Temporary password
              <input name="password" type="password" minLength={14} maxLength={72} autoComplete="new-password" />
            </label>
          </fieldset>
        )}
        {k === "admins" && (
          <fieldset className="flex flex-wrap gap-2">
            {"enquiries.view enquiries.edit enquiries.export staff.view staff.edit staff.create staff.assign staff.export settings.view settings.create settings.publish accounts.view accounts.export security.view security.edit audit.view monitor.view finance.view backup.view"
              .split(" ")
              .map((g) => (
                <label key={g}>
                  <input
                    name="grant"
                    value={g}
                    type="checkbox"
                    defaultChecked={((r.grants as string[]) || []).includes(g)}
                  />{" "}
                  {g}
                </label>
              ))}
          </fieldset>
        )}
        {k === "emergency" &&
          action === "edit" &&
          [
            "login",
            "sensitive",
            "writes",
            "uploads",
            "registration",
            "ai",
            "paid",
            "tally",
            "readonly",
          ].map((x) => (
            <label key={x}>
              <input
                type="checkbox"
                name="flag"
                value={x}
                defaultChecked={a.flags.includes(x)}
              />{" "}
              Suspend {x}
            </label>
          ))}
        <button>{label}</button>
      </form>
    );
  }
  async function signOutAction() {
    "use server";
    await destroyAdminSession();
    redirect("/admin/login");
  }
  const extraLinks = !a.legacy
    ? Object.entries(modules)
        .filter(([x]) => can(a, x))
        .map(([x, title]) => ({
          title:
            x === "settings"
              ? "Publishing History"
              : x === "enquiries"
                ? "Enquiry Follow-ups"
                : title,
          href: "/operations?m=" + x,
        }))
    : [];
  const qs = "?m=" + k + "&q=" + encodeURIComponent(q);
  return (
    <AdminDashboardShell
      admin={{
        id: a.id,
        name: a.name,
        email: a.email,
        loginId: a.loginId,
        designation: a.designation,
        role: a.role,
        permissions: a.permissions,
      }}
      extraLinks={extraLinks}
      signOutAction={signOutAction}
    >
      <section className="mx-auto max-w-6xl min-w-0 space-y-4 [&_input]:rounded [&_input]:border [&_input]:p-2 [&_select]:rounded [&_select]:border [&_select]:p-2 [&_button]:rounded-lg [&_button]:bg-teal-700 [&_button]:px-4 [&_button]:py-2 [&_button]:text-white">
        <h2 className="text-2xl font-bold">{modules[k]}</h2>
        {a.flags.length > 0 && (
          <p>Restrictions in effect — {a.flags.join(", ")}</p>
        )}
        {metrics && (
          <div className="rounded-xl bg-slate-100 p-4">
            Last 24 hours ? {metrics.failures} failed logins ? {metrics.limited}{" "}
            limited attempts ? {metrics.sessions} active sessions now
          </div>
        )}
        {spending && (
          <div>
            Reserved in micro USD ? Today {spending.daily} /{" "}
            {process.env.AI_DAY_MICRO_USD || "unknown"} ? Month{" "}
            {spending.monthly} / {process.env.AI_MONTH_MICRO_USD || "unknown"} ?
            Failure breaker {spending.breaker ? "open" : "closed"}
          </div>
        )}
        {k === "accounts" && (
          <p>Read-only • Connector disabled. Positive amounts are debits.</p>
        )}
        {k === "backup" && (
          <p>Backup audit history • External storage and failover unverified</p>
        )}
        {k === "finance" && <p>AI reservation history • SMS disabled</p>}
        {k === "roles" && (
          <p>
            Super Admin has all permissions. Emergency controls require MFA. All
            roles include Inbox. Individual grants are additive.
          </p>
        )}
        {k === "admins" && (
          <p>
            New accounts require a 14+ character password. Leave blank to retain
            an existing password. Legacy accounts are managed offline.
          </p>
        )}
        {["staff", "audit", "accounts", "enquiries"].includes(k) && (
          <form>
            <input type="hidden" name="m" value={k} />
            <input name="q" defaultValue={q} placeholder="Search records" />
            <button>Search</button>{" "}
            {can(a, k, "export") &&
              ["xlsx", "pdf"].map((x) => (
                <a
                  key={x}
                  className="mx-2 underline"
                  href={"/operations/export" + qs + "&format=" + x}
                >
                  {x.toUpperCase()}
                </a>
              ))}
          </form>
        )}
        {["staff", "admins", "settings"].includes(k) &&
          form(
            "create",
            k === "settings" ? "Save draft" : "Create",
            {},
            fields[k],
          )}
        {k === "staff" &&
          form(
            "assign",
            "Assign task or announce to all (blank ID)",
            {},
            "id body due",
          )}
        {k === "emergency" && form("edit", "Apply restrictions")}
        {k === "emergency" &&
          process.env.TRUSTED_CLIENT_IP_HEADER &&
          form(
            "block",
            "Restrict login and enquiry IP for 15 minutes",
            {},
            "source",
          )}
        {k === "security" && (
          <p>Source addresses may be shared and do not establish identity.</p>
        )}
        {!rows.length && (
          <p>
            {locked ? "Sensitive operations suspended" : "No records available"}
          </p>
        )}
        {rows.slice(0, 20).map((r, i) => (
          <article
            key={show(r.id) || i}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Object.entries(r).map(([n, x]) => (
                <div key={n}>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">
                    {n}
                  </dt>
                  <dd className="whitespace-pre-wrap break-all">
                    {x == null ? "—" : show(x)}
                  </dd>
                </div>
              ))}
            </dl>
            {["staff", "admins", "enquiries"].includes(k) &&
              (k !== "admins" || !!r.erp_role) &&
              form("edit", "Save changes", r, fields[k])}
            {k === "settings" && (
              <>
                <h3 className="mt-3 font-bold">
                  {(r.data as Record<string, string>).headline}
                </h3>
                <p>{(r.data as Record<string, string>).banner}</p>
                {form("publish", "Publish this version", r)}
              </>
            )}
            {k === "security" && form("edit", "Classify", r, "state")}
            {k === "inbox" &&
              !!r.recipient &&
              !r.done &&
              form("edit", "Mark complete", r)}
            {k === "emergency" && form("revoke", "Revoke session", r)}
          </article>
        ))}
        {page > 0 && <Link href={qs + "&p=" + (page - 1)}>← Previous </Link>}
        {rows.length > 20 && <Link href={qs + "&p=" + (page + 1)}>Next →</Link>}
      </section>
    </AdminDashboardShell>
  );
}
