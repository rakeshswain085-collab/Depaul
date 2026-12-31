import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import {
  invalidateAdminAuthCache,
  requireAdminAuthorization,
} from "@/lib/auth";
import { getClientRequestMeta, logSecurityEvent } from "@/lib/security-audit";
import {
  normalizePermissions,
  type AdminPermissionKey,
  type AdminRole,
} from "@/lib/admin-permissions";
import { getWebsiteSettings } from "@/lib/website-settings";
import {
  normalizeStaffEmailDomain,
  normalizeStaffIdPrefix,
} from "@/lib/website-settings-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminRow = {
  id: string;
  name: string;
  email: string;
  loginId: string | null;
  designation: string | null;
  role: AdminRole;
  permissions: unknown;
  isActive: boolean;
  mustChangePassword: boolean | null;
  passwordChangedAt: Date | string | null;
  lastLoginAt: Date | string | null;
  createdBy: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

const ADMIN_SELECT = `
  id,
  name,
  email,
  coalesce(login_id, '') as "loginId",
  coalesce(designation, '') as designation,
  role,
  coalesce(permissions, '[]'::jsonb) as permissions,
  is_active as "isActive",
  coalesce(must_change_password, false) as "mustChangePassword",
  password_changed_at as "passwordChangedAt",
  last_login_at as "lastLoginAt",
  coalesce(created_by, '') as "createdBy",
  created_at as "createdAt",
  updated_at as "updatedAt"
`;

function serializeAdmin(row: AdminRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    loginId: row.loginId ?? "",
    designation: row.designation ?? "",
    role: row.role,
    permissions: normalizePermissions(row.permissions),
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

function generateStrongTemporaryPassword(length = 10): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%&*";
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[randomInt(upper.length)],
    lower[randomInt(lower.length)],
    digits[randomInt(digits.length)],
    symbols[randomInt(symbols.length)],
  ];

  while (chars.length < length) {
    chars.push(all[randomInt(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

function generateLoginIdFromName(name: string, idPrefix = "SCH"): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 6)
    .toUpperCase();
  const slug = cleaned || "TEACH";
  const suffix = String(randomInt(100, 999));
  const cleanPrefix = normalizeStaffIdPrefix(idPrefix);
  return cleanPrefix ? `${cleanPrefix}-${slug}-${suffix}` : `${slug}-${suffix}`;
}

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function GET() {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const { rows } = await query<AdminRow>(
      `select ${ADMIN_SELECT}
       from admins
       order by
         case when role = 'superadmin' then 0 else 1 end,
         created_at desc`,
    );

    return NextResponse.json(
      {
        success: true,
        currentAdminId: auth.admin.id,
        admins: rows.map(serializeAdmin),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/admins failed:", error);
    return errorResponse("Unable to load admin accounts.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const designation =
      typeof body.designation === "string" ? body.designation.trim() : "";
    const rawRole = typeof body.role === "string" ? body.role.toLowerCase() : "";
    const role: AdminRole =
      rawRole === "superadmin" ? "superadmin" : "admin";
    const erpRole: string | null =
      rawRole === "accountant" || designation.toLowerCase() === "accountant"
        ? "Accountant"
        : rawRole === "principal" || designation.toLowerCase() === "principal"
          ? "Principal"
          : null;

    if (!name || name.length > 100) {
      return errorResponse("Enter a valid teacher or admin name (max 100 chars).");
    }

    const settings = await getWebsiteSettings();
    const effectivePrefix =
      typeof body.idPrefix === "string"
        ? normalizeStaffIdPrefix(body.idPrefix)
        : settings.staffIdPrefix;
    const effectiveDomain =
      typeof body.emailDomain === "string" && body.emailDomain.trim()
        ? normalizeStaffEmailDomain(body.emailDomain)
        : settings.staffEmailDomain;

    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(effectiveDomain)) {
      return errorResponse(
        "Email domain must be a valid domain (e.g. school.local or myinstitution.edu.in).",
      );
    }

    let loginId =
      typeof body.loginId === "string" ? body.loginId.trim().toUpperCase() : "";
    if (!loginId) {
      loginId = generateLoginIdFromName(name, effectivePrefix);
    }

    if (!/^[A-Z0-9._-]{3,40}$/.test(loginId)) {
      return errorResponse(
        "Login ID must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.",
      );
    }

    const rawEmail =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const email =
      rawEmail ||
      `${loginId.toLowerCase().replace(/[^a-z0-9._-]/g, "")}@${effectiveDomain}`;

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return errorResponse("Enter a valid email address.");
    }

    const requestedPasswordLength = Number(body.passwordLength);
    const passwordLength =
      Number.isFinite(requestedPasswordLength) &&
      requestedPasswordLength >= 6 &&
      requestedPasswordLength <= 24
        ? Math.floor(requestedPasswordLength)
        : 10;

    const requestedPassword =
      typeof body.password === "string" ? body.password.trim() : "";
    const temporaryPassword =
      requestedPassword || generateStrongTemporaryPassword(passwordLength);

    if (temporaryPassword.length < 6 || temporaryPassword.length > 128) {
      return errorResponse("Temporary password must be 6–128 characters.");
    }

    const mustChangePassword = body.mustChangePassword !== false;
    const permissions: AdminPermissionKey[] =
      role === "superadmin" ? [] : normalizePermissions(body.permissions);

    const existing = await query<{ id: string }>(
      `select id from admins
       where lower(email) = $1 or lower(coalesce(login_id, '')) = $2
       limit 1`,
      [email, loginId.toLowerCase()],
    );
    if (existing.rows.length > 0) {
      return errorResponse(
        "An account with this Email or Login ID already exists.",
        409,
      );
    }

    const passwordHash = await bcrypt.hash(temporaryPassword, 12);

    const { rows } = await query<AdminRow>(
      `insert into admins
        (name, email, login_id, designation, password_hash, role, erp_role, permissions, is_active, must_change_password, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, true, $9, $10)
       returning ${ADMIN_SELECT}`,
      [
        name,
        email,
        loginId,
        designation,
        passwordHash,
        role,
        erpRole,
        JSON.stringify(permissions),
        mustChangePassword,
        auth.admin.id,
      ],
    );

    const meta = getClientRequestMeta(request);
    await logSecurityEvent({
      eventType: "ADMIN_CREATED",
      severity: role === "superadmin" ? "warning" : "info",
      actor: auth.admin.loginId || auth.admin.email,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `${auth.admin.name} created ${role} account "${name}" (${loginId})`,
      resolved: true,
    });

    return NextResponse.json(
      {
        success: true,
        admin: serializeAdmin(rows[0]),
        credentials: {
          loginId,
          email,
          temporaryPassword,
          mustChangePassword,
        },
        message: `Account created for ${name}. Share the generated Login ID and temporary password.`,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/admin/admins failed:", error);
    return errorResponse("Unable to create admin account.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return errorResponse("Admin ID is required.");
    }

    const existingRes = await query<AdminRow>(
      `select ${ADMIN_SELECT} from admins where id = $1 limit 1`,
      [id],
    );
    const target = existingRes.rows[0];
    if (!target) {
      return errorResponse("Admin account not found.", 404);
    }

    if (body.action === "reset-password") {
      if (target.id === auth.admin.id) {
        return errorResponse(
          "Use the Change Password page to update your own Super Admin password.",
        );
      }

      const customPassword =
        typeof body.password === "string" ? body.password.trim() : "";
      const temporaryPassword =
        customPassword || generateStrongTemporaryPassword(10);

      if (temporaryPassword.length < 6 || temporaryPassword.length > 128) {
        return errorResponse("Password must be 6–128 characters.");
      }

      const passwordHash = await bcrypt.hash(temporaryPassword, 12);
      const mustChangePassword = body.mustChangePassword !== false;

      const { rows } = await query<AdminRow>(
        `update admins
         set password_hash = $1,
             must_change_password = $2,
             updated_at = now()
         where id = $3
         returning ${ADMIN_SELECT}`,
        [passwordHash, mustChangePassword, id],
      );
      invalidateAdminAuthCache(id);

      const meta = getClientRequestMeta(request);
      await logSecurityEvent({
        eventType: "ADMIN_PASSWORD_RESET",
        severity: "warning",
        actor: auth.admin.loginId || auth.admin.email,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `${auth.admin.name} reset temporary password for "${target.name}"`,
        resolved: true,
      });

      return NextResponse.json({
        success: true,
        admin: serializeAdmin(rows[0]),
        credentials: {
          loginId: rows[0].loginId || rows[0].email,
          email: rows[0].email,
          temporaryPassword,
          mustChangePassword,
        },
        message: `New temporary password generated for ${target.name}. They will be prompted to change it on next login.`,
      });
    }

    const name =
      typeof body.name === "string" ? body.name.trim() : target.name;
    const designation =
      typeof body.designation === "string"
        ? body.designation.trim()
        : target.designation ?? "";
    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : target.email;
    const loginId =
      typeof body.loginId === "string"
        ? body.loginId.trim().toUpperCase()
        : (target.loginId ?? "").toUpperCase();

    if (!name || name.length > 100) {
      return errorResponse("Enter a valid name.");
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorResponse("Enter a valid email address.");
    }
    if (loginId && !/^[A-Z0-9._-]{3,40}$/.test(loginId)) {
      return errorResponse(
        "Login ID must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.",
      );
    }

    const duplicateRes = await query<{ id: string }>(
      `select id from admins
       where id <> $1
         and (lower(email) = $2 or ($3 <> '' and lower(coalesce(login_id, '')) = $3))
       limit 1`,
      [id, email, loginId.toLowerCase()],
    );
    if (duplicateRes.rows.length > 0) {
      return errorResponse("Another account already uses this Email or Login ID.", 409);
    }

    let role: AdminRole = target.role;
    if (body.role === "superadmin" || body.role === "admin") {
      if (target.id === auth.admin.id && body.role !== "superadmin") {
        return errorResponse("You cannot remove your own Super Admin role.");
      }
      role = body.role;
    }

    let isActive =
      typeof body.isActive === "boolean" ? body.isActive : target.isActive;
    if (target.id === auth.admin.id && !isActive) {
      isActive = true;
      return errorResponse("You cannot disable your own active Super Admin account.");
    }

    const permissions =
      role === "superadmin"
        ? []
        : body.permissions !== undefined
          ? normalizePermissions(body.permissions)
          : normalizePermissions(target.permissions);

    const { rows } = await query<AdminRow>(
      `update admins
       set name = $1,
           designation = $2,
           email = $3,
           login_id = nullif($4, ''),
           role = $5,
           permissions = $6::jsonb,
           is_active = $7,
           updated_at = now()
       where id = $8
       returning ${ADMIN_SELECT}`,
      [
        name,
        designation,
        email,
        loginId,
        role,
        JSON.stringify(permissions),
        isActive,
        id,
      ],
    );
    invalidateAdminAuthCache(id);

    const meta = getClientRequestMeta(request);
    await logSecurityEvent({
      eventType: "ADMIN_UPDATED",
      severity: !isActive || role !== target.role ? "warning" : "info",
      actor: auth.admin.loginId || auth.admin.email,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `${auth.admin.name} updated account "${name}" (${role}, ${isActive ? "Active" : "Locked"})`,
      resolved: true,
    });

    return NextResponse.json({
      success: true,
      admin: serializeAdmin(rows[0]),
      message: `Updated account & permissions for ${name}.`,
    });
  } catch (error) {
    console.error("PATCH /api/admin/admins failed:", error);
    return errorResponse("Unable to update admin account.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const id = request.nextUrl.searchParams.get("id")?.trim() || "";
    if (!id) return errorResponse("Admin ID is required.");
    if (id === auth.admin.id) {
      return errorResponse("You cannot delete your own Super Admin account.");
    }

    const { rowCount } = await query("delete from admins where id = $1", [id]);
    if (!rowCount) {
      return errorResponse("Admin account not found.", 404);
    }
    invalidateAdminAuthCache(id);

    const meta = getClientRequestMeta(request);
    await logSecurityEvent({
      eventType: "ADMIN_DELETED",
      severity: "warning",
      actor: auth.admin.loginId || auth.admin.email,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary: `${auth.admin.name} deleted admin account (${id})`,
      resolved: true,
    });

    return NextResponse.json({
      success: true,
      message: "Admin account removed.",
    });
  } catch (error) {
    console.error("DELETE /api/admin/admins failed:", error);
    return errorResponse("Unable to delete admin account.", 500);
  }
}
