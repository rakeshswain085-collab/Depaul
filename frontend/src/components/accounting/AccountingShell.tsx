"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AccountingNavItem, AccountingRole } from "@/lib/accounting/types";

export function AccountingShell({
  portalTitle,
  portalBadge,
  userName,
  userRole,
  navItems,
  signOutAction,
  children,
}: {
  portalTitle: string;
  portalBadge: string;
  userName: string;
  userRole: AccountingRole;
  navItems: AccountingNavItem[];
  signOutAction?: () => Promise<void>;
  children: ReactNode;
}) {
  const showAdminSwitchers = userRole === "Admin" || userRole === "Super Admin";
  const pathname = usePathname() || "";
  const [dark, setDark] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [unread, setUnread] = useState(0);
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let lastEventId = 0;

    const refreshUnread = () => {
      fetch("/api/v1/accounting/notifications")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && d?.unreadCount !== undefined) setUnread(Number(d.unreadCount));
        })
        .catch(() => {});
    };

    const emitUpdates = (events: { id: string; eventType: string; payload?: unknown }[]) => {
      if (!active || events.length === 0) return;
      setLastEventAt(new Date().toLocaleTimeString("en-IN"));
      for (const ev of events) {
        const num = Number(ev.id);
        if (num > lastEventId) lastEventId = num;
        window.dispatchEvent(new CustomEvent("depaul-accounting-update", { detail: ev }));
      }
      refreshUnread();
    };

    // Lightweight initial cursor fetch (no persistent SSE holding DB pool slots!)
    fetch("/api/v1/accounting/realtime/poll?afterId=0")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || d?.lastId === undefined) return;
        lastEventId = Number(d.lastId);
        setLiveConnected(true);
      })
      .catch(() => {
        if (active) setLiveConnected(false);
      });

    // Low-data, visibility-aware 60s poll (pauses automatically when tab is hidden)
    const poll = () => {
      if (!active || document.visibilityState !== "visible") return;
      fetch(`/api/v1/accounting/realtime/poll?afterId=${lastEventId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d?.events) return;
          setLiveConnected(true);
          if (d.lastId > lastEventId && d.events.length === 0) lastEventId = Number(d.lastId);
          emitUpdates(d.events);
        })
        .catch(() => {
          if (active) setLiveConnected(false);
        });
    };

    const pollTimer = setInterval(poll, 60000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const sections = navItems.reduce<Record<string, AccountingNavItem[]>>((acc, item) => {
    if (search.trim() && !item.title.toLowerCase().includes(search.toLowerCase())) return acc;
    (acc[item.section] ??= []).push(item);
    return acc;
  }, {});

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-800 pb-4">
        <Link href="/admin/dashboard" className="flex items-center gap-2.5 text-amber-400">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-sm font-black text-amber-300 ring-1 ring-amber-400/30">
            DP
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">De-Paul School</p>
            <p className="truncate text-[11px] font-medium text-amber-300">{portalBadge}</p>
          </div>
        </Link>

        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 text-xs">
          <p className="truncate font-semibold text-white">{userName}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{userRole}</p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter menu..."
          className="mt-3 w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
        />
      </div>

      <nav className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
        {Object.entries(sections).map(([sectionName, items]) => (
          <div key={sectionName}>
            <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {sectionName}
            </p>
            <div className="mt-1 space-y-0.5">
              {items.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-amber-400 font-semibold text-slate-950"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    <span className="truncate">{item.title}</span>
                    {item.slug === "notifications" && unread > 0 && (
                      <span
                        className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          active ? "bg-slate-950 text-amber-300" : "bg-rose-500 text-white"
                        }`}
                      >
                        {unread}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3 text-xs">
        {showAdminSwitchers && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <Link
                href="/admin/dashboard/accountant"
                className="rounded-lg border border-slate-800 px-2 py-1.5 text-center text-[11px] font-medium text-slate-300 hover:bg-slate-800"
              >
                Accountant
              </Link>
              <Link
                href="/admin/dashboard/principal"
                className="rounded-lg border border-slate-800 px-2 py-1.5 text-center text-[11px] font-medium text-slate-300 hover:bg-slate-800"
              >
                Principal
              </Link>
            </div>
            <Link
              href="/admin/dashboard/accounting"
              className="block rounded-lg border border-slate-800 px-2.5 py-1.5 text-center text-[11px] font-medium text-amber-300 hover:bg-slate-800"
            >
              Admin Financial Control
            </Link>
            <Link
              href="/admin/dashboard"
              className="block rounded-lg border border-slate-800 px-2.5 py-1.5 text-center text-[11px] text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              ← Back to Admin Home
            </Link>
          </>
        )}
        {signOutAction && (
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full rounded-lg border border-slate-800 px-2.5 py-1.5 text-center text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Sign out
            </button>
          </form>
        )}
      </div>
    </div>
  );

  return (
    <div className={dark ? "dark" : ""}>
      <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 bg-slate-950 p-4 text-white lg:block lg:sticky lg:top-0 lg:h-screen">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
            <aside className="relative z-10 h-full w-72 bg-slate-950 p-4 text-white shadow-2xl">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold lg:hidden dark:border-slate-700"
              >
                Menu
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold text-slate-900 md:text-base dark:text-white">
                  {portalTitle}
                </h1>
                <p className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                  Read-only Tally source of truth • INR (₹) • Asia/Kolkata
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                  liveConnected
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                }`}
                title={lastEventAt ? `Last event: ${lastEventAt}` : "Real-time stream"}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${liveConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
                {liveConnected ? "Live" : "Reconnecting"}
              </span>

              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {dark ? "Light" : "Dark"}
              </button>
            </div>
          </header>

          <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
