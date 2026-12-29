"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Crest } from "@/components/crest";
import { ScrollProgressBar } from "@/components/motion-3d";
import { useWebsiteSettings } from "@/components/website-settings-provider";
import { safeScrollToTop } from "@/lib/browser-compat";
import { NAV_LINKS, UTILITY_LINKS } from "@/lib/site";
import { toPhoneEntries } from "@/lib/website-settings-schema";

export function SiteHeader() {
  const settings = useWebsiteSettings();
  const phoneEntries = toPhoneEntries(settings.phone);
  const enabledHeaderLogos = (settings.headerLogos ?? []).filter(
    (logo) => logo.enabled && logo.imageUrl,
  );
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!window.location.hash) {
      safeScrollToTop(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-50 w-full shadow-[0_10px_30px_rgba(6,36,38,0.08)]">
      <ScrollProgressBar />
      {/* =========================================
          EXECUTIVE UTILITY & SOCIAL STRIP
      ========================================= */}
      <div className="w-full border-b border-navy-800 bg-navy-900 text-navy-100">
        <div className="mx-auto flex min-h-10 w-full max-w-7xl flex-wrap items-stretch justify-between gap-x-3 gap-y-1 px-3 sm:flex-nowrap sm:px-6 lg:px-8 xl:max-w-[1440px] xl:px-10 2xl:max-w-[1600px] 2xl:px-12">
          {/* Left: Call Us @ + Affiliation */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-[11px] sm:text-xs">
            <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-white">
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-400/15 text-gold-300"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
              </span>
              <span className="font-semibold text-gold-300">Call Us @</span>
              <span data-setting-key="phone" className="flex flex-wrap items-center gap-x-1.5 font-semibold tracking-wide text-white">
                {phoneEntries.map((entry, idx) => (
                  <span key={`${entry.href}-${idx}`} className="inline-flex items-center">
                    {idx > 0 && <span className="mr-1.5 text-navy-400">,</span>}
                    <a
                      href={`tel:${entry.href}`}
                      className="transition-colors hover:text-gold-300"
                    >
                      {entry.display}
                    </a>
                  </span>
                ))}
              </span>
            </span>

            <span className="hidden h-3.5 w-px bg-navy-700 md:inline-block" aria-hidden="true" />

            <span className="hidden items-center gap-1.5 text-[11px] font-medium text-navy-200 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" />
              CBSE Aff. No.:{" "}
              <span data-setting-key="affiliation" className="font-semibold text-gold-200">
                {settings.affiliation}
              </span>
            </span>
          </div>

          {/* Right: Crisp Social Icons + Highlighted Action CTA */}
          <div className="flex shrink-0 items-stretch gap-1 sm:gap-2">
            <div className="flex items-center gap-1 py-1 sm:gap-1.5">
              {settings.email && (
                <a
                  href={`mailto:${settings.email}`}
                  title={`Email: ${settings.email}`}
                  aria-label="Send Email"
                  data-setting-key="email"
                  className="hidden h-7 w-7 items-center justify-center rounded-md text-navy-100 transition hover:bg-white/10 hover:text-gold-300 sm:inline-flex"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                    <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
                  </svg>
                </a>
              )}

              {settings.facebook && (
                <a
                  href={settings.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Facebook"
                  aria-label="Facebook"
                  className="hidden h-7 w-7 items-center justify-center rounded-md text-navy-100 transition hover:bg-white/10 hover:text-sky-300 sm:inline-flex"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                    <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.7V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H8v3h2.9v8h2.6z" />
                  </svg>
                </a>
              )}

              {settings.twitter && (
                <a
                  href={settings.twitter}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="X (Twitter)"
                  aria-label="X (Twitter)"
                  className="hidden h-7 w-7 items-center justify-center rounded-md text-navy-100 transition hover:bg-white/10 hover:text-white sm:inline-flex"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
              )}

              {settings.youtube && (
                <a
                  href={settings.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="YouTube"
                  aria-label="YouTube"
                  className="hidden h-7 w-7 items-center justify-center rounded-md text-navy-100 transition hover:bg-white/10 hover:text-red-400 sm:inline-flex"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                    <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
                  </svg>
                </a>
              )}

              {settings.instagram && (
                <a
                  href={settings.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Instagram"
                  aria-label="Instagram"
                  className="hidden h-7 w-7 items-center justify-center rounded-md text-navy-100 transition hover:bg-white/10 hover:text-pink-300 sm:inline-flex"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="2" width="20" height="20" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                  </svg>
                </a>
              )}

              {settings.whatsapp && (
                <a
                  href={settings.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="WhatsApp"
                  aria-label="WhatsApp"
                  className="hidden h-7 w-7 items-center justify-center rounded-md text-navy-100 transition hover:bg-white/10 hover:text-emerald-300 sm:inline-flex"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
                    <path d="M12.04 2a9.9 9.9 0 0 0-8.57 14.86L2 22l5.28-1.38A9.92 9.92 0 1 0 12.04 2zm5.79 14.08c-.24.68-1.39 1.3-1.93 1.38-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.38.79-.38h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.08.15.13.32.02.52-.1.2-.15.32-.3.5-.15.17-.32.39-.45.52-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.37 2.46 1.52.3.15.48.13.66-.07.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.12.08.73-.16 1.41z" />
                  </svg>
                </a>
              )}

              {settings.magazine && (
                <a
                  href={settings.magazine}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="School Magazine"
                  className="hidden items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-gold-200 transition hover:bg-white/10 hover:text-gold-300 md:inline-flex"
                >
                  Magazine
                </a>
              )}

              <Link
                href="/student/login"
                className="inline-flex items-center gap-1 rounded-full border border-gold-400/50 bg-white/10 px-3 py-1 text-[11px] font-bold text-gold-200 transition hover:bg-gold-400 hover:text-navy-900"
              >
                Student Portal
              </Link>

              <Link
                href="/download"
                className="inline-flex items-center gap-1 rounded-full bg-gold-400 px-3 py-1 text-[11px] font-bold text-navy-900 shadow-xs transition hover:bg-gold-300"
              >
                <span aria-hidden="true">⬇</span>
                App
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================
          MAIN BRAND HEADER BAR
      ========================================= */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6 sm:py-3 lg:px-8 xl:max-w-[1440px] xl:px-10 2xl:max-w-[1600px] 2xl:px-12">
          <Link
            href="/"
            aria-label={`${settings.schoolName} home`}
            className="group flex min-w-0 items-center gap-3 sm:gap-4"
          >
            <Crest className="h-12 w-12 shrink-0 object-contain transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3 sm:h-14 sm:w-14" />

            <span className="min-w-0 leading-tight">
              <span
                data-setting-key="schoolName"
                className="block truncate text-sm font-extrabold uppercase tracking-tight text-navy-900 sm:text-xl lg:text-[1.35rem]"
              >
                {settings.schoolName}
              </span>

              <span
                data-setting-key="tagline"
                className="mt-0.5 block truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-600 sm:text-xs"
              >
                {settings.tagline}
              </span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-3 lg:gap-5">
            {enabledHeaderLogos.length > 0 && (
              <div
                aria-label="Partner and initiative logos"
                className="hidden items-center gap-3.5 md:flex lg:gap-5 xl:gap-6"
              >
                {enabledHeaderLogos.map((logo) => {
                  const img = (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logo.imageUrl}
                      alt={logo.title}
                      title={logo.title}
                      className="h-11 w-auto max-w-[120px] object-contain transition-transform duration-200 hover:scale-105 lg:h-12 lg:max-w-[135px] xl:h-14 xl:max-w-[150px]"
                    />
                  );

                  if (!logo.linkUrl) {
                    return (
                      <div key={logo.id} className="flex shrink-0 items-center">
                        {img}
                      </div>
                    );
                  }

                  if (logo.linkUrl.startsWith("/")) {
                    return (
                      <Link
                        key={logo.id}
                        href={logo.linkUrl}
                        aria-label={logo.title}
                        className="flex shrink-0 items-center"
                      >
                        {img}
                      </Link>
                    );
                  }

                  return (
                    <a
                      key={logo.id}
                      href={logo.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={logo.title}
                      className="flex shrink-0 items-center"
                    >
                      {img}
                    </a>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={open}
              aria-controls="mobile-navigation"
              className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border border-navy-200 text-navy-800 transition-colors hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 lg:hidden"
            >
              <span
                className={`block h-0.5 w-5 bg-current transition-transform duration-200 ${
                  open ? "translate-y-1 rotate-45" : ""
                }`}
              />
              <span
                className={`mt-1 h-0.5 w-5 bg-current transition-opacity duration-200 ${
                  open ? "opacity-0" : "opacity-100"
                }`}
              />
              <span
                className={`mt-1 h-0.5 w-5 bg-current transition-transform duration-200 ${
                  open ? "-translate-y-2 -rotate-45" : ""
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* =========================================
          PRIMARY NAVIGATION RIBBON
      ========================================= */}
      <nav
        aria-label="Main navigation"
        className="border-b-2 border-gold-400/75 bg-navy-800 text-white"
      >
        <ul className="mx-auto hidden w-full max-w-7xl flex-wrap items-center gap-0.5 px-4 py-1.5 sm:px-6 lg:flex lg:px-8 xl:max-w-[1440px] xl:gap-1 xl:px-10 min-[1400px]:flex-nowrap 2xl:max-w-[1600px] 2xl:px-12">
          {NAV_LINKS.map((link) => {
            const basePath = link.href.split("#")[0];
            const active =
              link.href === "/"
                ? pathname === "/"
                : basePath !== "/" &&
                  (pathname === basePath ||
                    pathname.startsWith(`${basePath}/`));

            return (
              <li key={link.href} className="shrink-0">
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`block whitespace-nowrap rounded-lg px-2 py-2 text-[12.5px] font-semibold transition-all xl:px-2.5 xl:text-[13px] 2xl:px-3.5 2xl:text-sm ${
                    active
                      ? "bg-gold-400 text-navy-900 shadow-xs"
                      : "text-navy-50 hover:bg-white/10 hover:text-gold-300"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}

          <li className="ml-auto flex shrink-0 items-center gap-1">
            {UTILITY_LINKS.map((link) => {
              const active =
                pathname === link.href || pathname.startsWith(`${link.href}/`);
              const isDownload = link.href === "/download";
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    isDownload
                      ? `ml-1 block whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-all 2xl:px-3.5 ${
                          active
                            ? "bg-gold-400 text-navy-900"
                            : "bg-gold-400/15 text-gold-300 ring-1 ring-gold-400/40 hover:bg-gold-400 hover:text-navy-900"
                        }`
                      : `block whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition-colors 2xl:px-2.5 2xl:text-[13px] ${
                          active
                            ? "text-gold-300"
                            : "text-navy-100 hover:bg-white/10 hover:text-gold-300"
                        }`
                  }
                >
                  {link.label}
                </Link>
              );
            })}
          </li>
        </ul>

        {/* =========================================
            MOBILE NAVIGATION DRAWER
        ========================================= */}
        <div
          id="mobile-navigation"
          className={`grid overflow-hidden transition-[grid-template-rows] duration-200 ease-in-out lg:hidden ${
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
          aria-hidden={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <ul className="flex flex-col px-4 pb-4 pt-1">
              {NAV_LINKS.map((link) => {
                const basePath = link.href.split("#")[0];
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : basePath !== "/" &&
                      (pathname === basePath ||
                        pathname.startsWith(`${basePath}/`));

                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      tabIndex={open ? 0 : -1}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={`block border-b border-navy-700/60 py-3 text-sm font-semibold transition-colors ${
                        active
                          ? "text-gold-300"
                          : "text-navy-50 hover:text-gold-300"
                      }`}
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}

              <li className="flex flex-wrap gap-2 pt-3">
                <Link
                  href="/student/login"
                  tabIndex={open ? 0 : -1}
                  onClick={() => setOpen(false)}
                  className="rounded-full border border-gold-400/50 bg-gold-400/15 px-3 py-2 text-xs font-bold text-gold-200 transition-colors hover:bg-gold-400 hover:text-navy-900"
                >
                  Student Portal
                </Link>
                {UTILITY_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    tabIndex={open ? 0 : -1}
                    onClick={() => setOpen(false)}
                    className="rounded-full bg-navy-700 px-3 py-2 text-xs font-semibold text-gold-300 transition-colors hover:bg-navy-600"
                  >
                    {link.label}
                  </Link>
                ))}
              </li>
            </ul>
          </div>
        </div>
      </nav>
    </header>
  );
}
