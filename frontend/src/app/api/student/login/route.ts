import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import {
  createStudentSession,
  ensureStudentPortalSchema,
  invalidateStudentAuthCache,
} from "@/lib/student-auth";
import {
  checkLoginRateLimit,
  getClientRequestMeta,
  isCrossOriginRequest,
  logSecurityEvent,
} from "@/lib/security-audit";
import {acceptSource,boundedJson} from "@/lib/gateway";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const meta = getClientRequestMeta(request);
  try {
    if (!await acceptSource(request,"student")) {
      return NextResponse.json(
        {
          error:
            "Access temporarily blocked by Security Defense due to suspicious activity.",
        },
        { status: 403 },
      );
    }

    const originCheck = isCrossOriginRequest(request);
    if (originCheck.crossOrigin) {
      await logSecurityEvent({
        eventType: "ORIGIN_MISMATCH",
        severity: "high",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `Blocked cross-origin student login attempt from ${originCheck.origin}`,
        details: { origin: originCheck.origin, host: originCheck.host },
      });
      return NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 },
      );
    }

    const body = await boundedJson(request);
    const rawIdentifier =
      typeof body.identifier === "string"
        ? body.identifier
        : typeof body.email === "string"
          ? body.email
          : typeof body.loginId === "string"
            ? body.loginId
            : typeof body.idCardNumber === "string"
              ? body.idCardNumber
              : "";
    const identifier = rawIdentifier.trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    if (
      !identifier ||
      identifier.length > 254 ||
      !password ||
      password.length > 200
    ) {
      return NextResponse.json(
        { error: "Enter your Email ID, Login ID, or ID Card Number and password." },
        { status: 400 },
      );
    }

    const limit = await checkLoginRateLimit(
      `student:${identifier}`,
      meta.ipAddress,
    );
    if (limit.blocked) {
      await logSecurityEvent({
        eventType: "LOGIN_RATE_LIMITED",
        severity: "high",
        actor: `student:${identifier}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `Student login brute-force protection triggered: ${limit.reason ?? "Too many failed attempts"}`,
      });
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${limit.retryAfterMinutes} minutes.`,
        },
        { status: 429 },
      );
    }

    await ensureStudentPortalSchema();

    const result = await query<{
      id: string;
      name: string;
      password_hash: string;
      is_active: boolean;
      must_change_password: boolean | null;
    }>(
      `select id,
              name,
              password_hash,
              is_active,
              coalesce(must_change_password, false) as must_change_password
       from students
       where lower(email) = $1
          or lower(login_id) = $1
          or (id_card_number <> '' and lower(id_card_number) = $1)
       limit 1`,
      [identifier],
    );

    const student = result.rows[0];
    if (
      !student ||
      !student.is_active ||
      !(await bcrypt.compare(password, student.password_hash))
    ) {
      await logSecurityEvent({
        eventType: "STUDENT_LOGIN_FAILED",
        severity: "warning",
        actor: `student:${identifier}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: !student
          ? `Failed student login for unknown identifier "${identifier}"`
          : !student.is_active
            ? `Blocked login attempt on disabled student account "${identifier}"`
            : `Incorrect password attempt for student "${identifier}"`,
      });
      return NextResponse.json(
        { error: "Invalid Email / Login ID / ID Card Number or password." },
        { status: 401 },
      );
    }

    await query(
      "update students set last_login_at = now(), updated_at = now() where id = $1",
      [student.id],
    );
    invalidateStudentAuthCache(student.id);
    await createStudentSession(student.id);

    await logSecurityEvent({
      eventType: "STUDENT_LOGIN_SUCCESS",
      severity: "info",
      actor: `${student.name} (${identifier})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `Student signed in: ${student.name}`,
      resolved: true,
    });

    const mustChangePassword = Boolean(student.must_change_password);
    return NextResponse.json({
      success: true,
      mustChangePassword,
      redirectTo: mustChangePassword
        ? "/student/change-password"
        : "/student/dashboard",
    });
  } catch (error) {
    console.error("Student login failed:", error);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 },
    );
  }
}
