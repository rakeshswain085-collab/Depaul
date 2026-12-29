import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import { getMandatoryDisclosureContentRecord } from "@/lib/mandatory-disclosure-content";
import { normalizeStaffCategory, STAFF_PHOTO_BUCKET } from "@/lib/staff";
import { publicStorageUrl } from "@/lib/storage";
import MandatoryDisclosureManager, {
  type DisclosureContent,
  type DisclosureTeacher,
  type TeacherCategory,
} from "./mandatory-disclosure-manager";

export const dynamic = "force-dynamic";

type StaffRow = {
  id: string;
  name: string;
  designation: string;
  subject: string;
  category: string;
  photoPath: string | null;
  published: boolean;
};

function mapStaffCategoryToUi(category: unknown): TeacherCategory | null {
  const normalized = normalizeStaffCategory(category);
  if (normalized === "School Leadership") return "Leadership";
  if (normalized === "PGT Teachers") return "PGT";
  if (normalized === "TGT Teachers") return "TGT";
  if (normalized === "PRT Teachers") return "PRT";
  return null;
}

export default async function MandatoryDisclosureAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "mandatory-disclosure")) {
    redirect("/admin/dashboard");
  }

  let initialContent: DisclosureContent | null | undefined;
  let initialTeachers: DisclosureTeacher[] | undefined;
  let initialError = "";

  try {
    const [contentRecord, staffResult] = await Promise.all([
      getMandatoryDisclosureContentRecord(),
      query<StaffRow>(
        `select id, name, designation, subject, category,
                photo_path as "photoPath", published
         from school_staff
         order by category, sort_order, name`,
      ),
    ]);

    if (!contentRecord.published) {
      initialContent = null;
    } else {
      const updatedAt = contentRecord.content.updatedAt;
      initialContent = {
        ...contentRecord.content,
        updatedAt:
          updatedAt instanceof Date
            ? updatedAt.toISOString()
            : updatedAt,
      };
    }

    initialTeachers = staffResult.rows.flatMap((row) => {
      const category = mapStaffCategoryToUi(row.category);
      if (!category) return [];
      return [
        {
          _id: row.id,
          name: row.name,
          designation: row.designation,
          subject: row.subject,
          category,
          published: row.published === true,
          photoId: row.photoPath ?? undefined,
          photoUrl: row.photoPath
            ? publicStorageUrl(STAFF_PHOTO_BUCKET, row.photoPath)
            : undefined,
        } satisfies DisclosureTeacher,
      ];
    });
  } catch (error) {
    console.error("Admin mandatory disclosure SSR load error:", error);
    initialError = "Unable to load disclosure settings.";
  }

  return (
    <MandatoryDisclosureManager
      initialContent={initialContent}
      initialTeachers={initialTeachers}
      initialError={initialError}
    />
  );
}
