"use client";

import Link from "next/link";
import { Crest } from "@/components/crest";
import { useWebsiteSettings } from "@/components/website-settings-provider";
import { NAV_LINKS, UTILITY_LINKS } from "@/lib/site";
import {
  buildMapsLinks,
  toPhoneHref,
} from "@/lib/website-settings-schema";

export function SiteFooter() {
  const settings = useWebsiteSettings();
  const phoneHref = toPhoneHref(settings.phone);
  const { mapsLink } = buildMapsLinks(
    settings.mapQuery,
    settings.schoolLat,
    settings.schoolLng,
  );
  const openingHours = [
    { days: "Monday – Friday", hours: settings.mondayFridayHours },
    { days: "Saturday", hours: settings.saturdayHours },
    { days: "Sunday", hours: settings.sundayHours },
  ];

  return (
    <footer className="border-t-4 border-gold-400 bg-navy-900 text-navy-100">
      <div className="mx-auto grid w-full max-w-7xl gap-7 px-3.5 py-8 sm:grid-cols-2 sm:gap-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:px-8 xl:max-w-[1440px] xl:gap-12 xl:px-10 2xl:max-w-[1600px] 2xl:px-12">
        <div className="sm:col-span-2 lg:col-span-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <Crest className="h-11 w-11 sm:h-14 sm:w-14" />
            <div className="min-w-0">
              <p
                data-setting-key="schoolName"
                className="text-sm font-extrabold uppercase tracking-wide text-white sm:text-base"
              >
                {settings.schoolName}
              </p>
              <p
                data-setting-key="tagline"
                className="mt-0.5 text-[11px] font-medium text-gold-300 sm:text-xs"
              >
                {settings.tagline}
              </p>
            </div>
          </div>

          <p className="mt-3.5 max-w-md text-xs leading-relaxed text-navy-200 sm:mt-5 sm:text-sm">
            A welcoming educational environment where students are encouraged to
            learn, participate, build confidence, and grow with values under the{" "}
            {settings.board} curriculum.
          </p>

          <div className="mt-4 flex flex-wrap gap-2 sm:mt-6 sm:gap-2.5">
            {settings.youtube && (
              <a
                href={settings.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-navy-800 px-3 py-1.5 text-[11px] font-semibold text-gold-300 ring-1 ring-white/10 transition hover:bg-navy-700 sm:px-4 sm:py-2 sm:text-xs"
              >
                ▶ YouTube Channel
              </a>
            )}
            {settings.magazine && (
              <a
                href={settings.magazine}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-navy-800 px-3 py-1.5 text-[11px] font-semibold text-gold-300 ring-1 ring-white/10 transition hover:bg-navy-700 sm:px-4 sm:py-2 sm:text-xs"
              >
                ▣ School Magazine
              </a>
            )}
            <a
              href={mapsLink}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-gold-400 px-3 py-1.5 text-[11px] font-bold text-navy-900 transition hover:bg-gold-300 sm:px-4 sm:py-2 sm:text-xs"
            >
              📍 Google Maps
            </a>
            <Link
              href="/download"
              className="rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 transition hover:bg-gold-400 hover:text-navy-900 sm:px-4 sm:py-2 sm:text-xs"
            >
              📱 Download App
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 sm:contents">
          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-gold-300 sm:text-xs">
              Explore
            </h3>
            <ul className="mt-3 space-y-1.5 text-xs sm:mt-4 sm:space-y-2.5 sm:text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-navy-200 transition hover:text-gold-300"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-gold-300 sm:text-xs">
              Compliance &amp; Links
            </h3>
            <ul className="mt-3 space-y-1.5 text-xs sm:mt-4 sm:space-y-2.5 sm:text-sm">
              {UTILITY_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-navy-200 transition hover:text-gold-300"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/student/login"
                  className="text-gold-300 transition hover:text-gold-200"
                >
                  Student Portal
                </Link>
              </li>
              <li>
                <Link
                  href="/admin/login"
                  className="text-navy-200 transition hover:text-gold-300"
                >
                  Admin Portal
                </Link>
              </li>
            </ul>

            <h3 className="mt-5 text-[11px] font-extrabold uppercase tracking-widest text-gold-300 sm:mt-7 sm:text-xs">
              Office Contact
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-navy-200 sm:mt-3 sm:space-y-2 sm:text-sm">
              <li data-setting-key="address">{settings.address}</li>
              <li>
                <a
                  href={`tel:${phoneHref}`}
                  data-setting-key="phone"
                  className="hover:text-gold-300"
                >
                  {settings.phone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${settings.email}`}
                  data-setting-key="email"
                  className="break-all hover:text-gold-300"
                >
                  {settings.email}
                </a>
              </li>
              <li>CBSE Affiliation No.: {settings.affiliation}</li>
            </ul>
          </div>
        </div>

        <div className="lg:col-span-3">
          <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-gold-300 sm:text-xs">
            School Office Hours
          </h3>
          <ul className="mt-3 space-y-2 text-xs sm:mt-4 sm:space-y-3 sm:text-sm">
            {openingHours.map((item) => (
              <li
                key={item.days}
                className="flex items-center justify-between gap-3 rounded-xl bg-navy-800/80 px-3.5 py-2.5 ring-1 ring-white/10 sm:px-4 sm:py-3"
              >
                <span className="text-[11px] font-medium text-navy-200 sm:text-xs">
                  {item.days}
                </span>
                <span
                  className={
                    item.hours === "Closed"
                      ? "font-bold text-red-300"
                      : "font-bold text-gold-300"
                  }
                >
                  {item.hours}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 bg-navy-900">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-navy-300 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 xl:max-w-[1440px] xl:px-10 2xl:max-w-[1600px] 2xl:px-12">
          <p>
            &copy; {new Date().getFullYear()} {settings.schoolName}. All Rights
            Reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-navy-300">{settings.address}</p>
            <Link
              href="/student/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gold-400/40 bg-gold-400/15 px-3 py-1.5 font-semibold text-gold-200 transition hover:bg-gold-400 hover:text-navy-900"
            >
              Student Portal
            </Link>
            <Link
              href="/admin/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-navy-800/80 px-3 py-1.5 font-semibold text-gold-300 transition hover:border-gold-400/50 hover:bg-gold-400 hover:text-navy-900"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
