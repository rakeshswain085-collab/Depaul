import Link from "next/link";
import { AdminWebDesignStudio } from "@/components/admin-web-design-studio";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { getWebDesignRecord } from "@/lib/web-design";
import {
  getInitialSiteImages,
  getWebsiteSettings,
} from "@/lib/website-settings";

export const dynamic = "force-dynamic";

export default async function AdminWebDesignPage() {
  const admin = await getCurrentAdmin();
  if (!admin || !hasAdminPermission(admin, "web-design")) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
          Access Restricted
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Manual Web Design is not assigned to your account
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Ask the Super Admin to enable the Manual Web Design permission for
          your account under Manage Admins &amp; Tasks.
        </p>
        <Link
          href="/admin/dashboard"
          className="mt-5 inline-flex rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Overview
        </Link>
      </section>
    );
  }

  const [designRecord, settings, images] = await Promise.all([
    getWebDesignRecord(),
    getWebsiteSettings(),
    getInitialSiteImages(),
  ]);

  return (
    <AdminWebDesignStudio
      initialDesign={designRecord.design}
      initialSettings={settings}
      initialImages={images}
      updatedAt={designRecord.updatedAt}
      updatedBy={designRecord.updatedBy}
    />
  );
}
