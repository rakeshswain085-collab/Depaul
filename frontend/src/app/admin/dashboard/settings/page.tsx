import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import {
  getInitialSiteImages,
  getWebsiteSettingsRecord,
} from "@/lib/website-settings";
import { AdminSettingsPanel } from "@/components/admin-settings-panel";

export const dynamic = "force-dynamic";

export default async function WebsiteSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");

  if (!hasAdminPermission(admin, "settings")) {
    redirect("/admin/dashboard");
  }

  const [record, initialImages, resolvedSearch] = await Promise.all([
    getWebsiteSettingsRecord(),
    getInitialSiteImages(),
    searchParams,
  ]);
  const initialTab = resolvedSearch?.tab === "images" ? "images" : "general";

  return (
    <AdminSettingsPanel
      initialTab={initialTab}
      initialSettings={record.settings}
      initialImages={initialImages}
      initialUpdatedAt={record.updatedAt}
      initialUpdatedBy={record.updatedBy}
    />
  );
}
