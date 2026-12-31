"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  visibleAdminModules,
  getPermissionForDashboardPath,
  hasAdminPermission,
  type AdminPermissionKey,
  type AdminRole,
} from "@/lib/admin-permissions";

export type ShellAdminInfo = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  designation: string;
  role: AdminRole;
  permissions: AdminPermissionKey[];
};

export function AdminDashboardShell({
  admin,
  extraLinks,
  signOutAction,
  children,
}: {
  admin: ShellAdminInfo;
  extraLinks: { title: string; href: string }[];
  signOutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/admin/dashboard";
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (pendingHref !== null) {
      setPendingHref(null);
    }
  }

  const isNavigating = pendingHref !== null && pendingHref !== pathname;
  const activePathname = isNavigating ? pendingHref : pathname;

  const visibleModules = visibleAdminModules(admin);

  const requiredPermission = getPermissionForDashboardPath(activePathname);
  const isRouteAllowed =
    requiredPermission === null ||
    hasAdminPermission(admin, requiredPermission);

  function handleNavClick(href: string) {
    if (href !== pathname) {
      setPendingHref(href);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 md:flex">
      <aside className="w-full shrink-0 bg-slate-950 p-5 text-white md:min-h-screen md:w-72">
        <Link
          href="/admin/dashboard"
          prefetch={false}
          onClick={() => handleNavClick("/admin/dashboard")}
          className="block text-xl font-bold text-amber-400"
        >
          De-Paul Senior Secondary School
        </Link>

        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <p className="truncate text-sm font-semibold text-white">
            {admin.name}
          </p>
          {admin.designation && (
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {admin.designation}
            </p>
          )}
          <p className="mt-1 break-all text-xs text-slate-400">
            {admin.loginId ? `ID: ${admin.loginId}` : admin.email}
          </p>
          <span
            className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              admin.role === "superadmin"
                ? "bg-amber-400/20 text-amber-300"
                : "bg-sky-400/20 text-sky-300"
            }`}
          >
            {admin.role === "superadmin" ? "Super Admin" : "Administrator"}
          </span>
        </div>

        <nav className="mt-6 grid grid-cols-2 gap-1.5 md:grid-cols-1">
          <Link
            href="/admin/dashboard"
            prefetch={false}
            onClick={() => handleNavClick("/admin/dashboard")}
            className={`rounded-lg px-3 py-2 text-sm transition ${
              activePathname === "/admin/dashboard"
                ? "bg-amber-400 font-semibold text-slate-950"
                : "text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            Overview
          </Link>

          {[
            ...visibleModules.filter(
              (m) => m.key !== "accountant" && m.key !== "principal" && m.key !== "accounting",
            ),
            ...extraLinks,
          ].map((section) => {
            const active =
              activePathname === section.href ||
              activePathname.startsWith(`${section.href}/`);
            return (
              <Link
                key={section.href}
                href={section.href}
                prefetch={false}
                onClick={() =>
                  !section.href.includes("?") && handleNavClick(section.href)
                }
                className={`rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-amber-400 font-semibold text-slate-950"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {section.title}
              </Link>
            );
          })}

          {admin.role === "superadmin" && (
            <>
              <Link
                href="/admin/dashboard/admins"
                prefetch={false}
                onClick={() => handleNavClick("/admin/dashboard/admins")}
                className={`rounded-lg px-3 py-2 text-sm transition ${
                  activePathname === "/admin/dashboard/admins" ||
                  activePathname.startsWith("/admin/dashboard/admins/")
                    ? "bg-amber-400 font-semibold text-slate-950"
                    : "text-amber-200 hover:bg-slate-800 hover:text-white"
                }`}
              >
                Manage Admins &amp; Tasks
              </Link>
              <Link
                href="/admin/dashboard/security"
                prefetch={false}
                onClick={() => handleNavClick("/admin/dashboard/security")}
                className={`rounded-lg px-3 py-2 text-sm transition ${
                  activePathname === "/admin/dashboard/security" ||
                  activePathname.startsWith("/admin/dashboard/security/")
                    ? "bg-amber-400 font-semibold text-slate-950"
                    : "text-emerald-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                Security &amp; Breach Check
              </Link>
            </>
          )}

          <div className="col-span-2 my-1.5 border-t border-slate-800 pt-2 md:col-span-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Accounting &amp; Tally ERP
            </p>
          </div>
          <Link
            href="/admin/dashboard/accountant"
            prefetch={false}
            className="rounded-lg px-3 py-2 text-sm text-teal-300 transition hover:bg-slate-800 hover:text-white"
          >
            Accountant Portal
          </Link>
          <Link
            href="/admin/dashboard/principal"
            prefetch={false}
            className="rounded-lg px-3 py-2 text-sm text-sky-300 transition hover:bg-slate-800 hover:text-white"
          >
            Principal Finance
          </Link>
          <Link
            href="/admin/dashboard/accounting"
            prefetch={false}
            className="rounded-lg px-3 py-2 text-sm text-amber-300 transition hover:bg-slate-800 hover:text-white"
          >
            Financial Control Panel
          </Link>
        </nav>

        <div className="mt-6 space-y-2 border-t border-slate-800 pt-4">
          <Link
            href="/admin/change-password"
            prefetch={false}
            className="block w-full rounded-lg border border-slate-700 px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-slate-800"
          >
            Change Password
          </Link>

          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full rounded-lg border border-slate-700 px-3 py-2 text-left text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-5 md:p-8">
        {isNavigating ? (
          <div className="mx-auto max-w-6xl animate-pulse space-y-6">
            <div className="space-y-3">
              <div className="h-3.5 w-36 rounded bg-slate-200" />
              <div className="h-8 w-64 rounded-lg bg-slate-200" />
              <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="h-5 w-48 rounded bg-slate-200" />
              <div className="grid gap-4 md:grid-cols-2">
                <div className="h-11 rounded-xl bg-slate-100" />
                <div className="h-11 rounded-xl bg-slate-100" />
              </div>
              <div className="h-24 rounded-xl bg-slate-100" />
            </div>
          </div>
        ) : isRouteAllowed ? (
          children
        ) : (
          <section className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
              Access Restricted
            </p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              This job is not assigned to your account
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Your account currently has access only to the modules enabled by
              the Super Admin. Ask the Super Admin to assign this permission
              under <strong>Manage Admins &amp; Tasks</strong> if you need it.
            </p>
            <Link
              href="/admin/dashboard"
              prefetch={false}
              className="mt-6 inline-flex rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Back to Overview
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}
