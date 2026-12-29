import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import { requireAdminAuthorization } from "@/lib/auth";
import { invalidateStudentAuthCache, ensureStudentPortalSchema } from "@/lib/student-auth";
import {
  bulkCreateStudentLogins,
  listStudentsForAdmin,
  serializeStudent,
  STUDENT_SELECT_FIELDS,
  type GeneratedStudentCredential,
  type StudentCreateInput,
  type StudentRow,
} from "@/lib/student-admin";
import {
  defaultStudentEmailDomainFromSettings,
  generateStudentTemporaryPassword,
  normalizeAcademicYear,
  normalizeStudentClassName,
  normalizeStudentEmailDomain,
} from "@/lib/student-credentials";
import { getWebsiteSettings } from "@/lib/website-settings";
import { getClientRequestMeta, logSecurityEvent } from "@/lib/security-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("students");
    if (!auth.ok) return auth.response;

    const params = request.nextUrl.searchParams;
    const students = await listStudentsForAdmin({
      academicYear: params.get("academicYear") ?? "",
      className: params.get("className") ?? "",
      search: params.get("search") ?? "",
      status: params.get("status") ?? "all",
    });

    return NextResponse.json(
      { success: true, students },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/students failed:", error);
    return errorResponse("Unable to load student accounts.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("students");
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const settings = await getWebsiteSettings();
    const defaultDomain = defaultStudentEmailDomainFromSettings(
      settings.staffEmailDomain,
    );
    const emailDomain =
      typeof body.emailDomain === "string" && body.emailDomain.trim()
        ? normalizeStudentEmailDomain(body.emailDomain)
        : defaultDomain;

    const passwordLength = Number(body.passwordLength) || 8;
    const mustChangePassword = body.mustChangePassword !== false;
    const fallbackClassName =
      typeof body.className === "string"
        ? normalizeStudentClassName(body.className)
        : "";
    const fallbackAcademicYear =
      typeof body.academicYear === "string"
        ? normalizeAcademicYear(body.academicYear)
        : "";

    let entries: StudentCreateInput[] = [];

    if (Array.isArray(body.students)) {
      if (body.students.length === 0) {
        return errorResponse("Add at least one student to generate logins.");
      }
      if (body.students.length > 1000) {
        return errorResponse("Maximum 1000 students can be generated at once.");
      }
      entries = body.students.map((raw: Record<string, unknown>, idx: number) => ({
        name: typeof raw?.name === "string" ? raw.name : "",
        email: typeof raw?.email === "string" ? raw.email : "",
        loginId: typeof raw?.loginId === "string" ? raw.loginId : "",
        idCardNumber:
          typeof raw?.idCardNumber === "string" ? raw.idCardNumber : "",
        className:
          typeof raw?.className === "string" && raw.className.trim()
            ? raw.className
            : fallbackClassName,
        academicYear:
          typeof raw?.academicYear === "string" && raw.academicYear.trim()
            ? raw.academicYear
            : fallbackAcademicYear,
        section: typeof raw?.section === "string" ? raw.section : "",
        rollNumber: typeof raw?.rollNumber === "string" ? raw.rollNumber : "",
        phone: typeof raw?.phone === "string" ? raw.phone : "",
        password: typeof raw?.password === "string" ? raw.password : "",
        rowLabel: `Row ${idx + 1}`,
      }));
    } else {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return errorResponse("Student name is required.");
      }
      if (!fallbackClassName) {
        return errorResponse("Select a class.");
      }
      if (!fallbackAcademicYear) {
        return errorResponse("Select an academic year.");
      }
      entries = [
        {
          name,
          email: typeof body.email === "string" ? body.email : "",
          loginId: typeof body.loginId === "string" ? body.loginId : "",
          idCardNumber:
            typeof body.idCardNumber === "string" ? body.idCardNumber : "",
          className: fallbackClassName,
          academicYear: fallbackAcademicYear,
          section: typeof body.section === "string" ? body.section : "",
          rollNumber: typeof body.rollNumber === "string" ? body.rollNumber : "",
          phone: typeof body.phone === "string" ? body.phone : "",
          password: typeof body.password === "string" ? body.password : "",
          rowLabel: name,
        },
      ];
    }

    const result = await bulkCreateStudentLogins({
      entries,
      emailDomain,
      passwordLength,
      mustChangePassword,
      createdBy: auth.admin.id,
    });

    if (result.created.length === 0) {
      return errorResponse(
        result.skippedErrors[0] ||
          "No student logins could be created. Check for duplicates or missing fields.",
        400,
      );
    }

    const meta = getClientRequestMeta(request);
    await logSecurityEvent({
      eventType: "STUDENT_LOGINS_GENERATED",
      severity: "info",
      actor: auth.admin.loginId || auth.admin.email,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `${auth.admin.name} generated ${result.created.length} student login(s)`,
      details: {
        count: result.created.length,
        skippedCount: result.skippedErrors.length,
      },
      resolved: true,
    });

    return NextResponse.json(
      {
        success: true,
        students: result.created,
        credentials: result.credentials,
        createdCount: result.created.length,
        skippedCount: result.skippedErrors.length,
        skippedErrors: result.skippedErrors,
        message:
          result.created.length === 1
            ? `Generated login for ${result.created[0].name}.`
            : `Generated ${result.created.length} student login(s) in one click.${
                result.skippedErrors.length > 0
                  ? ` ${result.skippedErrors.length} row(s) skipped.`
                  : ""
              }`,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/admin/students failed:", error);
    return errorResponse("Unable to generate student logins.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("students");
    if (!auth.ok) return auth.response;

    await ensureStudentPortalSchema();
    const body = await request.json();
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "bulk-reset-password") {
      const ids = Array.isArray(body.ids)
        ? body.ids.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
        : [];
      if (ids.length === 0) {
        return errorResponse("Select at least one student.");
      }
      if (ids.length > 500) {
        return errorResponse("Maximum 500 student passwords can be reset at once.");
      }

      const passwordLength = Number(body.passwordLength) || 8;
      const mustChangePassword = body.mustChangePassword !== false;

      const existingRes = await query<StudentRow>(
        `select ${STUDENT_SELECT_FIELDS} from students where id = any($1::text[])`,
        [ids],
      );
      if (existingRes.rows.length === 0) {
        return errorResponse("No matching student accounts found.", 404);
      }

      const targets = existingRes.rows;
      const plainPasswords = targets.map(() =>
        generateStudentTemporaryPassword(passwordLength),
      );
      const hashes: string[] = new Array(targets.length);
      for (let start = 0; start < targets.length; start += 10) {
        const chunk = plainPasswords.slice(start, start + 10);
        const chunkHashes = await Promise.all(
          chunk.map((pw) => bcrypt.hash(pw, 10)),
        );
        for (let j = 0; j < chunkHashes.length; j += 1) {
          hashes[start + j] = chunkHashes[j];
        }
      }

      const { rows } = await query<StudentRow>(
        `update students s
         set password_hash = u.password_hash,
             must_change_password = $3::boolean,
             session_valid_after = now(),
             updated_at = now()
         from unnest($1::text[], $2::text[]) as u(target_id, password_hash)
         where s.id = u.target_id
         returning ${STUDENT_SELECT_FIELDS}`,
        [targets.map((t) => t.id), hashes, mustChangePassword],
      );

      for (const id of ids) {
        invalidateStudentAuthCache(id);
      }

      const pwMap = new Map(
        targets.map((t, index) => [t.id, plainPasswords[index]]),
      );

      const updatedStudents = rows.map(serializeStudent);
      const credentials: GeneratedStudentCredential[] = updatedStudents.map(
        (student) => ({
          id: student.id,
          name: student.name,
          email: student.email,
          loginId: student.loginId,
          idCardNumber: student.idCardNumber,
          className: student.className,
          academicYear: student.academicYear,
          section: student.section,
          rollNumber: student.rollNumber,
          temporaryPassword: pwMap.get(student.id) ?? "",
          mustChangePassword: student.mustChangePassword,
        }),
      );

      return NextResponse.json({
        success: true,
        students: updatedStudents,
        credentials,
        message: `Generated new temporary passwords for ${updatedStudents.length} student(s).`,
      });
    }

    if (action === "bulk-toggle-active") {
      const ids = Array.isArray(body.ids)
        ? body.ids.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
        : [];
      const isActive = body.isActive === true;
      if (ids.length === 0) {
        return errorResponse("Select at least one student.");
      }

      const { rows } = await query<StudentRow>(
        `update students
         set is_active = $2,
             session_valid_after = case when $2 = false then now() else session_valid_after end,
             updated_at = now()
         where id = any($1::text[])
         returning ${STUDENT_SELECT_FIELDS}`,
        [ids, isActive],
      );
      for (const id of ids) invalidateStudentAuthCache(id);

      return NextResponse.json({
        success: true,
        students: rows.map(serializeStudent),
        message: `${rows.length} student account(s) ${isActive ? "activated" : "locked"}.`,
      });
    }

    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return errorResponse("Student ID is required.");
    }

    const existingRes = await query<StudentRow>(
      `select ${STUDENT_SELECT_FIELDS} from students where id = $1 limit 1`,
      [id],
    );
    const target = existingRes.rows[0];
    if (!target) {
      return errorResponse("Student account not found.", 404);
    }

    if (action === "reset-password") {
      const customPassword =
        typeof body.password === "string" ? body.password.trim() : "";
      const temporaryPassword =
        customPassword || generateStudentTemporaryPassword(8);
      if (temporaryPassword.length < 6 || temporaryPassword.length > 128) {
        return errorResponse("Password must be 6–128 characters.");
      }
      const passwordHash = await bcrypt.hash(temporaryPassword, 10);
      const mustChangePassword = body.mustChangePassword !== false;

      const { rows } = await query<StudentRow>(
        `update students
         set password_hash = $1,
             must_change_password = $2,
             session_valid_after = now(),
             updated_at = now()
         where id = $3
         returning ${STUDENT_SELECT_FIELDS}`,
        [passwordHash, mustChangePassword, id],
      );
      invalidateStudentAuthCache(id);

      const student = serializeStudent(rows[0]);
      const credential: GeneratedStudentCredential = {
        id: student.id,
        name: student.name,
        email: student.email,
        loginId: student.loginId,
        idCardNumber: student.idCardNumber,
        className: student.className,
        academicYear: student.academicYear,
        section: student.section,
        rollNumber: student.rollNumber,
        temporaryPassword,
        mustChangePassword,
      };

      return NextResponse.json({
        success: true,
        student,
        credentials: [credential],
        message: `Generated a new temporary password for ${student.name}.`,
      });
    }

    const name =
      typeof body.name === "string" ? body.name.trim() : target.name;
    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : target.email;
    const loginId =
      typeof body.loginId === "string"
        ? body.loginId.trim().toUpperCase()
        : target.loginId;
    const idCardNumber =
      typeof body.idCardNumber === "string"
        ? body.idCardNumber.trim().slice(0, 60)
        : target.idCardNumber;
    const className =
      typeof body.className === "string"
        ? normalizeStudentClassName(body.className)
        : target.className;
    const academicYear =
      typeof body.academicYear === "string"
        ? normalizeAcademicYear(body.academicYear)
        : target.academicYear;
    const section =
      typeof body.section === "string"
        ? body.section.trim().slice(0, 20)
        : target.section;
    const rollNumber =
      typeof body.rollNumber === "string"
        ? body.rollNumber.trim().slice(0, 40)
        : target.rollNumber;
    const phone =
      typeof body.phone === "string"
        ? body.phone.trim().slice(0, 30)
        : target.phone;
    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : target.isActive;

    if (!name || name.length > 120) {
      return errorResponse("Enter a valid student name.");
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorResponse("Enter a valid email address.");
    }
    if (!loginId || !/^[A-Z0-9._-]{3,50}$/.test(loginId)) {
      return errorResponse(
        "Login ID must be 3–50 characters using letters, numbers, dots, underscores, or hyphens.",
      );
    }
    if (!className || !academicYear) {
      return errorResponse("Class and academic year are required.");
    }

    const duplicateRes = await query<{ id: string }>(
      `select id from students
       where id <> $1
         and (
           lower(email) = $2
           or lower(login_id) = $3
           or ($4 <> '' and lower(coalesce(id_card_number, '')) = $4)
         )
       limit 1`,
      [id, email, loginId.toLowerCase(), idCardNumber.toLowerCase()],
    );
    if (duplicateRes.rows.length > 0) {
      return errorResponse(
        "Another student already uses this Email, Login ID, or ID Card Number.",
        409,
      );
    }

    const { rows } = await query<StudentRow>(
      `update students
       set name = $1,
           email = $2,
           login_id = $3,
           id_card_number = $4,
           class_name = $5,
           academic_year = $6,
           section = $7,
           roll_number = $8,
           phone = $9,
           is_active = $10,
           session_valid_after = case when $10 = false then now() else session_valid_after end,
           updated_at = now()
       where id = $11
       returning ${STUDENT_SELECT_FIELDS}`,
      [
        name,
        email,
        loginId,
        idCardNumber,
        className,
        academicYear,
        section,
        rollNumber,
        phone,
        isActive,
        id,
      ],
    );
    invalidateStudentAuthCache(id);

    return NextResponse.json({
      success: true,
      student: serializeStudent(rows[0]),
      message: `Updated student details for ${name}.`,
    });
  } catch (error) {
    console.error("PATCH /api/admin/students failed:", error);
    return errorResponse("Unable to update student account.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("students");
    if (!auth.ok) return auth.response;

    await ensureStudentPortalSchema();

    const singleId = request.nextUrl.searchParams.get("id")?.trim() || "";
    let ids: string[] = singleId ? [singleId] : [];

    if (ids.length === 0) {
      try {
        const body = await request.json();
        if (Array.isArray(body?.ids)) {
          ids = body.ids.filter(
            (item: unknown): item is string =>
              typeof item === "string" && item.trim().length > 0,
          );
        }
      } catch {
        // Ignore empty body
      }
    }

    if (ids.length === 0) {
      return errorResponse("Provide a student ID or list of IDs to delete.");
    }

    const { rowCount } = await query(
      "delete from students where id = any($1::text[])",
      [ids],
    );
    for (const id of ids) invalidateStudentAuthCache(id);

    if (!rowCount) {
      return errorResponse("No matching student account was found.", 404);
    }

    return NextResponse.json({
      success: true,
      deletedCount: rowCount,
      message:
        rowCount === 1
          ? "Student account removed."
          : `${rowCount} student accounts removed.`,
    });
  } catch (error) {
    console.error("DELETE /api/admin/students failed:", error);
    return errorResponse("Unable to delete student account.", 500);
  }
}
