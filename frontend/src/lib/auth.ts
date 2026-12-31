import { NextResponse } from "next/server";
import {
  hasAdminPermission,
  normalizePermissions,
  ADMIN_PERMISSION_KEYS,
  type AdminPermissionKey,
} from "@/lib/admin-permissions";
import { preErpLogin } from "@/lib/pre-erp";
import { createHmac } from "node:crypto";
import "server-only";

import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { query } from "@/lib/database";

const COOKIE_NAME = "depaul_admin_session";
const SESSION_DURATION = 60 * 60 * 8;

function getSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters.");
  }

  return new TextEncoder().encode(secret);
}

function binding(hash: string) {
  return createHmac("sha256", getSecret())
    .update("local-session:" + hash)
    .digest("hex");
}
export async function createAdminSession(
  adminId: string,
  mfa: boolean,
  step: number,
  hash: string,
  legacy = false,
) {
  const sid = crypto.randomUUID();
  if (!legacy) {
    const result = await query(
      "with accepted as (update admins set otp_step=greatest(otp_step,$4) where id=$1 and password_hash=$5 and is_active and not suspended and ($4=-1 or otp_step<$4) returning id), issued as (insert into erp_sessions(id,actor,expires,mfa) select $2,id,now()+interval '8 hours',$3 from accepted returning actor) insert into erp_log(actor,event) select actor,'login' from issued",
      [adminId, sid, mfa, step, hash],
    );
    if (!result.rowCount) throw Error("Session denied");
  }
  const token = await new SignJWT({
    sub: adminId,
    sid,
    ...(legacy ? { localBinding: binding(hash) } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION}s`)
    .sign(getSecret());

  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION,
  });
}

type CachedAdminRecord = {
  value: {
    id: string;
    name: string;
    email: string;
    role: "admin" | "superadmin";
    sid: string;
    legacy: boolean;
    loginId: string;
    designation: string;
    mustChangePassword: boolean;
    permissions: AdminPermissionKey[];
    erp_role: string | null;
    grants: string[];
    flags: string[];
    mfa: boolean;
  };
  expiresAt: number;
};

declare global {
  // eslint-disable-next-line no-var
  var __depaulAdminAuthCache: Map<string, CachedAdminRecord> | undefined;
}

const AUTH_CACHE_TTL_MS = 30_000;

function getAuthCache() {
  if (!globalThis.__depaulAdminAuthCache) {
    globalThis.__depaulAdminAuthCache = new Map();
  }
  return globalThis.__depaulAdminAuthCache;
}

export async function getCurrentAdmin(workspace = false, allowPasswordChange = false) {
  const cookieStore = await cookies();
  const h = await headers();
  if (
    h.get("sec-fetch-site") === "cross-site" ||
    (h.get("origin") && new URL(h.get("origin")!).host !== h.get("host"))
  )
    return null;
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());

    if (!payload.sub || typeof payload.sid !== "string") return null;

    const cacheKey = `${payload.sub}:${payload.sid}:${workspace ? 1 : 0}:${allowPasswordChange ? 1 : 0}`;
    const cache = getAuthCache();
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    if (payload.localBinding) {
      if (workspace || !(await preErpLogin())) return null;
      const {
        rows: [row],
      } = await query<{
        id: string;
        name: string;
        email: string;
        role: "admin" | "superadmin";
        password_hash: string;
      }>(
        "select id,name,email,role,password_hash from public.admins where id=$1 and is_active",
        [payload.sub],
      );
      if (!row || payload.localBinding !== binding(row.password_hash))
        return null;
      const resolved = {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        sid: payload.sid,
        legacy: true,
        loginId: row.email,
        designation: "",
        mustChangePassword: false,
        permissions: sitePermissions(row.role),
        erp_role: null,
        grants: [] as string[],
        flags: [] as string[],
        mfa: false,
      };
      if (cache.size > 100) cache.clear();
      cache.set(cacheKey, { value: resolved, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
      return resolved;
    }
    const result = await query<{
      id: string;
      name: string;
      email: string;
      erp_role: string | null;
      grants: string[];
      flags: string[];
      mfa: boolean;
      must_change_password: boolean;
      role: "admin" | "superadmin";
      login_id: string | null;
      designation: string | null;
      stored_permissions: unknown;
    }>(
      "select a.id,name,email,role,erp_role,grants,mfa,flags,coalesce((to_jsonb(a)->>'must_change_password')::boolean,false) must_change_password, nullif(to_jsonb(a)->>'login_id','') login_id, coalesce(to_jsonb(a)->>'designation','') designation, coalesce(to_jsonb(a)->'permissions','[]'::jsonb) stored_permissions from admins a join erp_sessions s on s.actor=a.id cross join erp_control where a.id=$1 and s.id=$2 and revoked is null and expires>now() and is_active and not suspended and not exists(select from erp_staff where account=a.id and not active)",
      [payload.sub, payload.sid],
    );
    const admin = result.rows[0];

    if (
      !admin ||
      (admin.must_change_password && !allowPasswordChange) ||
      (!workspace &&
        (admin.erp_role ||
          admin.flags.some((f) =>
            ["sensitive", "writes", "readonly", "uploads"].includes(f),
          )))
    )
      return null;

    const normalizedStored = normalizePermissions(admin.stored_permissions);
    const effectivePermissions =
      admin.role === "superadmin"
        ? sitePermissions("superadmin")
        : normalizedStored.length > 0
          ? normalizedStored
          : admin.erp_role === "Accountant"
            ? (["accountant"] as AdminPermissionKey[])
            : admin.erp_role === "Principal"
              ? (["principal"] as AdminPermissionKey[])
              : sitePermissions(admin.role);

    const resolved = {
      ...admin,
      legacy: false,
      loginId: admin.login_id || admin.email,
      designation: admin.designation || "",
      mustChangePassword: admin.must_change_password,
      permissions: effectivePermissions,
      sid: payload.sid,
      name: admin.name,
      email: admin.email,
      role: admin.role,
    };
    if (cache.size > 100) cache.clear();
    cache.set(cacheKey, { value: resolved, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
    return resolved;
  } catch {
    return null;
  }
}

export async function destroyAdminSession() {
  const cookieStore = await cookies();

  const a = await getCurrentAdmin(true);
  if (a) {
    invalidateAdminAuthCache(a.id);
    await query(
      "with r as (update erp_sessions set revoked=now() where id=$1 returning actor) insert into erp_log(actor,event) select actor,'logout' from r",
      [a.sid],
    );
  }
  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

function sitePermissions(role: string) {
  return ADMIN_PERMISSION_KEYS.filter(
    (key) =>
      role === "superadmin" ||
      !["students", "settings", "social-links", "web-design"].includes(key),
  );
}
export async function requireAdminAuthorization(
  permission?: AdminPermissionKey | "superadmin",
) {
  const admin = await getCurrentAdmin();
  if (!admin || (permission && !hasAdminPermission(admin, permission)))
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, error: "Access denied" },
        { status: admin ? 403 : 401 },
      ),
    };
  return { ok: true as const, admin };
}

export function invalidateAdminAuthCache(adminId?: string): void {
  const cache = globalThis.__depaulAdminAuthCache;
  if (!cache) return;
  if (!adminId) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(`${adminId}:`)) cache.delete(key);
  }
}
