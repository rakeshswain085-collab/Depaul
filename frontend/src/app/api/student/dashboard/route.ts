import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/student-auth";
import { loadStudentDashboardPayload } from "@/lib/student-dashboard-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const student = await getCurrentStudent();
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in as a student." },
        { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    if (student.mustChangePassword) {
      return NextResponse.json(
        {
          success: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          mustChangePassword: true,
          student,
          error: "Please update your temporary password before opening your dashboard.",
        },
        { status: 403, headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    const payload = await loadStudentDashboardPayload(student);
    return NextResponse.json(
      { success: true, ...payload },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/student/dashboard failed:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load student dashboard." },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }
}
