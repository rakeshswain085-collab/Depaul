import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { query } from "@/lib/database";

const STUDENT_COOKIE_NAME = "depaul_student_session";
const STUDENT_SESSION_DURATION = 60 * 60 * 12;

export type CurrentStudent = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  idCardNumber: string;
  className: string;
  academicYear: string;
  section: string;
  rollNumber: string;
  phone: string;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
};

type StudentAuthRow = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  idCardNumber: string;
  className: string;
  academicYear: string;
  section: string;
  rollNumber: string;
  phone: string;
  mustChangePassword: boolean | null;
  passwordChangedAt: Date | string | null;
  lastLoginAt: Date | string | null;
  sessionValidAfter: Date | string | null;
};

type CachedStudentRecord = CurrentStudent & {
  sessionValidAfterMs: number | null;
};

const STUDENT_AUTH_CACHE_TTL_MS = 15_000;

declare global {
  var studentPortalSchemaPromise: Promise<void> | undefined;
  var studentAuthCache:
    | Map<string, { fetchedAt: number; student: CachedStudentRecord | null }>
    | undefined;
  var studentAuthInFlight:
    | Map<string, Promise<CachedStudentRecord | null>>
    | undefined;
}

export async function ensureStudentPortalSchema(): Promise<void> {
 await query("select 1 from students limit 0");
}

function getStudentSecret() {
  const secret =
    process.env.STUDENT_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "STUDENT_SESSION_SECRET or ADMIN_SESSION_SECRET must be at least 32 characters.",
    );
  }

  return new TextEncoder().encode(`student-portal:${secret}`);
}

async function isSecureCookieContext(): Promise<boolean> {
  try {
    const hdrs = await headers();
    const forwardedProto = hdrs
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto) return forwardedProto === "https";

    const forwarded = hdrs.get("forwarded")?.toLowerCase() ?? "";
    if (forwarded.includes("proto=https")) return true;
    if (forwarded.includes("proto=http")) return false;

    if (hdrs.get("x-forwarded-ssl")?.toLowerCase() === "on") return true;

    const origin = hdrs.get("origin");
    if (origin?.startsWith("https://")) return true;
    if (origin?.startsWith("http://")) return false;

    const referer = hdrs.get("referer");
    if (referer?.startsWith("https://")) return true;
    if (referer?.startsWith("http://")) return false;
  } catch {
    // Ignore outside request context
  }
  return false;
}

export async function createStudentSession(studentId: string) {
  const token = await new SignJWT({ sub: studentId, role: "student" })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("student")
    .setIssuedAt()
    .setExpirationTime(`${STUDENT_SESSION_DURATION}s`)
    .sign(getStudentSecret());

  const [cookieStore, secure] = await Promise.all([
    cookies(),
    isSecureCookieContext(),
  ]);

  cookieStore.set(STUDENT_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: STUDENT_SESSION_DURATION,
  });
}

export function invalidateStudentAuthCache(studentId?: string): void {
  if (!globalThis.studentAuthCache) return;
  if (studentId) {
    globalThis.studentAuthCache.delete(studentId);
  } else {
    globalThis.studentAuthCache.clear();
  }
}

async function fetchStudentAuthRecord(
  studentId: string,
): Promise<CachedStudentRecord | null> {
  const cacheMap = (globalThis.studentAuthCache ??= new Map());
  const cached = cacheMap.get(studentId);
  if (cached && Date.now() - cached.fetchedAt < STUDENT_AUTH_CACHE_TTL_MS) {
    return cached.student;
  }

  const inFlightMap = (globalThis.studentAuthInFlight ??= new Map());
  let promise = inFlightMap.get(studentId);
  if (!promise) {
    promise = (async () => {
      await ensureStudentPortalSchema();
      const result = await query<StudentAuthRow>(
        `select id,
                name,
                email,
                login_id as "loginId",
                coalesce(id_card_number, '') as "idCardNumber",
                class_name as "className",
                academic_year as "academicYear",
                coalesce(section, '') as section,
                coalesce(roll_number, '') as "rollNumber",
                coalesce(phone, '') as phone,
                coalesce(must_change_password, false) as "mustChangePassword",
                password_changed_at as "passwordChangedAt",
                last_login_at as "lastLoginAt",
                session_valid_after as "sessionValidAfter"
         from students
         where id = $1 and is_active = true`,
        [studentId],
      );
      const row = result.rows[0];
      if (!row) {
        cacheMap.set(studentId, { fetchedAt: Date.now(), student: null });
        return null;
      }

      const revokedMs = row.sessionValidAfter
        ? new Date(row.sessionValidAfter).getTime()
        : null;

      const record: CachedStudentRecord = {
        id: row.id,
        name: row.name,
        email: row.email,
        loginId: row.loginId,
        idCardNumber: row.idCardNumber ?? "",
        className: row.className,
        academicYear: row.academicYear,
        section: row.section ?? "",
        rollNumber: row.rollNumber ?? "",
        phone: row.phone ?? "",
        mustChangePassword: Boolean(row.mustChangePassword),
        passwordChangedAt: row.passwordChangedAt
          ? new Date(row.passwordChangedAt).toISOString()
          : null,
        lastLoginAt: row.lastLoginAt
          ? new Date(row.lastLoginAt).toISOString()
          : null,
        sessionValidAfterMs:
          revokedMs !== null && Number.isFinite(revokedMs) ? revokedMs : null,
      };
      cacheMap.set(studentId, { fetchedAt: Date.now(), student: record });
      return record;
    })().finally(() => {
      inFlightMap.delete(studentId);
    });
    inFlightMap.set(studentId, promise);
  }

  return promise;
}

export const getCurrentStudent = cache(
  async (): Promise<CurrentStudent | null> => {
    const cookieStore = await cookies();
    const token = cookieStore.get(STUDENT_COOKIE_NAME)?.value;

    if (!token) return null;

    try {
      const { payload } = await jwtVerify(token, getStudentSecret(), {
        audience: "student",
      });

      if (!payload.sub || payload.role !== "student") return null;

      const student = await fetchStudentAuthRecord(payload.sub);
      if (!student) return null;

      if (student.sessionValidAfterMs !== null) {
        const issuedAtMs =
          typeof payload.iat === "number" ? payload.iat * 1000 : 0;
        if (issuedAtMs < student.sessionValidAfterMs - 1000) {
          return null;
        }
      }

      return {
        id: student.id,
        name: student.name,
        email: student.email,
        loginId: student.loginId,
        idCardNumber: student.idCardNumber,
        className: student.className,
        academicYear: student.academicYear,
        section: student.section,
        rollNumber: student.rollNumber,
        phone: student.phone,
        mustChangePassword: student.mustChangePassword,
        passwordChangedAt: student.passwordChangedAt,
        lastLoginAt: student.lastLoginAt,
      };
    } catch {
      return null;
    }
  },
);

export async function requireStudentAuthorization(): Promise<
  | { ok: true; student: CurrentStudent }
  | { ok: false; response: NextResponse }
> {
  const student = await getCurrentStudent();
  if (!student) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in as a student." },
        { status: 401 },
      ),
    };
  }

  if (student.mustChangePassword) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          error: "Please update your temporary password first.",
        },
        { status: 403 },
      ),
    };
  }

  return { ok: true, student };
}

export async function destroyStudentSession() {
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    isSecureCookieContext(),
  ]);

  cookieStore.set(STUDENT_COOKIE_NAME, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
