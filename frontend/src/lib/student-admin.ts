import "server-only";

import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import {
  ensureStudentPortalSchema,
  invalidateStudentAuthCache,
} from "@/lib/student-auth";
import {
  generateStudentTemporaryPassword,
  generateUniqueStudentIdentity,
  normalizeAcademicYear,
  normalizeStudentClassName,
  normalizeStudentEmailDomain,
} from "@/lib/student-credentials";

export type StudentRow = {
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
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: Date | string | null;
  lastLoginAt: Date | string | null;
  createdBy: string;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export type StudentRecord = {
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
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type GeneratedStudentCredential = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  idCardNumber: string;
  className: string;
  academicYear: string;
  section: string;
  rollNumber: string;
  temporaryPassword: string;
  mustChangePassword: boolean;
};

export type StudentCreateInput = {
  name: string;
  email?: string;
  loginId?: string;
  idCardNumber?: string;
  className: string;
  academicYear: string;
  section?: string;
  rollNumber?: string;
  phone?: string;
  password?: string;
  rowLabel?: string;
};

export const STUDENT_SELECT_FIELDS = `
  id,
  name,
  email,
  login_id as "loginId",
  coalesce(id_card_number, '') as "idCardNumber",
  class_name as "className",
  academic_year as "academicYear",
  coalesce(section, '') as section,
  coalesce(roll_number, '') as "rollNumber",
  coalesce(phone, '') as phone,
  is_active as "isActive",
  coalesce(must_change_password, true) as "mustChangePassword",
  password_changed_at as "passwordChangedAt",
  last_login_at as "lastLoginAt",
  coalesce(created_by, '') as "createdBy",
  created_at as "createdAt",
  updated_at as "updatedAt"
`;

export function serializeStudent(row: StudentRow): StudentRecord {
  return {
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
    isActive: row.isActive,
    mustChangePassword: Boolean(row.mustChangePassword),
    passwordChangedAt: row.passwordChangedAt
      ? new Date(row.passwordChangedAt).toISOString()
      : null,
    lastLoginAt: row.lastLoginAt
      ? new Date(row.lastLoginAt).toISOString()
      : null,
    createdBy: row.createdBy ?? "",
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export async function listStudentsForAdmin(filters?: {
  academicYear?: string;
  className?: string;
  search?: string;
  status?: string;
}): Promise<StudentRecord[]> {
  await ensureStudentPortalSchema();
  const academicYear = filters?.academicYear?.trim() || "";
  const className = filters?.className?.trim() || "";
  const search = filters?.search?.trim() || "";
  const status = filters?.status?.trim() || "all";

  const { rows } = await query<StudentRow>(
    `select ${STUDENT_SELECT_FIELDS}
     from students
     where ($1 = '' or academic_year = $1)
       and ($2 = '' or class_name = $2)
       and (
         $3 = '' or
         concat_ws(' ', name, email, login_id, id_card_number, roll_number, section, phone) ilike '%' || $3 || '%'
       )
       and (
         $4 = 'all'
         or ($4 = 'active' and is_active = true)
         or ($4 = 'locked' and is_active = false)
         or ($4 = 'temp_password' and must_change_password = true)
       )
     order by academic_year desc, class_name, name, created_at desc
     limit 1500`,
    [academicYear, className, search, status],
  );

  return rows.map(serializeStudent);
}

export async function bulkCreateStudentLogins(params: {
  entries: StudentCreateInput[];
  emailDomain: string;
  passwordLength?: number;
  mustChangePassword?: boolean;
  createdBy: string;
}): Promise<{
  created: StudentRecord[];
  credentials: GeneratedStudentCredential[];
  skippedErrors: string[];
}> {
  await ensureStudentPortalSchema();

  const domain = normalizeStudentEmailDomain(params.emailDomain);
  const passwordLength =
    typeof params.passwordLength === "number" &&
    params.passwordLength >= 6 &&
    params.passwordLength <= 20
      ? Math.floor(params.passwordLength)
      : 8;
  const mustChangePassword = params.mustChangePassword !== false;

  const existingRes = await query<{
    email: string;
    loginId: string;
    idCardNumber: string;
  }>(
    `select lower(email) as email,
            lower(login_id) as "loginId",
            lower(coalesce(id_card_number, '')) as "idCardNumber"
     from students`,
  );

  const takenEmails = new Set<string>();
  const takenLoginIds = new Set<string>();
  const takenIdCards = new Set<string>();

  for (const row of existingRes.rows) {
    if (row.email) takenEmails.add(row.email);
    if (row.loginId) takenLoginIds.add(row.loginId);
    if (row.idCardNumber) takenIdCards.add(row.idCardNumber);
  }

  const prepared: Array<{
    name: string;
    email: string;
    loginId: string;
    idCardNumber: string;
    className: string;
    academicYear: string;
    section: string;
    rollNumber: string;
    phone: string;
    temporaryPassword: string;
  }> = [];

  const skippedErrors: string[] = [];

  for (let i = 0; i < params.entries.length; i += 1) {
    const raw = params.entries[i];
    const label = raw.rowLabel || `Row ${i + 1}`;
    const name = raw.name.trim().slice(0, 120);
    const className = normalizeStudentClassName(raw.className);
    const academicYear = normalizeAcademicYear(raw.academicYear);
    const idCardNumber = (raw.idCardNumber ?? "").trim().slice(0, 60);
    const section = (raw.section ?? "").trim().slice(0, 20);
    const rollNumber = (raw.rollNumber ?? "").trim().slice(0, 40);
    const phone = (raw.phone ?? "").trim().slice(0, 30);
    const requestedEmail = (raw.email ?? "").trim().toLowerCase();
    const requestedLoginId = (raw.loginId ?? "").trim().toUpperCase();
    const requestedPassword = (raw.password ?? "").trim();

    if (!name) {
      skippedErrors.push(`${label}: Student name is required.`);
      continue;
    }
    if (!className) {
      skippedErrors.push(`${label} (${name}): Class is required.`);
      continue;
    }
    if (!academicYear) {
      skippedErrors.push(`${label} (${name}): Academic year is required.`);
      continue;
    }
    if (
      requestedEmail &&
      (requestedEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedEmail))
    ) {
      skippedErrors.push(
        `${label} (${name}): Invalid email "${requestedEmail}".`,
      );
      continue;
    }
    if (requestedEmail && takenEmails.has(requestedEmail)) {
      skippedErrors.push(
        `${label} (${name}): Email "${requestedEmail}" already exists.`,
      );
      continue;
    }
    if (requestedLoginId) {
      if (!/^[A-Z0-9._-]{3,50}$/.test(requestedLoginId)) {
        skippedErrors.push(
          `${label} (${name}): Login ID "${requestedLoginId}" must be 3–50 alphanumeric/dot/underscore/hyphen characters.`,
        );
        continue;
      }
      if (takenLoginIds.has(requestedLoginId.toLowerCase())) {
        skippedErrors.push(
          `${label} (${name}): Login ID "${requestedLoginId}" already exists.`,
        );
        continue;
      }
    }
    if (idCardNumber && takenIdCards.has(idCardNumber.toLowerCase())) {
      skippedErrors.push(
        `${label} (${name}): ID Card Number "${idCardNumber}" is already assigned to another student.`,
      );
      continue;
    }
    if (
      requestedPassword &&
      (requestedPassword.length < 6 || requestedPassword.length > 128)
    ) {
      skippedErrors.push(
        `${label} (${name}): Temporary password must be 6–128 characters.`,
      );
      continue;
    }

    const { email, loginId } = generateUniqueStudentIdentity({
      name,
      className,
      academicYear,
      idCardNumber,
      rollNumber,
      requestedEmail: requestedEmail || undefined,
      requestedLoginId: requestedLoginId || undefined,
      emailDomain: domain,
      takenEmails,
      takenLoginIds,
    });

    if (idCardNumber) {
      takenIdCards.add(idCardNumber.toLowerCase());
    }

    const temporaryPassword =
      requestedPassword || generateStudentTemporaryPassword(passwordLength);

    prepared.push({
      name,
      email,
      loginId,
      idCardNumber,
      className,
      academicYear,
      section,
      rollNumber,
      phone,
      temporaryPassword,
    });
  }

  if (prepared.length === 0) {
    return { created: [], credentials: [], skippedErrors };
  }

  // Hash passwords in parallel batches of 10 so large Excel imports finish fast on serverless.
  const passwordHashes: string[] = new Array(prepared.length);
  const batchSize = 10;
  for (let start = 0; start < prepared.length; start += batchSize) {
    const slice = prepared.slice(start, start + batchSize);
    const hashes = await Promise.all(
      slice.map((item) => bcrypt.hash(item.temporaryPassword, 10)),
    );
    for (let j = 0; j < hashes.length; j += 1) {
      passwordHashes[start + j] = hashes[j];
    }
  }

  const { rows } = await query<StudentRow>(
    `insert into students (
       name, email, login_id, id_card_number, class_name, academic_year,
       section, roll_number, phone, password_hash, is_active,
       must_change_password, created_by
     )
     select
       t.name,
       t.email,
       t.login_id,
       t.id_card_number,
       t.class_name,
       t.academic_year,
       t.section,
       t.roll_number,
       t.phone,
       t.password_hash,
       true,
       $10::boolean,
       $11::text
     from unnest(
       $1::text[],
       $2::text[],
       $3::text[],
       $4::text[],
       $5::text[],
       $6::text[],
       $7::text[],
       $8::text[],
       $9::text[],
       $12::text[]
     ) as t(name, email, login_id, id_card_number, class_name, academic_year, section, roll_number, phone, password_hash)
     returning ${STUDENT_SELECT_FIELDS}`,
    [
      prepared.map((p) => p.name),
      prepared.map((p) => p.email),
      prepared.map((p) => p.loginId),
      prepared.map((p) => p.idCardNumber),
      prepared.map((p) => p.className),
      prepared.map((p) => p.academicYear),
      prepared.map((p) => p.section),
      prepared.map((p) => p.rollNumber),
      prepared.map((p) => p.phone),
      mustChangePassword,
      params.createdBy,
      passwordHashes,
    ],
  );

  invalidateStudentAuthCache();

  const created = rows.map(serializeStudent);
  const passwordByLoginId = new Map(
    prepared.map((p) => [p.loginId.toLowerCase(), p.temporaryPassword]),
  );

  const credentials: GeneratedStudentCredential[] = created.map((student) => ({
    id: student.id,
    name: student.name,
    email: student.email,
    loginId: student.loginId,
    idCardNumber: student.idCardNumber,
    className: student.className,
    academicYear: student.academicYear,
    section: student.section,
    rollNumber: student.rollNumber,
    temporaryPassword:
      passwordByLoginId.get(student.loginId.toLowerCase()) ?? "",
    mustChangePassword: student.mustChangePassword,
  }));

  return { created, credentials, skippedErrors };
}
