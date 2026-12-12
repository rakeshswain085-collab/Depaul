"use client";

import Link from "next/link";
import { useState } from "react";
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
  const [origin] = useState(() =>
    typeof window !== "undefined" ? window.location.origin : "",
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const hasPlayStore = Boolean(APP_DOWNLOAD.playStoreUrl);
  const hasAppStore = Boolean(APP_DOWNLOAD.appStoreUrl);
  const hasIosDirect = Boolean(APP_DOWNLOAD.iosDirectUrl);

  async function handleCopyPortalLink() {
    const url = origin || "https://depaulschoolaska.com";
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      setCopiedUrl(false);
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
    icon: React.ReactNode;
  }[] = [
    {
      id: "android",
      badge: "Direct Installer",
      title: "Android (APK)",
      subtitle: apkAvailable
        ? `Direct APK Download · ${apkSizeLabel}`
        : "Official Android Package (.apk)",
      status: apkAvailable ? "Ready to Download" : "Build Pending",
      statusTone: apkAvailable ? "ready" : "soon",
      accent: "from-emerald-600 to-teal-500",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-8 w-8 text-emerald-600"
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
        ? "Install securely via Google Play"
        : "Play Store listing in progress",
      status: hasPlayStore ? "Available" : "Coming Soon",
      statusTone: hasPlayStore ? "ready" : "soon",
      accent: "from-sky-600 to-indigo-500",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="h-8 w-8"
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
      title: "iOS Direct / TestFlight",
      subtitle: hasIosDirect
        ? "Install iOS build via TestFlight / OTA"
        : "iPhone Safari App & TestFlight info",
      status: hasIosDirect ? "Available" : "Quick Setup Guide",
      statusTone: hasIosDirect ? "ready" : "soon",
      accent: "from-slate-800 to-navy-700",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-8 w-8 text-navy-900"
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
        ? "Download on the App Store for iOS"
        : "App Store review & publishing upcoming",
      status: hasAppStore ? "Available" : "Coming Soon",
      statusTone: hasAppStore ? "ready" : "soon",
      accent: "from-blue-600 to-cyan-500",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-8 w-8 text-blue-600"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="20" height="20" rx="5" className="fill-blue-50" />
          <path d="m12 6-5.5 9.5M12 6l5.5 9.5M6.5 14h11M8.2 17.5l-1 1.7M15.8 17.5l1 1.7" />
        </svg>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Platform Selection Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {options.map((option) => {
          const active = selected === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelected(option.id)}
              aria-pressed={active}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 ${
                active
                  ? "border-navy-800 bg-white shadow-xl ring-2 ring-gold-400"
                  : "border-slate-200 bg-white shadow-sm hover:-translate-y-1 hover:border-navy-300 hover:shadow-md"
              }`}
            >
              <div
                className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${option.accent}`}
              />

              <div className="flex items-start justify-between gap-2 pt-1">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50 ring-1 ring-slate-200/80 transition-transform duration-300 group-hover:scale-105">
                  {option.icon}
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                    option.statusTone === "ready"
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-gold-50 text-gold-700 ring-1 ring-gold-200"
                  }`}
                >
                  {option.status}
                </span>
              </div>

              <p className="mt-4 text-[11px] font-bold uppercase tracking-widest text-gold-600">
                {option.badge}
              </p>
              <h2 className="mt-1 text-lg font-extrabold text-navy-900">
                {option.title}
              </h2>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600">
                {option.subtitle}
              </p>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold uppercase tracking-wider">
                <span className={active ? "text-navy-800" : "text-slate-500"}>
                  {active ? "Selected" : "Choose Option"}
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                    active
                      ? "bg-navy-800 text-gold-300"
                      : "bg-slate-100 text-slate-600 group-hover:bg-navy-800 group-hover:text-white"
                  }`}
                  aria-hidden="true"
                >
                  →
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Option Action & Guide Panel */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
        {selected === "android" && (
          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                Android Direct APK · v{APP_DOWNLOAD.version}
              </span>
              <h3 className="mt-3 text-2xl font-extrabold text-navy-900 sm:text-3xl">
                Download for Android (.apk)
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Install the official {SCHOOL.shortName} Android application directly
                on your smartphone or tablet for instant access to exam results,
                live school notices, events, gallery photos, and admissions.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {apkAvailable ? (
                  <a
                    href={APP_DOWNLOAD.androidApkPath}
                    download={APP_DOWNLOAD.androidApkFileName}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-navy-800 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700 hover:shadow-lg"
                  >
                    <span aria-hidden="true">⬇</span>
                    Download Android APK ({apkSizeLabel})
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-600">
                    APK package is being prepared — check back shortly.
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setSelected("playstore")}
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  Prefer Google Play Store?
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-navy-800">
                How to Install APK on Android
              </h4>
              <ol className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-300">
                    1
                  </span>
                  <span>
                    Tap <strong>Download Android APK</strong> above and wait for{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 text-navy-800">
                      {APP_DOWNLOAD.androidApkFileName}
                    </code>{" "}
                    to finish downloading.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-300">
                    2
                  </span>
                  <span>
                    Open the downloaded file from your browser notifications or{" "}
                    <strong>Files / Downloads</strong> app.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-300">
                    3
                  </span>
                  <span>
                    If prompted, allow <strong>Install unknown apps</strong> for
                    your browser, then tap <strong>Install</strong>.
                  </span>
                </li>
              </ol>
            </div>
          </div>
        )}

        {selected === "playstore" && (
          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                Google Play Store · Android
              </span>
              <h3 className="mt-3 text-2xl font-extrabold text-navy-900 sm:text-3xl">
                {hasPlayStore
                  ? "Get it on Google Play"
                  : "Google Play Store Release Coming Soon"}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {hasPlayStore
                  ? `Open the official ${SCHOOL.shortName} listing on the Google Play Store to install and receive automatic updates.`
                  : `Our official Google Play Store listing is currently being finalized. In the meantime, you can install the exact same official Android app right now using our verified Direct APK package.`}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {hasPlayStore ? (
                  <a
                    href={APP_DOWNLOAD.playStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 rounded-xl bg-navy-800 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700"
                  >
                    Open Google Play Store →
                  </a>
                ) : apkAvailable ? (
                  <a
                    href={APP_DOWNLOAD.androidApkPath}
                    download={APP_DOWNLOAD.androidApkFileName}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-gold-400 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-navy-900 shadow-md transition hover:-translate-y-0.5 hover:bg-gold-300"
                  >
                    <span aria-hidden="true">⬇</span>
                    Download Direct Android APK ({apkSizeLabel})
                  </a>
                ) : null}

                <button
                  type="button"
                  onClick={() => setSelected("android")}
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  View APK Install Guide
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-5 sm:p-6">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-navy-800">
                Android Compatibility
              </h4>
              <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <li>• Supports Android 7.0 (Nougat) and higher</li>
                <li>• Live notices, exam results, events &amp; gallery sync</li>
                <li>• Fast admission enquiry &amp; school directory</li>
                <li>• Official De-Paul School Asika branding</li>
              </ul>
            </div>
          </div>
        )}

        {selected === "ios" && (
          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-navy-800 ring-1 ring-slate-200">
                iOS · iPhone &amp; iPad
              </span>
              <h3 className="mt-3 text-2xl font-extrabold text-navy-900 sm:text-3xl">
                {hasIosDirect
                  ? "Install for iPhone & iPad"
                  : "iOS Direct / TestFlight & Safari App"}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {hasIosDirect
                  ? `Install the ${SCHOOL.shortName} iOS build on your iPhone or iPad using Apple TestFlight / our iOS distribution link.`
                  : `Apple requires iOS apps to be distributed via Apple App Store or TestFlight. While the signed iOS build is being published, iPhone and iPad users can add the De-Paul School portal directly to their Home Screen in 10 seconds for a full-screen app experience.`}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {hasIosDirect ? (
                  <a
                    href={APP_DOWNLOAD.iosDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 rounded-xl bg-navy-800 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700"
                  >
                    Open iOS Install Link →
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleCopyPortalLink}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-navy-800 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700"
                  >
                    {copiedUrl ? "✓ Portal Link Copied" : "Copy Link for Safari"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelected("appstore")}
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  Check Apple App Store Status
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-navy-800">
                Add to iPhone Home Screen (Safari)
              </h4>
              <ol className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-300">
                    1
                  </span>
                  <span>
                    Open this school website in <strong>Safari</strong> on your
                    iPhone or iPad.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-300">
                    2
                  </span>
                  <span>
                    Tap the <strong>Share</strong> icon at the bottom of Safari
                    and choose <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-300">
                    3
                  </span>
                  <span>
                    Tap <strong>Add</strong> to launch {SCHOOL.shortName} from
                    your Home Screen anytime.
                  </span>
                </li>
              </ol>
            </div>
          </div>
        )}

        {selected === "appstore" && (
          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-700 ring-1 ring-blue-200">
                Apple App Store · iOS
              </span>
              <h3 className="mt-3 text-2xl font-extrabold text-navy-900 sm:text-3xl">
                {hasAppStore
                  ? "Download on the App Store"
                  : "Apple App Store Release Coming Soon"}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {hasAppStore
                  ? `Visit the Apple App Store to download the official ${SCHOOL.shortName} app for your iPhone or iPad.`
                  : `Our official Apple App Store release is currently being prepared for iOS review. You can either follow the Safari Home Screen quick guide for iPhone/iPad or contact the school office for updates.`}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {hasAppStore ? (
                  <a
                    href={APP_DOWNLOAD.appStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 rounded-xl bg-navy-800 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 hover:bg-navy-700"
                  >
                    Open Apple App Store →
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelected("ios")}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-gold-400 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-navy-900 shadow-md transition hover:-translate-y-0.5 hover:bg-gold-300"
                  >
                    View iPhone Setup Guide
                  </button>
                )}

                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 rounded-xl border border-navy-200 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-50"
                >
                  Contact School Office
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5 sm:p-6">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-navy-800">
                Included in the Mobile App
              </h4>
              <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <li>• Instant exam results &amp; student marksheets</li>
                <li>• Live school notices &amp; circular announcements</li>
                <li>• Events calendar, photo gallery &amp; faculty directory</li>
                <li>• Online admission enquiry &amp; school contacts</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
