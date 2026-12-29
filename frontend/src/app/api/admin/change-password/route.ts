import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import { getCurrentAdmin } from "@/lib/auth";
import { getClientRequestMeta, logSecurityEvent } from "@/lib/security-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const meta = getClientRequestMeta(request);
  try {
    const admin = await getCurrentAdmin();

    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please log in first." },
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
          error: "Enter your current password and confirm your new password.",
        },
        { status: 400 },
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        {
          success: false,
          error: "New password and confirmation do not match.",
        },
        { status: 400 },
      );
    }

    if (
      newPassword.length < 8 ||
      newPassword.length > 128 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "New password must be 8–128 characters and include both letters and numbers.",
        },
        { status: 400 },
      );
    }

    if (newPassword === currentPassword) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Your new password must be different from your temporary/current password.",
        },
        { status: 400 },
      );
    }

    const { rows } = await query<{ password_hash: string }>(
      "select password_hash from admins where id = $1 and is_active = true",
      [admin.id],
    );
    const record = rows[0];

    if (!record || !(await bcrypt.compare(currentPassword, record.password_hash))) {
      await logSecurityEvent({
        eventType: "LOGIN_FAILED",
        severity: "warning",
        actor: admin.loginId || admin.email,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `Incorrect current password during password change for ${admin.name}`,
      });
      return NextResponse.json(
        {
          success: false,
          error: "The current/temporary password you entered is incorrect.",
        },
        { status: 400 },
      );
    }

    if (await bcrypt.compare(newPassword, record.password_hash)) {
      return NextResponse.json(
        {
          success: false,
          error: "Choose a new password that differs from your current password.",
        },
        { status: 400 },
      );
    }

    const nextHash = await bcrypt.hash(newPassword, 12);

    await query(
      `update admins
       set password_hash = $1,
           updated_at = now()
       where id = $2`,
      [nextHash, admin.id],
    );

    await logSecurityEvent({
      eventType: "PASSWORD_CHANGED",
      severity: "info",
      actor: admin.loginId || admin.email,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `${admin.name} updated their account password`,
      resolved: true,
    });

    return NextResponse.json({
      success: true,
      redirectTo: "/admin/login",
      message: "Password updated successfully. Please sign in again.",
    });
  } catch (error) {
    console.error("Change password error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to update password." },
      { status: 500 },
    );
  }
}
