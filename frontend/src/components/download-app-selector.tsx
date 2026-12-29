"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  copyTextCrossBrowser,
  safeScrollIntoView,
} from "@/lib/browser-compat";
import { APP_DOWNLOAD, SCHOOL } from "@/lib/site";

type DownloadOptionId = "android" | "playstore" | "ios" | "appstore";

interface DownloadAppSelectorProps {
  apkAvailable: boolean;
  apkSizeLabel: string;
}

export function DownloadAppSelector({
  apkAvailable,
  apkSizeLabel,
}: DownloadAppSelectorProps) {
  const [selected, setSelected] = useState<DownloadOptionId>("android");
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [origin] = useState(() =>
    typeof window !== "undefined" ? window.location.origin : "",
  );
  const [copiedUrl, setCopiedUrl] = useState(false);
  const detailsPanelRef = useRef<HTMLDivElement>(null);

  const hasPlayStore = Boolean(APP_DOWNLOAD.playStoreUrl);
  const hasAppStore = Boolean(APP_DOWNLOAD.appStoreUrl);
  const hasIosDirect = Boolean(APP_DOWNLOAD.iosDirectUrl);

  async function handleCopyPortalLink() {
    const url = origin || "https://eduschool-website-sable.vercel.app";
    const ok = await copyTextCrossBrowser(url);
    setCopiedUrl(ok);
    if (ok) {
      setTimeout(() => setCopiedUrl(false), 2500);
    }
  }

  function handleSelectOption(id: DownloadOptionId) {
    setSelected(id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setTimeout(() => {
        safeScrollIntoView(detailsPanelRef.current, true);
      }, 60);
    }
  }

  const options: {
    id: DownloadOptionId;
    badge: string;
    title: string;
    subtitle: string;
    status: string;
    statusTone: "ready" | "soon";
    accent: string;
    ctaLabel: string;
    directHref?: string;
    directDownload?: string;
    external?: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: "android",
      badge: "Direct Installer",
      title: "Android (APK)",
      subtitle: apkAvailable
        ? `Tap to download · ${apkSizeLabel}`
        : "Official Android Package (.apk)",
      status: apkAvailable ? "Instant Download" : "Build Pending",
      statusTone: apkAvailable ? "ready" : "soon",
      accent: "from-emerald-600 to-teal-500",
      ctaLabel: apkAvailable ? "Download Now" : "Details",
      directHref: apkAvailable ? APP_DOWNLOAD.androidApkPath : undefined,
      directDownload: apkAvailable ? APP_DOWNLOAD.androidApkFileName : undefined,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-7 w-7 text-emerald-600 sm:h-8 sm:w-8"
          aria-hidden="true"
        >
          <path d="M17.523 15.341a1.003 1.003 0 1 1 0-2.006 1.003 1.003 0 0 1 0 2.006Zm-11.046 0a1.003 1.003 0 1 1 0-2.006 1.003 1.003 0 0 1 0 2.006Zm11.405-6.02 1.997-3.46a.416.416 0 1 0-.72-.416l-2.022 3.503a11.98 11.98 0 0 0-10.274 0L4.841 5.445a.416.416 0 1 0-.72.416l1.997 3.46C2.688 11.186.343 14.658 0 18.76h24c-.344-4.102-2.688-7.574-6.118-9.439Z" />
        </svg>
      ),
    },
    {
      id: "playstore",
      badge: "Official Store",
      title: "Google Play Store",
      subtitle: hasPlayStore
        ? "Open Google Play listing"
        : "Store listing coming soon",
      status: hasPlayStore ? "Available" : "Coming Soon",
      statusTone: hasPlayStore ? "ready" : "soon",
      accent: "from-sky-600 to-indigo-500",
      ctaLabel: hasPlayStore ? "Open Play Store" : "View Options",
      directHref: hasPlayStore ? APP_DOWNLOAD.playStoreUrl : undefined,
      external: hasPlayStore,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="h-7 w-7 sm:h-8 sm:w-8"
          aria-hidden="true"
        >
          <path
            fill="#4285F4"
            d="M3.609 1.814 13.792 12 3.61 22.186a1.61 1.61 0 0 1-.61-1.264V3.078c0-.488.219-.95.609-1.264Z"
          />
          <path
            fill="#34A853"
            d="m17.246 8.546-3.454 3.454 3.454 3.454 3.903-2.226c.736-.42.736-1.488 0-1.908l-3.903-2.774Z"
          />
          <path
            fill="#FBBC05"
            d="M3.609 22.186 13.792 12l3.454 3.454-12.198 6.957c-.494.282-1.08.234-1.439-.225Z"
          />
          <path
            fill="#EA4335"
            d="M17.246 8.546 5.048 1.589c-.359-.459-.945-.507-1.439-.225L13.792 12l3.454-3.454Z"
          />
        </svg>
      ),
    },
    {
      id: "ios",
      badge: "iPhone & iPad",
      title: "iOS / Safari App",
      subtitle: hasIosDirect
        ? "Install via TestFlight / OTA"
        : "10-sec Home Screen setup",
      status: hasIosDirect ? "Available" : "Setup Guide",
      statusTone: hasIosDirect ? "ready" : "soon",
      accent: "from-slate-800 to-navy-700",
      ctaLabel: hasIosDirect ? "Install iOS" : "Setup Guide",
      directHref: hasIosDirect ? APP_DOWNLOAD.iosDirectUrl : undefined,
      external: hasIosDirect,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-7 w-7 text-navy-900 sm:h-8 sm:w-8"
          aria-hidden="true"
        >
          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
        </svg>
      ),
    },
    {
      id: "appstore",
      badge: "Official Store",
      title: "Apple App Store",
      subtitle: hasAppStore
        ? "Download on the App Store"
        : "App Store release upcoming",
      status: hasAppStore ? "Available" : "Coming Soon",
      statusTone: hasAppStore ? "ready" : "soon",
      accent: "from-blue-600 to-cyan-500",
      ctaLabel: hasAppStore ? "Open App Store" : "View Status",
      directHref: hasAppStore ? APP_DOWNLOAD.appStoreUrl : undefined,
      external: hasAppStore,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-7 w-7 text-blue-600 sm:h-8 sm:w-8"
          aria-hidden="true"
        >
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="5"
            className="fill-blue-50"
          />
          <path d="m12 6-5.5 9.5M12 6l5.5 9.5M6.5 14h11M8.2 17.5l-1 1.7M15.8 17.5l1 1.7" />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {downloadStarted && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 shadow-sm sm:text-sm"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              ✓
            </span>
            <span>
              Downloading{" "}
              <strong className="font-extrabold">
                {APP_DOWNLOAD.androidApkFileName}
              </strong>{" "}
              ({apkSizeLabel}). Check your browser notification or Downloads
              folder to install.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDownloadStarted(false)}
            className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
            aria-label="Dismiss download message"
          >
            ✕
          </button>
        </div>
      )}

      {/* Compact Horizontal Cards on Mobile · 4-Column Showcase on Desktop */}
      <div className="grid gap-3 lg:grid-cols-4 lg:gap-4">
        {options.map((option) => {
          const active = selected === option.id;
          const isDirectApk = option.id === "android" && Boolean(option.directHref);

          const cardClassName = `group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-200 lg:flex-col lg:items-stretch lg:gap-0 lg:p-5 ${
            active
              ? "border-navy-800 bg-white shadow-lg ring-2 ring-gold-400"
              : "border-slate-200 bg-white shadow-sm hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-md"
          }`;

          const cardBody = (
            <>
              <div
                className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b lg:inset-y-auto lg:inset-x-0 lg:top-0 lg:h-1.5 lg:w-auto lg:bg-gradient-to-r ${option.accent}`}
              />

              {/* Icon + Status (Desktop splits header; Mobile keeps icon left) */}
              <div className="flex shrink-0 items-center justify-between lg:pt-1">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200/80 transition-transform duration-200 group-hover:scale-105 lg:h-14 lg:w-14 lg:rounded-2xl">
                  {option.icon}
                </div>
                <span
                  className={`hidden rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider lg:inline-flex ${
                    option.statusTone === "ready"
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-gold-50 text-gold-700 ring-1 ring-gold-200"
                  }`}
                >
                  {option.status}
                </span>
              </div>

              {/* Title & Subtitle */}
              <div className="min-w-0 flex-1 lg:mt-4">
                <div className="flex items-center gap-2 lg:hidden">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gold-600">
                    {option.badge}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                      option.statusTone === "ready"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : "bg-gold-50 text-gold-700 ring-1 ring-gold-200"
                    }`}
                  >
                    {option.status}
                  </span>
                </div>
                <p className="hidden text-[11px] font-bold uppercase tracking-widest text-gold-600 lg:block">
                  {option.badge}
                </p>
                <h3 className="mt-0.5 truncate text-base font-extrabold text-navy-900 lg:mt-1 lg:text-lg">
                  {option.title}
                </h3>
                <p className="mt-0.5 truncate text-xs text-slate-600 lg:mt-1.5 lg:whitespace-normal lg:leading-relaxed">
                  {option.subtitle}
                </p>
              </div>

              {/* Action / Arrow Trigger */}
              <div className="flex shrink-0 items-center lg:mt-4 lg:justify-between lg:border-t lg:border-slate-100 lg:pt-3">
                <span
                  className={`hidden text-xs font-bold uppercase tracking-wider lg:inline ${
                    isDirectApk || active ? "text-navy-900" : "text-slate-500"
                  }`}
                >
                  {option.ctaLabel}
                </span>
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all lg:h-8 lg:w-8 lg:rounded-full ${
                    isDirectApk
                      ? "bg-emerald-600 text-white shadow-sm group-hover:bg-emerald-700"
                      : active
                        ? "bg-navy-800 text-gold-300"
                        : "bg-slate-100 text-navy-800 group-hover:bg-navy-800 group-hover:text-white"
                  }`}
                  aria-hidden="true"
                >
                  {isDirectApk ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-5 w-5"
                    >
                      <path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.614L6.295 8.235a.75.75 0 1 0-1.09 1.03l4.25 4.5a.75.75 0 0 0 1.09 0l4.25-4.5a.75.75 0 0 0-1.09-1.03l-2.955 3.129V2.75Z" />
                      <path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-4 w-4"
                    >
                      <path
                        fillRule="evenodd"
                        d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                </span>
              </div>
            </>
          );

          if (option.directHref) {
            return (
              <a
                key={option.id}
                href={option.directHref}
                download={option.directDownload}
                target={option.external ? "_blank" : undefined}
                rel={option.external ? "noopener noreferrer" : undefined}
                onClick={() => {
                  setSelected(option.id);
                  if (option.id === "android") {
                    setDownloadStarted(true);
                  }
                }}
                className={cardClassName}
              >
                {cardBody}
              </a>
            );
          }

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => handleSelectOption(option.id)}
              aria-pressed={active}
              className={cardClassName}
            >
              {cardBody}
            </button>
          );
        })}
      </div>

      {/* Selected Option Action & Quick Install Guide */}
      <div
        ref={detailsPanelRef}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md sm:rounded-3xl"
      >
        {selected === "android" && (
          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                Android Direct APK · v{APP_DOWNLOAD.version}
              </span>
              <h3 className="mt-2.5 text-xl font-extrabold text-navy-900 sm:text-2xl">
                Install De-Paul Senior Secondary School on Android
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Tapping <strong>Android (APK)</strong> starts the download
                automatically. If it didn&apos;t start, tap the button below.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {apkAvailable ? (
                  <a
                    href={APP_DOWNLOAD.androidApkPath}
                    download={APP_DOWNLOAD.androidApkFileName}
                    onClick={() => setDownloadStarted(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700 sm:text-sm"
                  >
                    <span aria-hidden="true">⬇</span>
                    Download APK ({apkSizeLabel})
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-600">
                    APK package is being prepared — check back shortly.
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setSelected("playstore")}
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-4 py-3 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  Google Play Info
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-navy-800">
                3-Step Quick Install
              </h4>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600">
                <li className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-gold-300">
                    1
                  </span>
                  <span>
                    Wait for{" "}
                    <code className="rounded bg-white px-1 py-0.5 text-navy-800">
                      {APP_DOWNLOAD.androidApkFileName}
                    </code>{" "}
                    to finish downloading.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-gold-300">
                    2
                  </span>
                  <span>
                    Open the file from your browser notification or{" "}
                    <strong>Downloads</strong>.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-gold-300">
                    3
                  </span>
                  <span>
                    Allow <strong>Install unknown apps</strong> if asked, then
                    tap <strong>Install</strong>.
                  </span>
                </li>
              </ol>
            </div>
          </div>
        )}

        {selected === "playstore" && (
          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                Google Play Store · Android
              </span>
              <h3 className="mt-2.5 text-xl font-extrabold text-navy-900 sm:text-2xl">
                {hasPlayStore
                  ? "Get it on Google Play"
                  : "Google Play Store Release Coming Soon"}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {hasPlayStore
                  ? `Open the official ${SCHOOL.shortName} listing on the Google Play Store to install and receive automatic updates.`
                  : `Our Google Play Store listing is being finalized. You can install the official app right now using the verified Direct APK.`}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {hasPlayStore ? (
                  <a
                    href={APP_DOWNLOAD.playStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700 sm:text-sm"
                  >
                    Open Google Play Store →
                  </a>
                ) : apkAvailable ? (
                  <a
                    href={APP_DOWNLOAD.androidApkPath}
                    download={APP_DOWNLOAD.androidApkFileName}
                    onClick={() => {
                      setSelected("android");
                      setDownloadStarted(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-navy-900 shadow-md transition hover:-translate-y-0.5 hover:bg-gold-300 sm:text-sm"
                  >
                    <span aria-hidden="true">⬇</span>
                    Download Direct APK ({apkSizeLabel})
                  </a>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 sm:p-5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-navy-800">
                Android Compatibility
              </h4>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                <li>• Supports Android 7.0 (Nougat) and higher</li>
                <li>• Live notices, exam results, events &amp; gallery</li>
                <li>• Online admission enquiry &amp; school directory</li>
              </ul>
            </div>
          </div>
        )}

        {selected === "ios" && (
          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-navy-800 ring-1 ring-slate-200">
                iOS · iPhone &amp; iPad
              </span>
              <h3 className="mt-2.5 text-xl font-extrabold text-navy-900 sm:text-2xl">
                {hasIosDirect
                  ? "Install for iPhone & iPad"
                  : "iPhone & iPad Safari Setup"}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {hasIosDirect
                  ? `Install the ${SCHOOL.shortName} iOS build on your iPhone or iPad using Apple TestFlight / our iOS distribution link.`
                  : `While the Apple App Store listing is being finalized, iPhone and iPad users can add the De-Paul Senior Secondary School app directly to their Home Screen in Safari.`}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {hasIosDirect ? (
                  <a
                    href={APP_DOWNLOAD.iosDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700 sm:text-sm"
                  >
                    Open iOS Install Link →
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleCopyPortalLink}
                    className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700 sm:text-sm"
                  >
                    {copiedUrl ? "✓ Portal Link Copied" : "Copy Link for Safari"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelected("appstore")}
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-4 py-3 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  App Store Status
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-navy-800">
                Add to iPhone Home Screen
              </h4>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                <li className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-gold-300">
                    1
                  </span>
                  <span>
                    Open this website in <strong>Safari</strong> on your iPhone
                    or iPad.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-gold-300">
                    2
                  </span>
                  <span>
                    Tap the <strong>Share</strong> icon and choose{" "}
                    <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-gold-300">
                    3
                  </span>
                  <span>
                    Tap <strong>Add</strong> to launch {SCHOOL.shortName} like an
                    app.
                  </span>
                </li>
              </ol>
            </div>
          </div>
        )}

        {selected === "appstore" && (
          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-700 ring-1 ring-blue-200">
                Apple App Store · iOS
              </span>
              <h3 className="mt-2.5 text-xl font-extrabold text-navy-900 sm:text-2xl">
                {hasAppStore
                  ? "Download on the App Store"
                  : "Apple App Store Release Coming Soon"}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {hasAppStore
                  ? `Visit the Apple App Store to download the official ${SCHOOL.shortName} app for your iPhone or iPad.`
                  : `Our official Apple App Store release is being prepared. You can use the Safari Home Screen setup guide in the meantime.`}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {hasAppStore ? (
                  <a
                    href={APP_DOWNLOAD.appStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700 sm:text-sm"
                  >
                    Open Apple App Store →
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelected("ios")}
                    className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-navy-900 shadow-md transition hover:-translate-y-0.5 hover:bg-gold-300 sm:text-sm"
                  >
                    View iPhone Setup Guide
                  </button>
                )}

                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-4 py-3 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  Contact School Office
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-navy-800">
                Included in the Mobile App
              </h4>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                <li>• Instant exam results &amp; student marksheets</li>
                <li>• Live school notices &amp; circular announcements</li>
                <li>• Events calendar, photo gallery &amp; faculty directory</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
