import { redirect } from "next/navigation";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import ExamResultsManager, {
  type Examination,
  type ImportHistory,
} from "./results-manager";

export const dynamic = "force-dynamic";

type GroupedExamRow = {
  academicYear: string;
  className: string;
  examinationKey: string;
  examinationName: string;
  studentCount: number;
  publishedCount: number;
  published: boolean;
  publishedAt: Date | string | null;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
};

type ImportHistoryRow = {
  id: string;
  fileName: string;
  status: ImportHistory["status"];
  detectedClasses: string[] | null;
  selectedClasses: string[] | null;
  studentCount: number;
  publishedStudentCount: number;
  failedRecords: Array<Record<string, unknown>> | null;
  errorMessage: string | null;
  createdAt: Date | string;
  completedAt: Date | string | null;
};

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export default async function ExamResultsAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "exam-results")) {
    redirect("/admin/dashboard");
  }

  let initialExaminations: Examination[] | undefined;
  let initialImportHistory: ImportHistory[] | undefined;
  let initialError = "";

  try {
    const [groupedResult, historyResult] = await Promise.all([
      query<GroupedExamRow>(
        `select academic_year as "academicYear",
                class_name as "className",
                examination_key as "examinationKey",
                max(examination_name) as "examinationName",
                count(*)::int as "studentCount",
                count(*) filter (where published)::int as "publishedCount",
                bool_or(published) as published,
                max(published_at) as "publishedAt",
                min(created_at) as "createdAt",
                max(updated_at) as "updatedAt"
         from school_exam_results
         group by academic_year, class_name, examination_key
         order by academic_year desc, max(updated_at) desc`,
      ),
      query<ImportHistoryRow>(
        `select id, file_name as "fileName", status, detected_classes as "detectedClasses",
                selected_classes as "selectedClasses", student_count::int as "studentCount",
                published_student_count::int as "publishedStudentCount", failed_records as "failedRecords",
                error_message as "errorMessage", created_at as "createdAt", completed_at as "completedAt"
         from exam_result_imports order by created_at desc limit 100`,
      ),
    ]);

    initialExaminations = groupedResult.rows
      .map((record) => ({
        academicYear: record.academicYear,
        className: record.className,
        examinationKey: record.examinationKey,
        examinationName: record.examinationName,
        studentCount: Number(record.studentCount ?? 0),
        publishedCount: Number(record.publishedCount ?? 0),
        published: Boolean(record.published),
        publishedAt: toIsoOrNull(record.publishedAt),
        createdAt: toIsoOrNull(record.createdAt),
        updatedAt: toIsoOrNull(record.updatedAt),
      }))
      .sort((a, b) => {
        const yearOrder = b.academicYear.localeCompare(a.academicYear);
        if (yearOrder !== 0) return yearOrder;

        const classOrder = a.className.localeCompare(b.className, undefined, {
          numeric: true,
        });
        if (classOrder !== 0) return classOrder;

        return (
          (b.updatedAt ? new Date(b.updatedAt).getTime() : 0) -
          (a.updatedAt ? new Date(a.updatedAt).getTime() : 0)
        );
      });

    initialImportHistory = historyResult.rows.map((row) => ({
      id: row.id,
      fileName: row.fileName,
      status: row.status,
      detectedClasses: Array.isArray(row.detectedClasses)
        ? row.detectedClasses
        : [],
      selectedClasses: Array.isArray(row.selectedClasses)
        ? row.selectedClasses
        : [],
      studentCount: Number(row.studentCount ?? 0),
      publishedStudentCount: Number(row.publishedStudentCount ?? 0),
      failedRecords: Array.isArray(row.failedRecords) ? row.failedRecords : [],
      errorMessage: row.errorMessage ?? "",
      createdAt: toIsoOrNull(row.createdAt) ?? new Date().toISOString(),
      completedAt: toIsoOrNull(row.completedAt),
    }));
  } catch (error) {
    console.error("Admin exam results SSR load error:", error);
    initialError = "Unable to load examinations.";
  }

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-6">
      <p className="text-sm font-semibold uppercase tracking-widest text-amber-700">
        School Administration
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
        Exam Results Management
      </h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
        Upload a marksheet, review validation results, save it as a draft, and publish it when verified.
      </p>
      <div className="mt-6">
        <ExamResultsManager
          initialExaminations={initialExaminations}
          initialImportHistory={initialImportHistory}
          initialError={initialError}
        />
      </div>
    </main>
  );
}
