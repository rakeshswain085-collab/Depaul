import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import {
  createStudentSession,
  ensureStudentPortalSchema,
  getCurrentStudent,
  invalidateStudentAuthCache,
} from "@/lib/student-auth";
import {
  getClientRequestMeta,
  isCrossOriginRequest,
  logSecurityEvent,
} from "@/lib/security-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const originCheck = isCrossOriginRequest(request);
    if (originCheck.crossOrigin) {
      return NextResponse.json(
        { success: false, error: "Invalid request origin." },
        { status: 403 },
      );
    }

    const student = await getCurrentStudent();
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Please sign in first." },
        { status: 401 },
      );
    }

    const body = await request.json();
    const currentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";
    const confirmPassword =
      typeof body.confirmPassword === "string" ? body.confirmPassword : "";

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Current password, new password, and confirmation are required.",
        },
        { status: 400 },
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        {
          success: false,
          error: "New password and confirm password do not match.",
        },
        { status: 400 },
      );
    }

    if (newPassword.length < 6 || newPassword.length > 128) {
      return NextResponse.json(
        {
          success: false,
          error: "New password must be between 6 and 128 characters.",
        },
        { status: 400 },
      );
    }

    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return NextResponse.json(
        {
          success: false,
          error: "New password must include both letters and numbers.",
        },
        { status: 400 },
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        {
          success: false,
          error: "New password must be different from your temporary password.",
        },
        { status: 400 },
      );
    }

    await ensureStudentPortalSchema();

    const { rows } = await query<{ password_hash: string }>(
      "select password_hash from students where id = $1 limit 1",
      [student.id],
    );
    const row = rows[0];
    if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
      return NextResponse.json(
        { success: false, error: "Current password is incorrect." },
        { status: 400 },
      );
    }

    const newHash = await bcrypt.hash(newPassword, 10);

    await query(
      `update students
       set password_hash = $1,
           must_change_password = false,
           password_changed_at = now(),
           session_valid_after = now(),
           updated_at = now()
       where id = $2`,
      [newHash, student.id],
    );

    invalidateStudentAuthCache(student.id);
    await createStudentSession(student.id);

    const meta = getClientRequestMeta(request);
    await logSecurityEvent({
      eventType: "STUDENT_PASSWORD_CHANGED",
      severity: "info",
      actor: `${student.name} (${student.loginId})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `Student "${student.name}" updated their password`,
      resolved: true,
    });

    return NextResponse.json({
      success: true,
      message: "Password updated successfully. Redirecting to your student dashboard...",
      redirectTo: "/student/dashboard",
    });
  } catch (error) {
    console.error("POST /api/student/change-password failed:", error);
    return NextResponse.json(
      { success: false, error: "Unable to update password." },
      { status: 500 },
    );
  }
}
