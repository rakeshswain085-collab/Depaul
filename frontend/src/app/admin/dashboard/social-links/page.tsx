import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { getWebsiteSettingsRecord } from "@/lib/website-settings";
import SocialLinksManager, {
  type SocialLinksForm,
} from "./social-links-manager";

export const dynamic = "force-dynamic";

export default async function SocialLinksAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (
    !hasAdminPermission(admin, "social-links") &&
    !hasAdminPermission(admin, "settings") &&
    !hasAdminPermission(admin, "web-design")
  ) {
    redirect("/admin/dashboard");
  }

  const record = await getWebsiteSettingsRecord();
  const s = record.settings;
  const initialLinks: SocialLinksForm = {
    phone: s.phone,
    email: s.email,
    youtube: s.youtube,
    facebook: s.facebook,
    twitter: s.twitter,
    instagram: s.instagram,
    whatsapp: s.whatsapp,
    magazine: s.magazine,
  };

  return (
    <SocialLinksManager
      initialLinks={initialLinks}
      initialUpdatedAt={record.updatedAt}
      initialUpdatedBy={record.updatedBy}
    />
  );
}
