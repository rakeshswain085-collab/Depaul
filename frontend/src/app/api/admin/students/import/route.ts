import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireAdminAuthorization } from "@/lib/auth";
import {
  bulkCreateStudentLogins,
  type StudentCreateInput,
} from "@/lib/student-admin";
import {
  defaultStudentEmailDomainFromSettings,
  normalizeAcademicYear,
  normalizeStudentClassName,
  normalizeStudentEmailDomain,
} from "@/lib/student-credentials";
import { getWebsiteSettings } from "@/lib/website-settings";
import { getClientRequestMeta, logSecurityEvent } from "@/lib/security-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1500;

type ColumnMapping = {
  name?: number;
  email?: number;
  loginId?: number;
  idCardNumber?: number;
  className?: number;
  academicYear?: number;
  section?: number;
  rollNumber?: number;
  phone?: number;
  password?: number;
};

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function detectColumns(row: unknown[]): ColumnMapping {
  const mapping: ColumnMapping = {};

  row.forEach((raw, index) => {
    const h = normalizeHeader(raw);
    if (!h) return;

    if (
      mapping.name === undefined &&
      [
        "name",
        "studentname",
        "fullname",
        "pupilname",
        "student",
        "nameofstudent",
      ].includes(h)
    ) {
      mapping.name = index;
      return;
    }

    if (
      mapping.email === undefined &&
      ["email", "emailid", "studentemail", "mail", "emailaddress"].includes(h)
    ) {
      mapping.email = index;
      return;
    }

    if (
      mapping.loginId === undefined &&
      ["loginid", "userid", "username", "studentid"].includes(h)
    ) {
      mapping.loginId = index;
      return;
    }

    if (
      mapping.idCardNumber === undefined &&
      [
        "idcardnumber",
        "idcardno",
        "idcard",
        "idnumber",
        "idno",
        "cardno",
        "cardnumber",
        "admissionno",
        "admissionnumber",
        "regno",
        "registrationno",
      ].includes(h)
    ) {
      mapping.idCardNumber = index;
      return;
    }

    if (
      mapping.className === undefined &&
      ["class", "classname", "grade", "std", "standard"].includes(h)
    ) {
      mapping.className = index;
      return;
    }

    if (
      mapping.academicYear === undefined &&
      ["academicyear", "year", "session", "academicsession"].includes(h)
    ) {
      mapping.academicYear = index;
      return;
    }

    if (
      mapping.section === undefined &&
      ["section", "sec", "division"].includes(h)
    ) {
      mapping.section = index;
      return;
    }

    if (
      mapping.rollNumber === undefined &&
      ["rollnumber", "rollno", "roll", "slno"].includes(h)
    ) {
      mapping.rollNumber = index;
      return;
    }

    if (
      mapping.phone === undefined &&
      [
        "phone",
        "phonenumber",
        "mobile",
        "mobileno",
        "mobilenumber",
        "contact",
        "parentphone",
      ].includes(h)
    ) {
      mapping.phone = index;
      return;
    }

    if (
      mapping.password === undefined &&
      [
        "password",
        "temppassword",
        "temporarypassword",
        "passcode",
        "pass",
      ].includes(h)
    ) {
      mapping.password = index;
    }
  });

  return mapping;
}

function inferClassFromSheetName(sheetName: string): string {
  const cleaned = sheetName.trim();
  if (!cleaned || /^sheet\d*$/i.test(cleaned)) return "";
  return normalizeStudentClassName(cleaned);
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("students");
    if (!auth.ok) return auth.response;

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          error: "Choose an Excel (.xlsx / .xls) or CSV (.csv) file to upload.",
        },
        { status: 400 },
      );
    }

    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["xlsx", "xls", "csv"].includes(extension)) {
      return NextResponse.json(
        {
          success: false,
          error: "Only .xlsx, .xls, and .csv files are supported.",
        },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: "The uploaded file must be between 1 byte and 5 MB.",
        },
        { status: 400 },
      );
    }

    const fallbackClass = normalizeStudentClassName(
      formData.get("className") ?? "",
    );
    const fallbackYear = normalizeAcademicYear(
      formData.get("academicYear") ?? "",
    );
    const previewOnly = formData.get("previewOnly") === "true";
    const mustChangePassword = formData.get("mustChangePassword") !== "false";
    const passwordLength = Number(formData.get("passwordLength")) || 8;

    const settings = await getWebsiteSettings();
    const rawDomain = formData.get("emailDomain");
    const emailDomain =
      typeof rawDomain === "string" && rawDomain.trim()
        ? normalizeStudentEmailDomain(rawDomain)
        : defaultStudentEmailDomainFromSettings(settings.staffEmailDomain);

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: "buffer" });

    const parsedEntries: StudentCreateInput[] = [];
    const parseWarnings: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
      });

      if (rows.length === 0) continue;

      let headerRowIndex = -1;
      let columns: ColumnMapping = {};

      for (let r = 0; r < Math.min(rows.length, 15); r += 1) {
        const candidate = detectColumns(rows[r] ?? []);
        if (candidate.name !== undefined) {
          headerRowIndex = r;
          columns = candidate;
          break;
        }
      }

      if (headerRowIndex === -1) {
        // Fallback: if no header row detected, treat column 0 as Name, column 1 as ID Card (if present), column 2 as Email (if present) when first row looks like data.
        const firstRowText = cellText(rows[0]?.[0]);
        if (!firstRowText) continue;
        parseWarnings.push(
          `Worksheet "${sheetName}": No "Student Name" header detected; skipped. Include a "Name" or "Student Name" column header.`,
        );
        continue;
      }

      const sheetClassFallback = inferClassFromSheetName(sheetName) || fallbackClass;

      for (let r = headerRowIndex + 1; r < rows.length; r += 1) {
        const row = rows[r] ?? [];
        const hasAnyValue = row.some((cell) => cellText(cell) !== "");
        if (!hasAnyValue) continue;

        const name = columns.name !== undefined ? cellText(row[columns.name]) : "";
        const email = columns.email !== undefined ? cellText(row[columns.email]) : "";
        const loginId =
          columns.loginId !== undefined ? cellText(row[columns.loginId]) : "";
        const idCardNumber =
          columns.idCardNumber !== undefined
            ? cellText(row[columns.idCardNumber])
            : "";
        const rawClass =
          columns.className !== undefined ? cellText(row[columns.className]) : "";
        const rawYear =
          columns.academicYear !== undefined
            ? cellText(row[columns.academicYear])
            : "";
        const section =
          columns.section !== undefined ? cellText(row[columns.section]) : "";
        const rollNumber =
          columns.rollNumber !== undefined
            ? cellText(row[columns.rollNumber])
            : "";
        const phone =
          columns.phone !== undefined ? cellText(row[columns.phone]) : "";
        const password =
          columns.password !== undefined ? cellText(row[columns.password]) : "";

        const className = normalizeStudentClassName(rawClass) || sheetClassFallback;
        const academicYear = normalizeAcademicYear(rawYear) || fallbackYear;

        parsedEntries.push({
          name,
          email,
          loginId,
          idCardNumber,
          className,
          academicYear,
          section,
          rollNumber,
          phone,
          password,
          rowLabel: `${sheetName} row ${r + 1}`,
        });

        if (parsedEntries.length >= MAX_IMPORT_ROWS) {
          parseWarnings.push(
            `Stopped at ${MAX_IMPORT_ROWS} rows (maximum per upload).`,
          );
          break;
        }
      }

      if (parsedEntries.length >= MAX_IMPORT_ROWS) break;
    }

    if (parsedEntries.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error:
            parseWarnings[0] ||
            "No student rows found in the uploaded file. Make sure the sheet has a 'Student Name' (or 'Name') header column.",
          warnings: parseWarnings,
        },
        { status: 400 },
      );
    }

    if (previewOnly) {
      return NextResponse.json({
        success: true,
        previewOnly: true,
        totalRows: parsedEntries.length,
        previewRows: parsedEntries.slice(0, 100),
        warnings: parseWarnings,
        message: `Detected ${parsedEntries.length} student row(s) ready to generate logins.`,
      });
    }

    const result = await bulkCreateStudentLogins({
      entries: parsedEntries,
      emailDomain,
      passwordLength,
      mustChangePassword,
      createdBy: auth.admin.id,
    });

    if (result.created.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error:
            result.skippedErrors[0] ||
            "No student logins could be created from this Excel file.",
          skippedErrors: result.skippedErrors,
          warnings: parseWarnings,
        },
        { status: 400 },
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
      summary: `${auth.admin.name} imported ${result.created.length} student login(s) from "${file.name}"`,
      details: {
        fileName: file.name,
        createdCount: result.created.length,
        skippedCount: result.skippedErrors.length,
      },
      resolved: true,
    });

    return NextResponse.json(
      {
        success: true,
        importedCount: result.created.length,
        skippedCount: result.skippedErrors.length,
        skippedErrors: result.skippedErrors,
        warnings: parseWarnings,
        students: result.created,
        credentials: result.credentials,
        message: `Generated ${result.created.length} student email ID(s) & temporary password(s) from "${file.name}".${
          result.skippedErrors.length > 0
            ? ` ${result.skippedErrors.length} row(s) skipped.`
            : ""
        }`,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/admin/students/import failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Unable to process the uploaded Excel/CSV file.",
      },
      { status: 500 },
    );
  }
}
