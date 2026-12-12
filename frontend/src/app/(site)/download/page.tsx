import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { DownloadAppSelector } from "@/components/download-app-selector";
import { PageHero, Section, SectionHeading } from "@/components/ui";
import { APP_DOWNLOAD, SCHOOL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Download Mobile Application",
  description: `Download the official ${SCHOOL.name}, Asika mobile app for Android (APK / Google Play Store) and iOS (iPhone / Apple App Store).`,
};

function getApkMeta() {
  const apkFullPath = path.join(
    process.cwd(),
    "public",
    "downloads",
    "depaul-school.apk",
  );
  try {
    const stats = fs.statSync(apkFullPath);
    if (stats.isFile() && stats.size > 0) {
      const mb = (stats.size / (1024 * 1024)).toFixed(1);
      return { available: true, sizeLabel: `${mb} MB` };
    }
  } catch {
    // APK file not generated/placed yet
  }
  return { available: false, sizeLabel: "" };
}

export default function DownloadPage() {
  const apk = getApkMeta();

  return (
    <>
      <PageHero
        breadcrumb="Download App"
        title="Download Mobile Application"
        subtitle={`Choose your platform below to download the official ${SCHOOL.shortName} app for Android or iOS, or open it from Google Play Store and Apple App Store.`}
      />

      <Section>
        <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            eyebrow="Choose Platform"
            title="Android, iOS, Play Store or App Store"
            align="left"
            description="Select how you would like to install the De-Paul Senior Secondary School application on your device."
          />

          <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-navy-50 px-4 py-2 text-xs font-bold text-navy-800 ring-1 ring-navy-200 sm:self-auto">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            App Version v{APP_DOWNLOAD.version}
          </div>
        </div>

        <DownloadAppSelector
          apkAvailable={apk.available}
          apkSizeLabel={apk.sizeLabel}
        />

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold-200 bg-gold-50 p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gold-700">
              Need Assistance?
            </p>
            <p className="mt-1 text-sm font-semibold text-navy-900">
              Having trouble installing the app on your phone? Contact the school
              helpdesk at {SCHOOL.phone} or {SCHOOL.email}.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-navy-800 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-navy-700"
          >
            ← Back to Home
          </Link>
        </div>
      </Section>
    </>
  );
}
