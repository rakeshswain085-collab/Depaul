import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { DownloadAppSelector } from "@/components/download-app-selector";
import { PageHero, Section } from "@/components/ui";
import { APP_DOWNLOAD, SCHOOL } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download Mobile Application",
  description: `Download the official ${SCHOOL.name} mobile app for Android (APK / Google Play Store) and iOS (iPhone / Apple App Store).`,
};

function getFileMeta(relativePath: string) {
  const fullPath = path.join(
    process.cwd(),
    "public",
    relativePath.replace(/^\/+/, ""),
  );
  try {
    const stats = fs.statSync(fullPath);
    if (stats.isFile() && stats.size > 0) {
      const mb = (stats.size / (1024 * 1024)).toFixed(1);
      return { available: true, sizeLabel: `${mb} MB` };
    }
  } catch {
    // APK file not generated/placed yet
  }
  return { available: false, sizeLabel: "" };
}

export default async function DownloadPage() {
  const apk = getFileMeta(APP_DOWNLOAD.androidApkPath);
  const settings = await getWebsiteSettings();

  return (
    <>
      <PageHero
        breadcrumb="Download App"
        title="Download Mobile Application"
        subtitle={`Get the official ${settings.shortName} app for Android or iOS in one tap.`}
      />

      <Section className="py-8 sm:py-12">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-600">
              One-Tap Download
            </p>
            <h2 className="mt-1 text-xl font-extrabold uppercase tracking-tight text-navy-900 sm:text-2xl">
              Choose Your Platform
            </h2>
          </div>

          <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-navy-50 px-3.5 py-1.5 text-xs font-bold text-navy-800 ring-1 ring-navy-200 sm:self-auto">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            v{settings.appVersion}
            {apk.available ? ` · ${apk.sizeLabel}` : ""}
          </div>
        </div>

        <DownloadAppSelector
          apkAvailable={apk.available}
          apkSizeLabel={apk.sizeLabel}
        />


        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold-200 bg-gold-50 p-4 sm:p-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-700">
              Need Installation Help?
            </p>
            <p className="mt-0.5 text-xs font-semibold text-navy-900 sm:text-sm">
              Contact the school helpdesk at {settings.phone} or {settings.email}.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-navy-700"
          >
            ← Back to Home
          </Link>
        </div>
      </Section>
    </>
  );
}
