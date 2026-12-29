import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import FacilitiesManager, {
  type CampusFacility,
} from "./facilities-manager";

export const dynamic = "force-dynamic";

export default async function AdminFacilitiesPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "facilities")) redirect("/admin/dashboard");

  let initialFacilities: CampusFacility[] | undefined;
  let initialError = "";

  try {
    const { rows } = await query<CampusFacility>(
      `select id, slug, photo_category as "photoCategory",
              title, description, icon, sort_order as "sortOrder", published
       from campus_facilities
       order by sort_order asc, title asc`,
    );
    initialFacilities = rows;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "42P01"
    ) {
      initialError =
        "Campus facilities are not set up yet. Apply backend/supabase/migrations/006_campus_facilities.sql in Supabase.";
    } else {
      console.error("Admin facilities SSR load error:", error);
      initialError = "Unable to load campus facilities.";
    }
  }

  return (
    <FacilitiesManager
      initialFacilities={initialFacilities}
      initialError={initialError}
    />
  );
}
