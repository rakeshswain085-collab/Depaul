import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import { normalizeStaffCategory, STAFF_PHOTO_BUCKET } from "@/lib/staff";
import { publicStorageUrl } from "@/lib/storage";
import StaffManager, {
  type StaffAdminCategory,
  type StaffMember,
} from "./staff-manager";

export const dynamic = "force-dynamic";

type StaffRow = {
  id: string;
  name: string;
  designation: string;
  subject: string;
  category: string;
  photoPath: string | null;
  published: boolean;
  sortOrder: number;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export default async function StaffInformationAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "staff-information")) {
    redirect("/admin/dashboard");
  }

  let initialStaff: StaffMember[] | undefined;
  let initialError = "";

  try {
    const { rows } = await query<StaffRow>(
      `select id, name, designation, subject, category,
              photo_path as "photoPath", published, sort_order as "sortOrder",
              created_at as "createdAt", updated_at as "updatedAt"
       from school_staff
       order by category, sort_order, name`,
    );
    initialStaff = rows.map((row) => ({
      _id: row.id,
      name: row.name,
      designation: row.designation,
      subject: row.subject,
      category: (normalizeStaffCategory(row.category) ??
        "PGT Teachers") as StaffAdminCategory,
      photoId: row.photoPath ?? "",
      photoUrl: row.photoPath
        ? publicStorageUrl(STAFF_PHOTO_BUCKET, row.photoPath)
        : "",
      published: row.published,
      sortOrder: row.sortOrder,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    }));
  } catch (error) {
    console.error("Admin staff SSR load error:", error);
    initialError = "Unable to load staff records.";
  }

  return (
    <StaffManager initialStaff={initialStaff} initialError={initialError} />
  );
}
