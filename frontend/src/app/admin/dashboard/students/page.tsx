import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { listStudentsForAdmin } from "@/lib/student-admin";
import { defaultStudentEmailDomainFromSettings } from "@/lib/student-credentials";
import { getWebsiteSettings } from "@/lib/website-settings";
import StudentsManager, { type StudentItem } from "./students-manager";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "students")) {
    redirect("/admin/dashboard");
  }

  let initialStudents: StudentItem[] = [];
  let initialEmailDomain = "student.school.local";
  let initialError = "";

  try {
    const [students, settings] = await Promise.all([
      listStudentsForAdmin(),
      getWebsiteSettings(),
    ]);
    initialStudents = students;
    initialEmailDomain = defaultStudentEmailDomainFromSettings(
      settings.staffEmailDomain,
    );
  } catch (error) {
    console.error("Admin students SSR load error:", error);
    initialError = "Unable to load student accounts right now.";
  }

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-700">
        School Administration · Phase 2
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
        Student Login Generator &amp; Portal Accounts
      </h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        Generate multiple student email IDs and temporary passwords in one click
        using an Excel/CSV upload, single entry, or batch entry by class and
        academic year.
      </p>

      <div className="mt-6">
        <StudentsManager
          initialStudents={initialStudents}
          initialEmailDomain={initialEmailDomain}
          initialError={initialError}
        />
      </div>
    </main>
  );
}
