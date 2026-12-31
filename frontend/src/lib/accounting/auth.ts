import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import {
  ACCOUNTING_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  type AccountingPermission,
  type AccountingRole,
} from "./types";

export type AccountingActor = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "superadmin";
  accountingRole: AccountingRole;
  permissions: AccountingPermission[];
  sid: string;
  legacy: boolean;
};

export function hashSecret(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

export function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function createCorrelationId(req?: Request | NextRequest): string {
  const fromHeader = req?.headers.get("x-correlation-id");
  if (fromHeader && /^[A-Za-z0-9_-]{8,80}$/.test(fromHeader)) {
    return fromHeader;
  }
  return `acc_${crypto.randomUUID()}`;
}

export function getClientIp(req?: Request | NextRequest): string {
  if (!req) return "";
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim().slice(0, 80) ?? "";
  return (req.headers.get("x-real-ip") ?? "").trim().slice(0, 80);
}

declare global {
  // eslint-disable-next-line no-var
  var __depaulAccountingActorCache:
    | Map<string, { value: AccountingActor; expiresAt: number }>
    | undefined;
}

export async function resolveAccountingActor(
  allowLegacy = true,
): Promise<AccountingActor | null> {
  const admin = await getCurrentAdmin(true);
  if (!admin && allowLegacy) {
    const legacy = await getCurrentAdmin(false);
    if (!legacy) return null;
    return buildActor(legacy);
  }
  if (!admin) return null;
  return buildActor(admin);
}

async function buildActor(admin: NonNullable<Awaited<ReturnType<typeof getCurrentAdmin>>>): Promise<AccountingActor> {
  const cacheKey = `${admin.id}:${admin.sid}:${admin.role}:${admin.erp_role ?? ""}`;
  const cache = (globalThis.__depaulAccountingActorCache ??= new Map());
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (admin.role === "superadmin" || admin.role === "admin") {
    const up = await query<{
      accounting_role: AccountingRole;
      granted_permissions: string[];
      revoked_permissions: string[];
    }>(
      `select accounting_role, granted_permissions, revoked_permissions
       from accounting_user_permissions where user_id = $1`,
      [admin.id],
    ).catch(() => ({ rows: [] }));

    const custom = up.rows[0];
    const resolvedRole: AccountingRole =
      admin.role === "superadmin"
        ? "Super Admin"
        : custom?.accounting_role ??
          (admin.erp_role === "Principal"
            ? "Principal"
            : admin.erp_role === "Accountant"
              ? "Accountant"
              : "Admin");

    const isFullControl = admin.role === "superadmin" || admin.role === "admin";
    const base = isFullControl
      ? new Set<string>(ACCOUNTING_PERMISSIONS)
      : new Set<string>(ROLE_DEFAULT_PERMISSIONS[resolvedRole] ?? []);

    for (const p of custom?.granted_permissions ?? []) base.add(p);
    for (const p of custom?.revoked_permissions ?? []) {
      if (admin.role !== "superadmin") base.delete(p);
    }

    const resolved: AccountingActor = {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      accountingRole: resolvedRole,
      permissions: ACCOUNTING_PERMISSIONS.filter((p) => base.has(p)),
      sid: admin.sid,
      legacy: admin.legacy,
    };
    if (cache.size > 100) cache.clear();
    cache.set(cacheKey, { value: resolved, expiresAt: Date.now() + 30_000 });
    return resolved;
  }

  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: "admin",
    accountingRole: "Custom Authorized User",
    permissions: [],
    sid: admin.sid,
    legacy: admin.legacy,
  };
}

export function actorHasPermission(
  actor: AccountingActor,
  permission: AccountingPermission,
): boolean {
  if (actor.role === "superadmin" || actor.role === "admin") return true;
  return actor.permissions.includes(permission);
}

export async function requireAccountingAuth(
  permission: AccountingPermission,
  req?: Request | NextRequest,
): Promise<
  | { ok: true; actor: AccountingActor; correlationId: string }
  | { ok: false; response: NextResponse; correlationId: string }
> {
  const correlationId = createCorrelationId(req);
  const actor = await resolveAccountingActor(true);
  if (!actor) {
    return {
      ok: false,
      correlationId,
      response: NextResponse.json(
        {
          success: false,
          error: "Authentication required",
          code: "UNAUTHENTICATED",
          correlationId,
        },
        { status: 401, headers: { "x-correlation-id": correlationId } },
      ),
    };
  }

  const hasAppPermission = actorHasPermission(actor, permission);
  if (!hasAppPermission) {
    return {
      ok: false,
      correlationId,
      response: NextResponse.json(
        {
          success: false,
          error: `Permission denied: requires ${permission}`,
          code: "FORBIDDEN",
          correlationId,
        },
        { status: 403, headers: { "x-correlation-id": correlationId } },
      ),
    };
  }

  // Also enforce database-level RBAC check
  const dbCheck = await query<{ allowed: boolean }>(
    `select accounting_has_permission($1, $2) as allowed`,
    [actor.id, permission],
  ).catch(() => ({ rows: [{ allowed: false }] }));

  if (!dbCheck.rows[0]?.allowed) {
    return {
      ok: false,
      correlationId,
      response: NextResponse.json(
        {
          success: false,
          error: "Database authorization policy denied access",
          code: "DB_FORBIDDEN",
          correlationId,
        },
        { status: 403, headers: { "x-correlation-id": correlationId } },
      ),
    };
  }

  return { ok: true, actor, correlationId };
}

export function generateActivationCode(): { plainCode: string; codeHash: string; codePrefix: string } {
  // 16-char readable uppercase alphanumeric activation code formatted XXXX-XXXX-XXXX-XXXX
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(16);
  let raw = "";
  for (let i = 0; i < 16; i += 1) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  const plainCode = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
  return {
    plainCode,
    codeHash: hashSecret(plainCode.replace(/-/g, "")),
    codePrefix: plainCode.slice(0, 9),
  };
}

export function generateConnectorToken(): { plainToken: string; tokenHash: string } {
  const plainToken = `stc_${randomBytes(36).toString("base64url")}`;
  return {
    plainToken,
    tokenHash: hashSecret(plainToken),
  };
}

export type AuthenticatedConnector = {
  deviceId: string;
  tokenId: string;
  companyId: string | null;
  deviceName: string;
  connectorVersion: string;
  tallyCompanyGuid: string;
};

export async function requireConnectorAuth(
  req: Request | NextRequest,
): Promise<
  | { ok: true; connector: AuthenticatedConnector; correlationId: string }
  | { ok: false; response: NextResponse; correlationId: string }
> {
  const correlationId = createCorrelationId(req);
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      correlationId,
      response: NextResponse.json(
        { success: false, error: "Missing connector Bearer token", code: "TOKEN_MISSING", correlationId },
        { status: 401, headers: { "x-correlation-id": correlationId } },
      ),
    };
  }

  const rawToken = authHeader.slice(7).trim();
  if (rawToken.length < 24 || rawToken.length > 200) {
    return {
      ok: false,
      correlationId,
      response: NextResponse.json(
        { success: false, error: "Invalid connector token format", code: "TOKEN_INVALID", correlationId },
        { status: 401, headers: { "x-correlation-id": correlationId } },
      ),
    };
  }

  const tokenHash = hashSecret(rawToken);
  const { rows } = await query<{
    token_id: string;
    device_id: string;
    company_id: string | null;
    device_name: string;
    connector_version: string;
    tally_company_guid: string;
    is_revoked: boolean;
    token_revoked: string | null;
    expires_at: string;
  }>(
    `select t.id as token_id,
            t.device_id,
            d.company_id,
            d.device_name,
            d.connector_version,
            d.tally_company_guid,
            d.is_revoked,
            t.revoked_at as token_revoked,
            t.expires_at
     from accounting_connector_tokens t
     join accounting_connector_devices d on d.id = t.device_id
     where t.token_hash = $1`,
    [tokenHash],
  );

  const row = rows[0];
  if (
    !row ||
    row.is_revoked ||
    row.token_revoked !== null ||
    new Date(row.expires_at).getTime() <= Date.now()
  ) {
    return {
      ok: false,
      correlationId,
      response: NextResponse.json(
        { success: false, error: "Connector token expired or revoked", code: "TOKEN_REVOKED", correlationId },
        { status: 401, headers: { "x-correlation-id": correlationId } },
      ),
    };
  }

  await query(`update accounting_connector_tokens set last_used_at = now() where id = $1`, [row.token_id]).catch(() => {});

  return {
    ok: true,
    correlationId,
    connector: {
      deviceId: row.device_id,
      tokenId: row.token_id,
      companyId: row.company_id,
      deviceName: row.device_name,
      connectorVersion: row.connector_version,
      tallyCompanyGuid: row.tally_company_guid,
    },
  };
}

export async function checkAccountingRateLimit(
  scope: string,
  identifier: string,
  maxHits: number,
  windowSeconds: number,
): Promise<boolean> {
  const bucket = `acc:${scope}:${hashSecret(identifier)}`;
  const r = await query<{ hits: number }>(
    `insert into erp_limits(bucket, hits, expires)
     values ($1, 1, now() + ($2 || ' seconds')::interval)
     on conflict (bucket) do update set
       hits = case when erp_limits.expires <= now() then 1 else erp_limits.hits + 1 end,
       expires = case when erp_limits.expires <= now() then excluded.expires else erp_limits.expires end
     returning hits`,
    [bucket, String(windowSeconds)],
  ).catch(() => ({ rows: [{ hits: 1 }] }));

  return (r.rows[0]?.hits ?? 1) <= maxHits;
}

export async function checkIdempotencyKey(
  rawKey: string | null,
  scope: string,
): Promise<{ hit: true; statusCode: number; responseBody: unknown } | { hit: false; keyHash: string | null }> {
  if (!rawKey || rawKey.trim().length < 8) return { hit: false, keyHash: null };
  const keyHash = hashSecret(`${scope}:${rawKey.trim()}`);
  const { rows } = await query<{ status_code: number; response_body: unknown }>(
    `select status_code, response_body from accounting_idempotency_keys
     where key_hash = $1 and expires_at > now()`,
    [keyHash],
  ).catch(() => ({ rows: [] }));

  if (rows[0]) {
    return { hit: true, statusCode: rows[0].status_code, responseBody: rows[0].response_body };
  }
  return { hit: false, keyHash };
}

export async function saveIdempotencyKey(
  keyHash: string | null,
  scope: string,
  statusCode: number,
  responseBody: unknown,
  ttlHours = 24,
): Promise<void> {
  if (!keyHash) return;
  await query(
    `insert into accounting_idempotency_keys (key_hash, scope, status_code, response_body, expires_at)
     values ($1, $2, $3, $4::jsonb, now() + ($5 || ' hours')::interval)
     on conflict (key_hash) do nothing`,
    [keyHash, scope, statusCode, JSON.stringify(responseBody ?? {}), String(ttlHours)],
  ).catch(() => {});
}

export async function logAccountingAudit(params: {
  companyId?: string | null;
  actorId?: string | null;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  correlationId?: string;
  ipAddress?: string;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await query(
    `insert into accounting_audit_logs (
      company_id, actor_id, actor_name, actor_role, action, entity_type, entity_id,
      correlation_id, ip_address, before_state, after_state, metadata
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb)`,
    [
      params.companyId ?? null,
      params.actorId ?? null,
      params.actorName ?? "",
      params.actorRole ?? "",
      params.action,
      params.entityType,
      params.entityId ?? "",
      params.correlationId ?? "",
      params.ipAddress ?? "",
      params.beforeState !== undefined ? JSON.stringify(params.beforeState) : null,
      params.afterState !== undefined ? JSON.stringify(params.afterState) : null,
      JSON.stringify(params.metadata ?? {}),
    ],
  ).catch(() => {});
}

export async function publishRealtimeEvent(params: {
  companyId?: string | null;
  eventType: string;
  payload?: Record<string, unknown>;
  dedupeKey?: string;
}): Promise<void> {
  await query(
    `insert into accounting_realtime_events (company_id, event_type, payload, dedupe_key)
     values ($1, $2, $3::jsonb, $4)
     on conflict (dedupe_key) where dedupe_key is not null do nothing`,
    [
      params.companyId ?? null,
      params.eventType,
      JSON.stringify(params.payload ?? {}),
      params.dedupeKey ?? null,
    ],
  ).catch(() => {});
}

export async function createNotification(params: {
  companyId?: string | null;
  recipientRole?:
    | "all"
    | "superadmin"
    | "admin"
    | "principal"
    | "accountant"
    | "assistant_accountant"
    | "financial_auditor"
    | "custom";
  recipientUserId?: string | null;
  notificationType: string;
  severity?: "info" | "success" | "warning" | "critical";
  title: string;
  message: string;
  linkHref?: string;
  entityRef?: string;
}): Promise<void> {
  await query(
    `insert into accounting_notifications (
      company_id, recipient_role, recipient_user_id, notification_type, severity,
      title, message, link_href, entity_ref
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      params.companyId ?? null,
      params.recipientRole ?? "all",
      params.recipientUserId ?? null,
      params.notificationType,
      params.severity ?? "info",
      params.title.slice(0, 200),
      params.message.slice(0, 1000),
      params.linkHref ?? "",
      params.entityRef ?? "",
    ],
  ).catch(() => {});
}

export function sanitizeForLog(text: string): string {
  return text
    .replace(/stc_[A-Za-z0-9_-]+/g, "stc_[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/(password|token|secret|apikey|api_key)\s*[:=]\s*["']?[^\s,"'}]+/gi, "$1=[REDACTED]");
}
