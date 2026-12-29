import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import https from "node:https";
import { revalidatePath } from "next/cache";
import { invalidateAdminAuthCache } from "@/lib/auth";
import { query } from "@/lib/database";
import {
  detectMaliciousPayload,
  ensureSecuritySchema,
  invalidateSecurityAuditCache,
  logSecurityEvent,
  runSecurityAudit,
  type SecurityAuditReport,
} from "@/lib/security-audit";
import { invalidateWebDesignCache } from "@/lib/web-design";
import { invalidateWebsiteSettingsCache } from "@/lib/website-settings";
import { DEFAULT_WEBSITE_SETTINGS } from "@/lib/website-settings-schema";

export type AllowedDeepSeekModel =
  | "deepseek-flash"
  | "deepseek-v4-pro"
  | "deepseek-chat"
  | "deepseek-reasoner";

export type AllowedNvidiaModel =
  | "nvidia/nemotron-3-ultra-550b-a55b"
  | "nvidia/nemotron-3.5-lightning-30b-a3b"
  | "nvidia/nemotron-3.5-bolt-e4b"
  | "nvidia/llama-3.1-nemotron-safety-guard-8b-v3";

export type AiProviderPreference = "auto" | "nvidia" | "deepseek";

export type AiRecommendedAction = {
  actionType:
    | "block_ip"
    | "sanitize_content"
    | "revoke_other_sessions"
    | "lock_admin"
    | "monitor";
  target: string;
  reason: string;
  priority: "low" | "medium" | "high" | "critical";
};

export type AiThreatAnalysis = {
  provider: "nvidia" | "deepseek" | "heuristic";
  model: string;
  analyzedAt: string;
  threatLevel: "none" | "low" | "elevated" | "high" | "critical";
  headline: string;
  analysis: string;
  executedDefenses: string[];
  recommendedActions: AiRecommendedAction[];
  error?: string;
};

export type BlockedIpRecord = {
  ipAddress: string;
  reason: string;
  source: string;
  expiresAt: string | null;
  blockedBy: string;
  createdAt: string;
};

export type SecurityAiPublicStatus = {
  hasDeepSeekKey: boolean;
  deepSeekKeySource: "database" | "env" | "none";
  maskedDeepSeekKey: string;
  deepSeekModel: AllowedDeepSeekModel;
  hasNvidiaKey: boolean;
  nvidiaKeySource: "database" | "env" | "none";
  maskedNvidiaKey: string;
  nvidiaModel: AllowedNvidiaModel;
  preferredProvider: AiProviderPreference;
  autoDefendEnabled: boolean;
  autoBlockIpEnabled: boolean;
  autoHealContentEnabled: boolean;
  autoLockSuspiciousAdmin: boolean;
  lastAiAnalysis: AiThreatAnalysis | null;
  lastAiRunAt: string | null;
};

type SecurityAiConfigRow = {
  id: string;
  encryptedDeepSeekKey: string;
  deepSeekModel: string;
  encryptedNvidiaKey: string;
  nvidiaModel: string;
  aiProvider: string;
  autoDefendEnabled: boolean;
  autoBlockIpEnabled: boolean;
  autoHealContentEnabled: boolean;
  autoLockSuspiciousAdmin: boolean;
  lastAiAnalysis: Record<string, unknown> | null;
  lastAiRunAt: Date | string | null;
};

export const ALLOWED_DEEPSEEK_MODELS: readonly AllowedDeepSeekModel[] = [
  "deepseek-flash",
  "deepseek-v4-pro",
  "deepseek-chat",
  "deepseek-reasoner",
];

export const ALLOWED_NVIDIA_MODELS: readonly AllowedNvidiaModel[] = [
  "nvidia/nemotron-3-ultra-550b-a55b",
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3.5-bolt-e4b",
  "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
];

export const ALLOWED_AI_PROVIDERS: readonly AiProviderPreference[] = [
  "auto",
  "nvidia",
  "deepseek",
];

function normalizeDeepSeekModel(value: unknown): AllowedDeepSeekModel {
  if (
    typeof value === "string" &&
    (ALLOWED_DEEPSEEK_MODELS as readonly string[]).includes(value)
  ) {
    return value as AllowedDeepSeekModel;
  }
  return "deepseek-flash";
}

function normalizeNvidiaModel(value: unknown): AllowedNvidiaModel {
  if (
    typeof value === "string" &&
    (ALLOWED_NVIDIA_MODELS as readonly string[]).includes(value)
  ) {
    return value as AllowedNvidiaModel;
  }
  return "nvidia/nemotron-3-ultra-550b-a55b";
}

function normalizeAiProvider(value: unknown): AiProviderPreference {
  if (
    typeof value === "string" &&
    (ALLOWED_AI_PROVIDERS as readonly string[]).includes(value)
  ) {
    return value as AiProviderPreference;
  }
  return "auto";
}

function getEncryptionKey(): Buffer {
  const secret = process.env.ADMIN_SESSION_SECRET || "";
  if (secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be at least 32 characters.");
  }
  return createHash("sha256")
    .update(`${secret}:depaul-security-ai-key`)
    .digest();
}

function encryptSecret(plain: string): string {
  if (!plain) return "";
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(payload: string): string {
  if (!payload) return "";
  try {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== "v1") return "";
    const [, ivHex, tagHex, dataHex] = parts;
    const key = getEncryptionKey();
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex"),
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

function maskApiKey(key: string): string {
  if (!key) return "";
  if (key.length <= 10) return "••••••••";
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

export function isLoopbackIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  return (
    !clean ||
    clean === "127.0.0.1" ||
    clean === "::1" ||
    clean === "::ffff:127.0.0.1" ||
    clean === "localhost" ||
    clean === "internal"
  );
}

type SecurityAiConfigRaw = {
  deepseekApiKey: string;
  deepSeekKeySource: "database" | "env" | "none";
  deepSeekModel: AllowedDeepSeekModel;
  nvidiaApiKey: string;
  nvidiaKeySource: "database" | "env" | "none";
  nvidiaModel: AllowedNvidiaModel;
  preferredProvider: AiProviderPreference;
  autoDefendEnabled: boolean;
  autoBlockIpEnabled: boolean;
  autoHealContentEnabled: boolean;
  autoLockSuspiciousAdmin: boolean;
  lastAiAnalysis: AiThreatAnalysis | null;
  lastAiRunAt: string | null;
};

const AI_CONFIG_CACHE_TTL_MS = 30_000;

declare global {
  var securityAiSchemaPromise: Promise<void> | undefined;
  var securityAiConfigCache:
    | { fetchedAt: number; value: SecurityAiConfigRaw }
    | undefined;
  var lastRealtimeAiCycleMs: number | undefined;
}

export function invalidateSecurityAiConfigCache(): void {
  globalThis.securityAiConfigCache = undefined;
}

async function ensureAiRow(): Promise<void> {
  if (!globalThis.securityAiSchemaPromise) {
    globalThis.securityAiSchemaPromise = (async () => {
      try {
        await ensureSecuritySchema();
        await query(`
          create table if not exists security_ai_config (
            id text primary key default 'default',
            encrypted_deepseek_key text not null default '',
            deepseek_model text not null default 'deepseek-flash',
            encrypted_nvidia_key text not null default '',
            nvidia_model text not null default 'nvidia/nemotron-3-ultra-550b-a55b',
            ai_provider text not null default 'auto',
            auto_defend_enabled boolean not null default true,
            auto_block_ip_enabled boolean not null default true,
            auto_heal_content_enabled boolean not null default true,
            auto_lock_suspicious_admin boolean not null default true,
            last_ai_analysis jsonb not null default '{}'::jsonb,
            last_ai_run_at timestamptz,
            last_known_good_settings jsonb not null default '{}'::jsonb,
            last_known_good_design jsonb not null default '{}'::jsonb,
            updated_by text not null default '',
            created_at timestamptz not null default now(),
            updated_at timestamptz not null default now()
          );
          alter table security_ai_config
            add column if not exists last_known_good_settings jsonb not null default '{}'::jsonb,
            add column if not exists last_known_good_design jsonb not null default '{}'::jsonb,
            add column if not exists encrypted_deepseek_key text not null default '',
            add column if not exists deepseek_model text not null default 'deepseek-flash',
            add column if not exists encrypted_nvidia_key text not null default '',
            add column if not exists nvidia_model text not null default 'nvidia/nemotron-3-ultra-550b-a55b',
            add column if not exists ai_provider text not null default 'auto';
          create table if not exists blocked_ips (
            ip_address text primary key,
            reason text not null default '',
            source text not null default 'ai-auto-defense',
            expires_at timestamptz,
            blocked_by text not null default 'AI Defender',
            created_at timestamptz not null default now()
          );
          create index if not exists blocked_ips_expires_idx
            on blocked_ips (expires_at);
          alter table security_ai_config enable row level security;
          alter table blocked_ips enable row level security;
          insert into security_ai_config (id) values ('default') on conflict (id) do nothing;
        `);
      } catch (error) {
        globalThis.securityAiSchemaPromise = undefined;
        throw error;
      }
    })();
  }
  await globalThis.securityAiSchemaPromise;
}

export async function getSecurityAiConfigRaw(): Promise<SecurityAiConfigRaw> {
  const cached = globalThis.securityAiConfigCache;
  if (cached && Date.now() - cached.fetchedAt < AI_CONFIG_CACHE_TTL_MS) {
    return cached.value;
  }

  await ensureAiRow();
  const { rows } = await query<SecurityAiConfigRow>(
    `select id,
            coalesce(encrypted_deepseek_key, '') as "encryptedDeepSeekKey",
            coalesce(deepseek_model, 'deepseek-flash') as "deepSeekModel",
            coalesce(encrypted_nvidia_key, '') as "encryptedNvidiaKey",
            coalesce(nvidia_model, 'nvidia/nemotron-3-ultra-550b-a55b') as "nvidiaModel",
            coalesce(ai_provider, 'auto') as "aiProvider",
            auto_defend_enabled as "autoDefendEnabled",
            auto_block_ip_enabled as "autoBlockIpEnabled",
            auto_heal_content_enabled as "autoHealContentEnabled",
            auto_lock_suspicious_admin as "autoLockSuspiciousAdmin",
            last_ai_analysis as "lastAiAnalysis",
            last_ai_run_at as "lastAiRunAt"
     from security_ai_config
     where id = 'default'
     limit 1`,
  );

  const row = rows[0];

  const dbDeepSeekKey = row?.encryptedDeepSeekKey
    ? decryptSecret(row.encryptedDeepSeekKey)
    : "";
  const envDeepSeekKey = process.env.DEEPSEEK_API_KEY?.trim() ?? "";

  const deepseekApiKey = dbDeepSeekKey || envDeepSeekKey;
  const deepSeekKeySource: "database" | "env" | "none" = dbDeepSeekKey
    ? "database"
    : envDeepSeekKey
      ? "env"
      : "none";

  const dbNvidiaKey = row?.encryptedNvidiaKey
    ? decryptSecret(row.encryptedNvidiaKey)
    : "";
  const envNvidiaKey = process.env.NVIDIA_API_KEY?.trim() ?? "";

  const nvidiaApiKey = dbNvidiaKey || envNvidiaKey;
  const nvidiaKeySource: "database" | "env" | "none" = dbNvidiaKey
    ? "database"
    : envNvidiaKey
      ? "env"
      : "none";

  const rawAnalysis = row?.lastAiAnalysis;
  const hasAnalysis =
    rawAnalysis &&
    typeof rawAnalysis === "object" &&
    typeof rawAnalysis.headline === "string";

  const value: SecurityAiConfigRaw = {
    deepseekApiKey,
    deepSeekKeySource,
    deepSeekModel: normalizeDeepSeekModel(row?.deepSeekModel),
    nvidiaApiKey,
    nvidiaKeySource,
    nvidiaModel: normalizeNvidiaModel(row?.nvidiaModel),
    preferredProvider: normalizeAiProvider(row?.aiProvider),
    autoDefendEnabled: row?.autoDefendEnabled ?? true,
    autoBlockIpEnabled: row?.autoBlockIpEnabled ?? true,
    autoHealContentEnabled: row?.autoHealContentEnabled ?? true,
    autoLockSuspiciousAdmin: row?.autoLockSuspiciousAdmin ?? true,
    lastAiAnalysis: hasAnalysis
      ? (rawAnalysis as unknown as AiThreatAnalysis)
      : null,
    lastAiRunAt: row?.lastAiRunAt
      ? new Date(row.lastAiRunAt).toISOString()
      : null,
  };

  globalThis.securityAiConfigCache = { fetchedAt: Date.now(), value };
  return value;
}

export async function getSecurityAiPublicStatus(): Promise<SecurityAiPublicStatus> {
  const cfg = await getSecurityAiConfigRaw();
  return {
    hasDeepSeekKey: Boolean(cfg.deepseekApiKey),
    deepSeekKeySource: cfg.deepSeekKeySource,
    maskedDeepSeekKey: maskApiKey(cfg.deepseekApiKey),
    deepSeekModel: cfg.deepSeekModel,
    hasNvidiaKey: Boolean(cfg.nvidiaApiKey),
    nvidiaKeySource: cfg.nvidiaKeySource,
    maskedNvidiaKey: maskApiKey(cfg.nvidiaApiKey),
    nvidiaModel: cfg.nvidiaModel,
    preferredProvider: cfg.preferredProvider,
    autoDefendEnabled: cfg.autoDefendEnabled,
    autoBlockIpEnabled: cfg.autoBlockIpEnabled,
    autoHealContentEnabled: cfg.autoHealContentEnabled,
    autoLockSuspiciousAdmin: cfg.autoLockSuspiciousAdmin,
    lastAiAnalysis: cfg.lastAiAnalysis,
    lastAiRunAt: cfg.lastAiRunAt,
  };
}

function deepseekHttpsJsonIPv4<T>(
  method: "GET" | "POST",
  path: string,
  apiKey: string,
  bodyObj?: unknown,
  timeoutMs = 18000,
): Promise<{ status: number; data: T | null; rawText: string }> {
  return new Promise((resolve, reject) => {
    const payload =
      bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined;
    const headers: Record<string, string | number> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    if (payload !== undefined) {
      headers["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = https.request(
      {
        hostname: "api.deepseek.com",
        port: 443,
        path,
        method,
        family: 4,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const rawText = Buffer.concat(chunks).toString("utf8");
          let data: T | null = null;
          try {
            data = JSON.parse(rawText) as T;
          } catch {
            data = null;
          }
          resolve({
            status: res.statusCode ?? 0,
            data,
            rawText,
          });
        });
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`DeepSeek request timed out after ${timeoutMs}ms`));
    });
    req.on("error", reject);

    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

export async function verifyDeepSeekApiKey(
  apiKey: string,
): Promise<{ ok: boolean; availableModels?: string[]; error?: string }> {
  try {
    const res = await deepseekHttpsJsonIPv4<{
      data?: Array<{ id?: string }>;
      error?: { message?: string; code?: string };
    }>("GET", "/models", apiKey, undefined, 15000);

    if (res.status !== 200 || !Array.isArray(res.data?.data)) {
      const msg =
        typeof res.data?.error?.message === "string"
          ? res.data.error.message
          : `DeepSeek API returned status ${res.status}`;
      return { ok: false, error: msg };
    }

    return {
      ok: true,
      availableModels: res.data.data
        .map((m) => m.id)
        .filter((id): id is string => typeof id === "string"),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to reach DeepSeek API.",
    };
  }
}

function nvidiaHttpsJsonIPv4<T>(
  method: "GET" | "POST",
  path: string,
  apiKey: string,
  bodyObj?: unknown,
  timeoutMs = 24000,
): Promise<{ status: number; data: T | null; rawText: string }> {
  return new Promise((resolve, reject) => {
    const payload =
      bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined;
    const headers: Record<string, string | number> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    if (payload !== undefined) {
      headers["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = https.request(
      {
        hostname: "integrate.api.nvidia.com",
        port: 443,
        path,
        method,
        family: 4,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const rawText = Buffer.concat(chunks).toString("utf8");
          let data: T | null = null;
          try {
            data = JSON.parse(rawText) as T;
          } catch {
            data = null;
          }
          resolve({
            status: res.statusCode ?? 0,
            data,
            rawText,
          });
        });
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`NVIDIA NIM request timed out after ${timeoutMs}ms`));
    });
    req.on("error", reject);

    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

export async function verifyNvidiaApiKey(
  apiKey: string,
  model: AllowedNvidiaModel = "nvidia/nemotron-3-ultra-550b-a55b",
): Promise<{ ok: boolean; error?: string }> {
  const candidates = Array.from(
    new Set<string>([model, "nvidia/nemotron-3.5-bolt-e4b"]),
  );
  let lastError = "Unable to verify NVIDIA NIM API key.";

  for (const candidate of candidates) {
    try {
      const res = await nvidiaHttpsJsonIPv4<{
        choices?: Array<{ message?: { content?: string } }>;
        detail?: string;
        title?: string;
        error?: { message?: string };
      }>(
        "POST",
        "/v1/chat/completions",
        apiKey,
        {
          model: candidate,
          messages: [{ role: "user", content: "ok" }],
          max_tokens: 4,
          temperature: 0,
          chat_template_kwargs: { enable_thinking: false },
        },
        18000,
      );

      if (res.status === 200 && Array.isArray(res.data?.choices)) {
        return { ok: true };
      }

      lastError =
        res.data?.detail ||
        res.data?.error?.message ||
        res.data?.title ||
        `NVIDIA API returned status ${res.status}`;

      if (res.status === 401 || res.status === 403 || res.status === 402) {
        return { ok: false, error: lastError };
      }
    } catch (err) {
      lastError =
        err instanceof Error
          ? err.message
          : "Unable to reach NVIDIA NIM API.";
    }
  }

  return { ok: false, error: lastError };
}

export async function saveSecurityAiConfig(input: {
  deepseekApiKey?: string;
  clearDeepSeekKey?: boolean;
  deepSeekModel?: unknown;
  nvidiaApiKey?: string;
  clearNvidiaKey?: boolean;
  nvidiaModel?: unknown;
  preferredProvider?: unknown;
  autoDefendEnabled?: boolean;
  autoBlockIpEnabled?: boolean;
  autoHealContentEnabled?: boolean;
  autoLockSuspiciousAdmin?: boolean;
  updatedBy: string;
}): Promise<SecurityAiPublicStatus> {
  await ensureAiRow();
  const current = await getSecurityAiConfigRaw();

  const extraSetClauses: string[] = [];
  const params: unknown[] = [
    normalizeDeepSeekModel(input.deepSeekModel ?? current.deepSeekModel),
    normalizeNvidiaModel(input.nvidiaModel ?? current.nvidiaModel),
    normalizeAiProvider(input.preferredProvider ?? current.preferredProvider),
    input.autoDefendEnabled ?? current.autoDefendEnabled,
    input.autoBlockIpEnabled ?? current.autoBlockIpEnabled,
    input.autoHealContentEnabled ?? current.autoHealContentEnabled,
    input.autoLockSuspiciousAdmin ?? current.autoLockSuspiciousAdmin,
    input.updatedBy,
  ];

  if (input.clearDeepSeekKey) {
    extraSetClauses.push("encrypted_deepseek_key = ''");
  } else if (
    typeof input.deepseekApiKey === "string" &&
    input.deepseekApiKey.trim()
  ) {
    params.push(encryptSecret(input.deepseekApiKey.trim()));
    extraSetClauses.push(`encrypted_deepseek_key = $${params.length}`);
  }

  if (input.clearNvidiaKey) {
    extraSetClauses.push("encrypted_nvidia_key = ''");
  } else if (
    typeof input.nvidiaApiKey === "string" &&
    input.nvidiaApiKey.trim()
  ) {
    params.push(encryptSecret(input.nvidiaApiKey.trim()));
    extraSetClauses.push(`encrypted_nvidia_key = $${params.length}`);
  }

  const extraSql =
    extraSetClauses.length > 0 ? `, ${extraSetClauses.join(", ")}` : "";

  await query(
    `update security_ai_config
     set deepseek_model = $1,
         nvidia_model = $2,
         ai_provider = $3,
         auto_defend_enabled = $4,
         auto_block_ip_enabled = $5,
         auto_heal_content_enabled = $6,
         auto_lock_suspicious_admin = $7,
         updated_by = $8,
         updated_at = now()
         ${extraSql}
     where id = 'default'`,
    params,
  );

  invalidateSecurityAiConfigCache();
  return getSecurityAiPublicStatus();
}

declare global {
  var blockedIpCache:
    | { fetchedAt: number; ips: Map<string, string> }
    | undefined;
  var blockedIpFetchPromise: Promise<Map<string, string>> | undefined;
  var inMemoryBlockedIps:
    | Map<string, { reason: string; expiresAtMs: number | null }>
    | undefined;
  var ipBurstWindow:
    | Map<string, { timestamps: number[]; probeTimestamps: number[] }>
    | undefined;
}

function getInMemoryBlockedMap() {
  return (globalThis.inMemoryBlockedIps ??= new Map());
}

export function isIpFastBlockedInMemory(
  ipAddress: string,
): { blocked: boolean; reason?: string } {
  const ip = ipAddress.trim();
  if (!ip || isLoopbackIp(ip)) return { blocked: false };
  const map = getInMemoryBlockedMap();
  const entry = map.get(ip);
  if (!entry) return { blocked: false };
  if (entry.expiresAtMs !== null && Date.now() > entry.expiresAtMs) {
    map.delete(ip);
    return { blocked: false };
  }
  return { blocked: true, reason: entry.reason };
}

export function markIpBlockedInMemory(
  ipAddress: string,
  reason: string,
  expiresAtMs: number | null = Date.now() + 24 * 60 * 60 * 1000,
): void {
  const ip = ipAddress.trim();
  if (!ip || isLoopbackIp(ip)) return;
  getInMemoryBlockedMap().set(ip, { reason, expiresAtMs });
  if (globalThis.blockedIpCache) {
    globalThis.blockedIpCache.ips.set(ip, reason);
  }
}

export function recordRequestBurstInMemory(
  ipAddress: string,
  isApi: boolean,
  isProbe: boolean,
): { rateLimited: boolean; apiCount: number; probeCount: number } {
  const ip = ipAddress.trim();
  if (!ip) return { rateLimited: false, apiCount: 0, probeCount: 0 };

  const store: Map<
    string,
    { timestamps: number[]; probeTimestamps: number[] }
  > = (globalThis.ipBurstWindow ??= new Map());
  const now = Date.now();
  if (store.size > 2000) {
    for (const [k, v] of store.entries()) {
      const latestApi = v.timestamps[v.timestamps.length - 1] ?? 0;
      const latestProbe = v.probeTimestamps[v.probeTimestamps.length - 1] ?? 0;
      if (now - Math.max(latestApi, latestProbe) > 30_000) {
        store.delete(k);
      }
    }
  }

  const existing = store.get(ip);
  const entry: { timestamps: number[]; probeTimestamps: number[] } =
    existing ?? {
      timestamps: [],
      probeTimestamps: [],
    };
  if (!existing) {
    store.set(ip, entry);
  }

  entry.timestamps = entry.timestamps.filter((t) => now - t < 10_000);
  entry.probeTimestamps = entry.probeTimestamps.filter((t) => now - t < 20_000);

  if (isApi) {
    entry.timestamps.push(now);
  }
  if (isProbe) {
    entry.probeTimestamps.push(now);
  }

  const external = !isLoopbackIp(ip);
  const rateLimited =
    external &&
    ((isApi && entry.timestamps.length > 120) ||
      (isProbe && entry.probeTimestamps.length >= 5));

  return {
    rateLimited,
    apiCount: entry.timestamps.length,
    probeCount: entry.probeTimestamps.length,
  };
}

const BLOCKED_IP_CACHE_TTL_MS = 60_000;

export function invalidateBlockedIpCache(): void {
  globalThis.blockedIpCache = undefined;
  globalThis.blockedIpFetchPromise = undefined;
}

async function fetchActiveBlockedIpsMap(): Promise<Map<string, string>> {
  const runSelect = () =>
    query<{ ipAddress: string; reason: string }>(
      `select ip_address as "ipAddress", reason
       from blocked_ips
       where expires_at is null or expires_at > now()`,
    );

  let rows: Array<{ ipAddress: string; reason: string }>;
  try {
    ({ rows } = await runSelect());
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      err.code === "42P01"
    ) {
      await ensureAiRow();
      ({ rows } = await runSelect());
    } else {
      throw err;
    }
  }

  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.ipAddress, r.reason || "Blocked by Security Defense");
  }
  globalThis.blockedIpCache = { fetchedAt: Date.now(), ips: map };
  return map;
}

export async function isIpBlockedCached(
  ipAddress: string,
): Promise<{ blocked: boolean; reason?: string }> {
  const ip = ipAddress.trim();
  if (!ip || isLoopbackIp(ip)) return { blocked: false };

  const mem = isIpFastBlockedInMemory(ip);
  if (mem.blocked) return mem;

  const now = Date.now();
  const cached = globalThis.blockedIpCache;
  if (cached && now - cached.fetchedAt < BLOCKED_IP_CACHE_TTL_MS) {
    const reason = cached.ips.get(ip);
    return reason !== undefined ? { blocked: true, reason } : { blocked: false };
  }

  try {
    if (!globalThis.blockedIpFetchPromise) {
      globalThis.blockedIpFetchPromise = fetchActiveBlockedIpsMap().finally(
        () => {
          globalThis.blockedIpFetchPromise = undefined;
        },
      );
    }
    const map = await globalThis.blockedIpFetchPromise;
    const reason = map.get(ip);
    return reason !== undefined ? { blocked: true, reason } : { blocked: false };
  } catch {
    return { blocked: false };
  }
}

export async function isIpBlocked(
  ipAddress: string,
): Promise<{ blocked: boolean; reason?: string }> {
  const ip = ipAddress.trim();
  if (!ip || isLoopbackIp(ip)) return { blocked: false };

  const mem = isIpFastBlockedInMemory(ip);
  if (mem.blocked) return mem;

  try {
    const { rows } = await query<{ reason: string }>(
      `select reason
       from blocked_ips
       where ip_address = $1
         and (expires_at is null or expires_at > now())
       limit 1`,
      [ip],
    );
    if (rows[0]) {
      return { blocked: true, reason: rows[0].reason || "Blocked by Security Defense" };
    }
    return { blocked: false };
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      err.code === "42P01"
    ) {
      await ensureAiRow().catch(() => {});
    }
    return { blocked: false };
  }
}

export async function blockIpAddress(input: {
  ipAddress: string;
  reason: string;
  source?: "ai-auto-defense" | "manual";
  blockedBy?: string;
  durationHours?: number | null;
}): Promise<void> {
  const ip = input.ipAddress.trim();
  if (!ip) return;
  const hours = input.durationHours;
  const expiresAtMs =
    typeof hours === "number" && hours > 0
      ? Date.now() + Math.round(hours) * 60 * 60 * 1000
      : null;

  markIpBlockedInMemory(ip, input.reason.slice(0, 300), expiresAtMs);

  await ensureAiRow();
  await query(
    `insert into blocked_ips (ip_address, reason, source, expires_at, blocked_by)
     values ($1, $2, $3, ${
       typeof hours === "number" && hours > 0
         ? `now() + ($4::int * interval '1 hour')`
         : "null"
     }, $${typeof hours === "number" && hours > 0 ? 5 : 4})
     on conflict (ip_address) do update
       set reason = excluded.reason,
           source = excluded.source,
           expires_at = excluded.expires_at,
           blocked_by = excluded.blocked_by,
           created_at = now()`,
    typeof hours === "number" && hours > 0
      ? [
          ip.slice(0, 120),
          input.reason.slice(0, 300),
          input.source ?? "ai-auto-defense",
          Math.round(hours),
          (input.blockedBy ?? "AI Defender").slice(0, 120),
        ]
      : [
          ip.slice(0, 120),
          input.reason.slice(0, 300),
          input.source ?? "ai-auto-defense",
          (input.blockedBy ?? "AI Defender").slice(0, 120),
        ],
  );
  invalidateBlockedIpCache();
}

export async function unblockIpAddress(ipAddress: string): Promise<void> {
  const clean = ipAddress.trim();
  getInMemoryBlockedMap().delete(clean);
  globalThis.ipBurstWindow?.delete(clean);
  await ensureAiRow();
  await query("delete from blocked_ips where ip_address = $1", [clean]);
  invalidateBlockedIpCache();
}

export async function listBlockedIps(): Promise<BlockedIpRecord[]> {
  await ensureAiRow();
  const { rows } = await query<{
    ipAddress: string;
    reason: string;
    source: string;
    expiresAt: Date | string | null;
    blockedBy: string;
    createdAt: Date | string;
  }>(
    `select ip_address as "ipAddress",
            reason,
            source,
            expires_at as "expiresAt",
            blocked_by as "blockedBy",
            created_at as "createdAt"
     from blocked_ips
     where expires_at is null or expires_at > now()
     order by created_at desc`,
  );

  return rows.map((r) => ({
    ...r,
    expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : null,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
}

function stripDangerousHtml(value: string): string {
  return value
    .replace(/<\s*script\b[\s\S]*?<\/\s*script\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed)\b[^>]*>/gi, "")
    .replace(/\bon[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "")
    .trim();
}

function isSafeHttpOrRelativeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) {
    return !detectMaliciousPayload(trimmed, { checkTraversal: true });
  }
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      !detectMaliciousPayload(trimmed)
    );
  } catch {
    return false;
  }
}

const SETTINGS_URL_KEYS = new Set([
  "youtube",
  "facebook",
  "instagram",
  "whatsapp",
  "magazine",
  "playStoreUrl",
  "appStoreUrl",
  "iosDirectUrl",
]);

function isSettingsSnapshotClean(settings: Record<string, unknown>): boolean {
  for (const [k, v] of Object.entries(settings)) {
    if (typeof v !== "string") continue;
    if (SETTINGS_URL_KEYS.has(k)) {
      if (!isSafeHttpOrRelativeUrl(v)) return false;
    } else if (detectMaliciousPayload(v, { checkSql: false })) {
      return false;
    }
  }
  return true;
}

function isDesignSnapshotClean(design: Record<string, unknown>): boolean {
  const theme = (design.theme ?? {}) as Record<string, unknown>;
  if (
    typeof theme.customCss === "string" &&
    (detectMaliciousPayload(theme.customCss, { allowCss: true }) ||
      detectMaliciousPayload(theme.customCss, { checkSql: false }))
  ) {
    return false;
  }
  const elements = (design.elements ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  for (const override of Object.values(elements)) {
    if (!override || typeof override !== "object") continue;
    if (
      typeof override.text === "string" &&
      detectMaliciousPayload(override.text, { checkSql: false })
    ) {
      return false;
    }
    if (
      typeof override.imageUrl === "string" &&
      !isSafeHttpOrRelativeUrl(override.imageUrl)
    ) {
      return false;
    }
  }
  if (Array.isArray(design.customBlocks)) {
    for (const block of design.customBlocks as Array<Record<string, unknown>>) {
      for (const field of ["title", "body", "eyebrow", "badge", "buttonText"]) {
        const val = block[field];
        if (
          typeof val === "string" &&
          detectMaliciousPayload(val, { checkSql: false })
        ) {
          return false;
        }
      }
      for (const urlField of ["buttonUrl", "imageUrl"]) {
        const val = block[urlField];
        if (typeof val === "string" && !isSafeHttpOrRelativeUrl(val)) {
          return false;
        }
      }
    }
  }
  return true;
}

export async function captureKnownGoodSnapshot(
  kind: "settings" | "web-design",
  data: Record<string, unknown>,
): Promise<boolean> {
  try {
    await ensureAiRow();
    if (kind === "settings") {
      if (!isSettingsSnapshotClean(data)) return false;
      await query(
        `update security_ai_config
         set last_known_good_settings = $1::jsonb, updated_at = now()
         where id = 'default'`,
        [JSON.stringify(data)],
      );
      return true;
    }
    if (!isDesignSnapshotClean(data)) return false;
    await query(
      `update security_ai_config
       set last_known_good_design = $1::jsonb, updated_at = now()
       where id = 'default'`,
      [JSON.stringify(data)],
    );
    return true;
  } catch (error) {
    console.error("captureKnownGoodSnapshot failed:", error);
    return false;
  }
}

export async function autoHealTamperedContent(
  actor = "AI Auto-Defender",
): Promise<{ healedCount: number; actions: string[] }> {
  await ensureAiRow();
  const actions: string[] = [];
  let revalidatePublic = false;

  const snapRes = await query<{
    goodSettings: Record<string, unknown> | null;
    goodDesign: Record<string, unknown> | null;
  }>(
    `select last_known_good_settings as "goodSettings",
            last_known_good_design as "goodDesign"
     from security_ai_config
     where id = 'default'
     limit 1`,
  );
  const goodSettings =
    snapRes.rows[0]?.goodSettings &&
    typeof snapRes.rows[0].goodSettings === "object"
      ? snapRes.rows[0].goodSettings
      : {};
  const goodDesign =
    snapRes.rows[0]?.goodDesign &&
    typeof snapRes.rows[0].goodDesign === "object"
      ? snapRes.rows[0].goodDesign
      : {};

  // 1. Heal website_settings (prefer clean last-known-good snapshot over factory defaults)
  const settingsRes = await query<{ settings: Record<string, unknown> }>(
    "select settings from website_settings where id = 'default' limit 1",
  );
  if (settingsRes.rows[0]?.settings) {
    const current = { ...settingsRes.rows[0].settings };
    let changed = false;

    for (const [k, v] of Object.entries(current)) {
      if (typeof v !== "string") continue;
      if (SETTINGS_URL_KEYS.has(k)) {
        if (!isSafeHttpOrRelativeUrl(v)) {
          const snapVal = goodSettings[k];
          const safeSnap =
            typeof snapVal === "string" && isSafeHttpOrRelativeUrl(snapVal)
              ? snapVal
              : null;
          const fallback =
            safeSnap ??
            (k in DEFAULT_WEBSITE_SETTINGS
              ? DEFAULT_WEBSITE_SETTINGS[
                  k as keyof typeof DEFAULT_WEBSITE_SETTINGS
                ]
              : "");
          current[k] = fallback;
          changed = true;
          actions.push(
            safeSnap
              ? `Restored unsafe website_settings.${k} URL to last known-good snapshot.`
              : `Restored unsafe website_settings.${k} URL to safe default.`,
          );
        }
      } else if (detectMaliciousPayload(v, { checkSql: false })) {
        const snapVal = goodSettings[k];
        const safeSnap =
          typeof snapVal === "string" &&
          !detectMaliciousPayload(snapVal, { checkSql: false })
            ? snapVal
            : null;
        const cleaned = stripDangerousHtml(v);
        const fallback =
          k in DEFAULT_WEBSITE_SETTINGS
            ? DEFAULT_WEBSITE_SETTINGS[k as keyof typeof DEFAULT_WEBSITE_SETTINGS]
            : "";
        current[k] =
          safeSnap ??
          (cleaned && !detectMaliciousPayload(cleaned, { checkSql: false })
            ? cleaned
            : fallback);
        changed = true;
        actions.push(
          safeSnap
            ? `Restored website_settings.${k} from clean known-good snapshot.`
            : `Sanitized suspicious markup in website_settings.${k}.`,
        );
      }
    }

    if (changed) {
      await query(
        "update website_settings set settings = $1::jsonb, updated_by = $2, updated_at = now() where id = 'default'",
        [JSON.stringify(current), actor],
      );
      invalidateWebsiteSettingsCache();
      revalidatePublic = true;
    } else if (
      Object.keys(goodSettings).length === 0 &&
      isSettingsSnapshotClean(current)
    ) {
      void captureKnownGoodSnapshot("settings", current);
    }
  }

  // 2. Heal web_design_state (prefer clean last-known-good snapshot)
  const designRes = await query<{ design: Record<string, unknown> }>(
    "select design from web_design_state where id = 'default' limit 1",
  );
  if (designRes.rows[0]?.design) {
    const design = structuredClone(designRes.rows[0].design) as Record<
      string,
      unknown
    >;
    let changed = false;

    const goodTheme = (goodDesign.theme ?? {}) as Record<string, unknown>;
    const goodElements = (goodDesign.elements ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    const goodBlocksMap = new Map<string, Record<string, unknown>>();
    if (Array.isArray(goodDesign.customBlocks)) {
      for (const b of goodDesign.customBlocks as Array<Record<string, unknown>>) {
        if (typeof b?.id === "string") goodBlocksMap.set(b.id, b);
      }
    }

    const theme = (design.theme ?? {}) as Record<string, unknown>;
    if (
      typeof theme.customCss === "string" &&
      (detectMaliciousPayload(theme.customCss, { allowCss: true }) ||
        detectMaliciousPayload(theme.customCss, { checkSql: false }))
    ) {
      const snapCss = goodTheme.customCss;
      const safeCss =
        typeof snapCss === "string" &&
        !detectMaliciousPayload(snapCss, { allowCss: true }) &&
        !detectMaliciousPayload(snapCss, { checkSql: false })
          ? snapCss
          : "";
      theme.customCss = safeCss;
      design.theme = theme;
      changed = true;
      actions.push(
        safeCss
          ? "Restored web_design_state.theme.customCss from clean known-good snapshot."
          : "Removed dangerous CSS injection from web_design_state.theme.customCss.",
      );
    }

    const elements = (design.elements ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    for (const [elKey, override] of Object.entries(elements)) {
      if (!override || typeof override !== "object") continue;
      const goodEl = goodElements[elKey];
      if (
        typeof override.text === "string" &&
        detectMaliciousPayload(override.text, { checkSql: false })
      ) {
        const snapText = goodEl?.text;
        override.text =
          typeof snapText === "string" &&
          !detectMaliciousPayload(snapText, { checkSql: false })
            ? snapText
            : stripDangerousHtml(override.text);
        changed = true;
        actions.push(`Sanitized text override in web_design_state (${elKey}).`);
      }
      if (
        typeof override.imageUrl === "string" &&
        !isSafeHttpOrRelativeUrl(override.imageUrl)
      ) {
        const snapUrl = goodEl?.imageUrl;
        if (typeof snapUrl === "string" && isSafeHttpOrRelativeUrl(snapUrl)) {
          override.imageUrl = snapUrl;
        } else {
          delete override.imageUrl;
        }
        changed = true;
        actions.push(`Removed unsafe imageUrl override in web_design_state (${elKey}).`);
      }
    }

    if (Array.isArray(design.customBlocks)) {
      for (const block of design.customBlocks as Array<Record<string, unknown>>) {
        const goodBlock =
          typeof block.id === "string" ? goodBlocksMap.get(block.id) : undefined;
        for (const field of ["title", "body", "eyebrow", "badge", "buttonText"]) {
          const val = block[field];
          if (
            typeof val === "string" &&
            detectMaliciousPayload(val, { checkSql: false })
          ) {
            const snapVal = goodBlock?.[field];
            block[field] =
              typeof snapVal === "string" &&
              !detectMaliciousPayload(snapVal, { checkSql: false })
                ? snapVal
                : stripDangerousHtml(val);
            changed = true;
            actions.push(`Sanitized custom block field (${field}).`);
          }
        }
        for (const urlField of ["buttonUrl", "imageUrl"]) {
          const val = block[urlField];
          if (typeof val === "string" && !isSafeHttpOrRelativeUrl(val)) {
            const snapUrl = goodBlock?.[urlField];
            block[urlField] =
              typeof snapUrl === "string" && isSafeHttpOrRelativeUrl(snapUrl)
                ? snapUrl
                : "";
            changed = true;
            actions.push(`Cleared unsafe custom block URL (${urlField}).`);
          }
        }
      }
    }

    if (changed) {
      await query(
        "update web_design_state set design = $1::jsonb, updated_by = $2, updated_at = now() where id = 'default'",
        [JSON.stringify(design), actor],
      );
      invalidateWebDesignCache();
      revalidatePublic = true;
    } else if (
      Object.keys(goodDesign).length === 0 &&
      isDesignSnapshotClean(design)
    ) {
      void captureKnownGoodSnapshot("web-design", design);
    }
  }

  // 3. Heal notices
  const noticesRes = await query<{
    id: string;
    title: string;
    description: string;
    pdfUrl: string;
  }>(`select id, title, description, coalesce(pdf_url, '') as "pdfUrl" from notices`);
  for (const row of noticesRes.rows) {
    const badTitle = detectMaliciousPayload(row.title, { checkSql: false });
    const badDesc = detectMaliciousPayload(row.description, { checkSql: false });
    const badPdf = row.pdfUrl && !isSafeHttpOrRelativeUrl(row.pdfUrl);
    if (badTitle || badDesc || badPdf) {
      await query(
        "update notices set title = $1, description = $2, pdf_url = $3, updated_at = now() where id = $4",
        [
          badTitle ? stripDangerousHtml(row.title) || "School Notice" : row.title,
          badDesc ? stripDangerousHtml(row.description) : row.description,
          badPdf ? "" : row.pdfUrl,
          row.id,
        ],
      );
      actions.push(`Sanitized notice ${row.id}.`);
      revalidatePublic = true;
    }
  }

  // 4. Heal school_events
  const eventsRes = await query<{
    id: string;
    title: string;
    description: string;
    imageUrl: string;
  }>(
    `select id, title, description, coalesce(image_url, '') as "imageUrl" from school_events`,
  );
  for (const row of eventsRes.rows) {
    const badTitle = detectMaliciousPayload(row.title, { checkSql: false });
    const badDesc = detectMaliciousPayload(row.description, { checkSql: false });
    const badImg = row.imageUrl && !isSafeHttpOrRelativeUrl(row.imageUrl);
    if (badTitle || badDesc || badImg) {
      await query(
        "update school_events set title = $1, description = $2, image_url = $3, updated_at = now() where id = $4",
        [
          badTitle ? stripDangerousHtml(row.title) || "School Event" : row.title,
          badDesc ? stripDangerousHtml(row.description) : row.description,
          badImg ? "" : row.imageUrl,
          row.id,
        ],
      );
      actions.push(`Sanitized school event ${row.id}.`);
      revalidatePublic = true;
    }
  }

  // 5. Quarantine malicious payloads in admission_enquiries
  const enquiriesRes = await query<{
    id: string;
    name: string;
    subject: string;
    message: string;
  }>(
    `select id, name, subject, message from admission_enquiries order by created_at desc limit 200`,
  );
  for (const row of enquiriesRes.rows) {
    const badName = detectMaliciousPayload(row.name);
    const badSub = detectMaliciousPayload(row.subject);
    const badMsg = detectMaliciousPayload(row.message);
    if (badName || badSub || badMsg) {
      await query(
        "update admission_enquiries set name = $1, subject = $2, message = $3, updated_at = now() where id = $4",
        [
          badName ? stripDangerousHtml(row.name) || "[Sanitized]" : row.name,
          badSub ? stripDangerousHtml(row.subject) || "Enquiry" : row.subject,
          badMsg
            ? "[Malicious script/probe payload sanitized by AI Defender]"
            : row.message,
          row.id,
        ],
      );
      actions.push(`Quarantined suspicious payload in enquiry ${row.id}.`);
    }
  }

  if (revalidatePublic) {
    try {
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/notices");
      revalidatePath("/events");
    } catch {
      // Ignore if invoked outside a Next.js request context.
    }
  }

  if (actions.length > 0) {
    await logSecurityEvent({
      eventType: "AI_AUTO_REMEDIATED",
      severity: "high",
      actor,
      summary: `AI Defender automatically corrected ${actions.length} tampered/suspicious item(s)`,
      details: { actions },
      resolved: true,
    });
  }

  return { healedCount: actions.length, actions };
}

function buildSecurityAnalysisPrompt(
  report: SecurityAuditReport,
  blockedIps: BlockedIpRecord[],
): string {
  const sanitizedInput = {
    overallScore: report.overallScore,
    status: report.status,
    summary: report.summary,
    checks: report.checks.map((c) => ({
      id: c.id,
      category: c.category,
      status: c.status,
      summary: c.summary,
    })),
    tamperFindings: report.tamperFindings.slice(0, 15),
    suspiciousIps: report.suspiciousIps.slice(0, 10),
    activeBlockedIps: blockedIps.map((b) => ({
      ipAddress: b.ipAddress,
      reason: b.reason,
      source: b.source,
    })),
    adminAccounts: report.adminAccounts.map((a) => ({
      id: a.id,
      role: a.role,
      isActive: a.isActive,
      mustChangePassword: a.mustChangePassword,
      lastLoginAt: a.lastLoginAt,
    })),
    recentSecurityEvents: report.recentEvents.slice(0, 20).map((e) => ({
      eventType: e.eventType,
      severity: e.severity,
      ipAddress: e.ipAddress,
      path: e.path,
      summary: e.summary,
      resolved: e.resolved,
      createdAt: e.createdAt,
    })),
  };

  return [
    "You are an autonomous cyber-defense analyst protecting a CBSE school Next.js + PostgreSQL website.",
    "Analyze the following telemetry JSON and return ONLY valid JSON matching this schema:",
    "{",
    '  "threatLevel": "none" | "low" | "elevated" | "high" | "critical",',
    '  "headline": "Short 1-sentence status summary",',
    '  "analysis": "Clear 2-4 sentence technical & plain-English assessment of risks, hacking attempts, or clean status",',
    '  "recommendedActions": [',
    "    {",
    '      "actionType": "block_ip" | "sanitize_content" | "revoke_other_sessions" | "lock_admin" | "monitor",',
    '      "target": "IP address, admin id, or system component",',
    '      "reason": "Why this action is recommended",',
    '      "priority": "low" | "medium" | "high" | "critical"',
    "    }",
    "  ]",
    "}",
    "Rules:",
    "- Never recommend blocking 127.0.0.1 or ::1.",
    "- Never recommend locking superadmin accounts.",
    "- If telemetry is clean, return threatLevel 'none' or 'low' and a reassuring summary.",
    "Telemetry:",
    JSON.stringify(sanitizedInput),
  ].join("\n");
}

function parseAiJsonResponse(
  provider: "nvidia" | "deepseek",
  usedModel: string,
  rawText: string,
  report: SecurityAuditReport,
): Omit<AiThreatAnalysis, "executedDefenses"> {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const cleanedJson = withoutThink
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: Partial<AiThreatAnalysis>;
  try {
    parsed = JSON.parse(cleanedJson) as Partial<AiThreatAnalysis>;
  } catch {
    const startIdx = cleanedJson.indexOf("{");
    const endIdx = cleanedJson.lastIndexOf("}");
    if (startIdx >= 0 && endIdx > startIdx) {
      parsed = JSON.parse(
        cleanedJson.slice(startIdx, endIdx + 1),
      ) as Partial<AiThreatAnalysis>;
    } else {
      throw new Error(`${provider} response did not contain valid JSON.`);
    }
  }

  const validLevels = new Set(["none", "low", "elevated", "high", "critical"]);
  const providerName = provider === "deepseek" ? "DeepSeek" : "NVIDIA NIM";

  return {
    provider,
    model: usedModel,
    analyzedAt: new Date().toISOString(),
    threatLevel:
      typeof parsed.threatLevel === "string" &&
      validLevels.has(parsed.threatLevel)
        ? parsed.threatLevel
        : report.status === "critical"
          ? "critical"
          : report.status === "warning"
            ? "elevated"
            : "none",
    headline:
      typeof parsed.headline === "string" && parsed.headline.trim()
        ? parsed.headline.trim().slice(0, 240)
        : `${providerName} security assessment completed.`,
    analysis:
      typeof parsed.analysis === "string" && parsed.analysis.trim()
        ? parsed.analysis.trim().slice(0, 1500)
        : "No anomalies identified.",
    recommendedActions: Array.isArray(parsed.recommendedActions)
      ? parsed.recommendedActions.slice(0, 8)
      : [],
  };
}

async function callNvidiaSecurityModel(
  apiKey: string,
  model: AllowedNvidiaModel,
  report: SecurityAuditReport,
  blockedIps: BlockedIpRecord[],
): Promise<Omit<AiThreatAnalysis, "executedDefenses">> {
  const prompt = buildSecurityAnalysisPrompt(report, blockedIps);

  const candidates = Array.from(
    new Set<string>([
      model,
      "nvidia/nemotron-3-ultra-550b-a55b",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "nvidia/nemotron-3.5-bolt-e4b",
    ]),
  );

  let usedModel: string = model;
  let rawText = "";
  let lastError = "NVIDIA NIM API request failed.";

  for (const candidate of candidates) {
    try {
      const response = await nvidiaHttpsJsonIPv4<{
        choices?: Array<{
          message?: { content?: string };
        }>;
        detail?: string;
        title?: string;
        error?: { message?: string };
      }>(
        "POST",
        "/v1/chat/completions",
        apiKey,
        {
          model: candidate,
          messages: [
            {
              role: "system",
              content:
                "You are an autonomous cyber-defense analyst. Respond strictly with valid JSON matching the requested schema.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.2,
          top_p: 0.95,
          max_tokens: 1536,
          chat_template_kwargs: { enable_thinking: false },
          stream: false,
        },
        24000,
      );

      if (response.status === 200) {
        const text =
          response.data?.choices?.[0]?.message?.content?.trim() ?? "";
        if (text) {
          usedModel = candidate;
          rawText = text;
          break;
        }
        lastError = `NVIDIA model ${candidate} returned empty output.`;
        continue;
      }

      const apiMsg =
        response.data?.detail ||
        response.data?.error?.message ||
        response.data?.title ||
        response.rawText.slice(0, 200);
      lastError = `NVIDIA API HTTP ${response.status} (${candidate}): ${apiMsg}`;

      if (
        response.status === 404 ||
        response.status === 429 ||
        response.status === 503
      ) {
        continue;
      }
      throw new Error(lastError);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (
        lastError.includes("NVIDIA API HTTP 400") ||
        lastError.includes("NVIDIA API HTTP 401") ||
        lastError.includes("NVIDIA API HTTP 402") ||
        lastError.includes("NVIDIA API HTTP 403")
      ) {
        throw new Error(lastError);
      }
    }
  }

  if (!rawText) {
    throw new Error(lastError);
  }

  return parseAiJsonResponse("nvidia", usedModel, rawText, report);
}

async function callDeepSeekSecurityModel(
  apiKey: string,
  model: AllowedDeepSeekModel,
  report: SecurityAuditReport,
  blockedIps: BlockedIpRecord[],
): Promise<Omit<AiThreatAnalysis, "executedDefenses">> {
  const prompt = buildSecurityAnalysisPrompt(report, blockedIps);

  const candidates = Array.from(
    new Set<string>([
      model,
      "deepseek-flash",
      "deepseek-chat",
      "deepseek-v4-pro",
    ]),
  );

  let usedModel: string = model;
  let rawText = "";
  let lastError = "DeepSeek API request failed.";

  for (const candidate of candidates) {
    try {
      const response = await deepseekHttpsJsonIPv4<{
        choices?: Array<{
          message?: { content?: string };
        }>;
        error?: { message?: string; code?: string };
      }>(
        "POST",
        "/chat/completions",
        apiKey,
        {
          model: candidate,
          messages: [
            {
              role: "system",
              content:
                "You are an autonomous cyber-defense analyst. Respond strictly with valid JSON matching the requested schema.",
            },
            { role: "user", content: prompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.1,
          max_tokens: 1024,
        },
        20000,
      );

      if (response.status === 200) {
        const text = response.data?.choices?.[0]?.message?.content?.trim() ?? "";
        if (text) {
          usedModel = candidate;
          rawText = text;
          break;
        }
        lastError = `DeepSeek model ${candidate} returned empty output.`;
        continue;
      }

      const apiMsg =
        typeof response.data?.error?.message === "string"
          ? response.data.error.message
          : response.rawText.slice(0, 200);
      lastError = `DeepSeek API HTTP ${response.status} (${candidate}): ${apiMsg}`;

      if (
        response.status === 404 ||
        response.status === 429 ||
        response.status === 503
      ) {
        continue;
      }
      throw new Error(lastError);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (
        lastError.includes("DeepSeek API HTTP 400") ||
        lastError.includes("DeepSeek API HTTP 401") ||
        lastError.includes("DeepSeek API HTTP 402") ||
        lastError.includes("DeepSeek API HTTP 403")
      ) {
        throw new Error(lastError);
      }
    }
  }

  if (!rawText) {
    throw new Error(lastError);
  }

  return parseAiJsonResponse("deepseek", usedModel, rawText, report);
}

export async function runAiDefenseCycle(options: {
  actor?: string;
  runAi?: boolean;
  forceHeal?: boolean;
} = {}): Promise<{
  report: SecurityAuditReport;
  aiStatus: SecurityAiPublicStatus;
  executedDefenses: string[];
}> {
  const actor = options.actor || "AI Auto-Defender";
  const cfg = await getSecurityAiConfigRaw();
  const executedDefenses: string[] = [];

  let report = await runSecurityAudit();

  // Step 1: Auto-heal tampered content
  if ((cfg.autoHealContentEnabled || options.forceHeal) && report.tamperFindings.length > 0) {
    const healed = await autoHealTamperedContent(actor);
    if (healed.healedCount > 0) {
      executedDefenses.push(...healed.actions);
    }
  }

  // Step 2: Deterministic IP auto-blocking for aggressive external attackers
  if (cfg.autoDefendEnabled && cfg.autoBlockIpEnabled) {
    for (const ipRow of report.suspiciousIps) {
      if (isLoopbackIp(ipRow.ipAddress)) continue;
      if (ipRow.failedLogins24h >= 8 || ipRow.attackEvents7d >= 3) {
        const already = await isIpBlocked(ipRow.ipAddress);
        if (!already.blocked) {
          await blockIpAddress({
            ipAddress: ipRow.ipAddress,
            reason: `Auto-blocked by AI Defense (${ipRow.failedLogins24h} failed logins, ${ipRow.attackEvents7d} attack alerts)`,
            source: "ai-auto-defense",
            blockedBy: actor,
            durationHours: 24,
          });
          const msg = `Blocked suspicious external IP ${ipRow.ipAddress} for 24h.`;
          executedDefenses.push(msg);
          await logSecurityEvent({
            eventType: "AI_IP_BLOCKED",
            severity: "high",
            actor,
            ipAddress: ipRow.ipAddress,
            summary: msg,
            resolved: true,
          });
        }
      }
    }
  }

  const blockedIps = await listBlockedIps();
  let analysis: AiThreatAnalysis | null = null;

  const providerOrder: Array<"nvidia" | "deepseek"> = [];
  if (options.runAi !== false) {
    const orderedCandidates: Array<"nvidia" | "deepseek"> =
      cfg.preferredProvider === "deepseek"
        ? ["deepseek", "nvidia"]
        : ["nvidia", "deepseek"];

    for (const p of orderedCandidates) {
      if (p === "nvidia" && cfg.nvidiaApiKey) providerOrder.push(p);
      if (p === "deepseek" && cfg.deepseekApiKey) providerOrder.push(p);
    }
  }

  const providerErrors: string[] = [];

  if (providerOrder.length > 0) {
    for (const provider of providerOrder) {
      try {
        const aiResult =
          provider === "deepseek"
            ? await callDeepSeekSecurityModel(
                cfg.deepseekApiKey,
                cfg.deepSeekModel,
                report,
                blockedIps,
              )
            : await callNvidiaSecurityModel(
                cfg.nvidiaApiKey,
                cfg.nvidiaModel,
                report,
                blockedIps,
              );

        const providerLabel =
          provider === "deepseek"
            ? `DeepSeek (${aiResult.model})`
            : `NVIDIA (${aiResult.model})`;

        // Step 3: Safely execute high/critical AI-recommended defenses if Auto-Defend is ON
        if (cfg.autoDefendEnabled) {
          for (const rec of aiResult.recommendedActions) {
            if (rec.priority !== "high" && rec.priority !== "critical") continue;

            if (
              rec.actionType === "block_ip" &&
              cfg.autoBlockIpEnabled &&
              rec.target &&
              !isLoopbackIp(rec.target) &&
              /^[0-9a-fA-F:.]{3,64}$/.test(rec.target.trim())
            ) {
              const already = await isIpBlocked(rec.target);
              if (!already.blocked) {
                await blockIpAddress({
                  ipAddress: rec.target,
                  reason: `${providerLabel} AI Defense: ${rec.reason}`,
                  source: "ai-auto-defense",
                  blockedBy: providerLabel,
                  durationHours: 24,
                });
                const msg = `${providerLabel} blocked IP ${rec.target}: ${rec.reason}`;
                executedDefenses.push(msg);
                await logSecurityEvent({
                  eventType: "AI_IP_BLOCKED",
                  severity: "high",
                  actor: providerLabel,
                  ipAddress: rec.target,
                  summary: msg,
                  resolved: true,
                });
              }
            } else if (
              rec.actionType === "sanitize_content" &&
              cfg.autoHealContentEnabled
            ) {
              const healed = await autoHealTamperedContent(providerLabel);
              if (healed.healedCount > 0) {
                executedDefenses.push(...healed.actions);
              }
            } else if (
              rec.actionType === "lock_admin" &&
              cfg.autoLockSuspiciousAdmin &&
              rec.target
            ) {
              const targetAcc = report.adminAccounts.find(
                (a) =>
                  (a.id === rec.target || a.loginId === rec.target) &&
                  a.role !== "superadmin" &&
                  a.isActive,
              );
              if (targetAcc) {
                await query(
                  "update admins set is_active = false, session_valid_after = now(), updated_at = now() where id = $1",
                  [targetAcc.id],
                );
                invalidateAdminAuthCache(targetAcc.id);
                invalidateSecurityAuditCache();
                const msg = `${providerLabel} locked & revoked sessions for suspicious account ${targetAcc.name}.`;
                executedDefenses.push(msg);
                await logSecurityEvent({
                  eventType: "AI_ACCOUNT_LOCKED",
                  severity: "high",
                  actor: providerLabel,
                  summary: msg,
                  resolved: true,
                });
              }
            }
          }
        }

        const failoverNote =
          providerErrors.length > 0
            ? ` (Failover active after primary provider error: ${providerErrors[0]})`
            : "";

        analysis = {
          ...aiResult,
          analysis: `${aiResult.analysis}${failoverNote}`.slice(0, 1500),
          executedDefenses,
          ...(providerErrors.length > 0 ? { error: providerErrors.join(" | ") } : {}),
        };
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : `${provider} request failed.`;
        providerErrors.push(msg);
      }
    }

    if (!analysis) {
      const errorMsg = providerErrors.join(" | ") || "AI provider request failed.";
      const primaryModel =
        providerOrder[0] === "deepseek" ? cfg.deepSeekModel : cfg.nvidiaModel;
      analysis = {
        provider: "heuristic",
        model: primaryModel,
        analyzedAt: new Date().toISOString(),
        threatLevel:
          report.status === "critical"
            ? "critical"
            : report.status === "warning"
              ? "elevated"
              : "none",
        headline:
          executedDefenses.length > 0
            ? `Auto-Defender applied ${executedDefenses.length} defense action(s) (AI fallback).`
            : "Local heuristic defense scan completed (AI providers unreachable).",
        analysis: `AI API call fell back to deterministic defense rules (${errorMsg}). All local XSS/SQLi, RLS, tampering, and brute-force checks remain active.`,
        executedDefenses,
        recommendedActions: [],
        error: errorMsg,
      };
    }
  } else {
    analysis = {
      provider: "heuristic",
      model: "built-in-heuristic",
      analyzedAt: new Date().toISOString(),
      threatLevel:
        report.status === "critical"
          ? "critical"
          : report.status === "warning"
            ? "elevated"
            : "none",
      headline:
        executedDefenses.length > 0
          ? `Built-in Auto-Defender executed ${executedDefenses.length} protection action(s).`
          : report.status === "secure"
            ? "All checks clean. Add an NVIDIA NIM or DeepSeek API key to enable AI threat reasoning."
            : "Security warnings detected. Add an NVIDIA NIM or DeepSeek API key for AI-assisted triage.",
      analysis:
        "Built-in deterministic rules scanned all PostgreSQL RLS tables, admin hygiene, content/link tampering, and login telemetry.",
      executedDefenses,
      recommendedActions: [],
    };
  }

  await query(
    `update security_ai_config
     set last_ai_analysis = $1::jsonb,
         last_ai_run_at = now(),
         updated_at = now()
     where id = 'default'`,
    [JSON.stringify(analysis)],
  );
  invalidateSecurityAiConfigCache();

  const scanLabel =
    analysis.provider === "nvidia"
      ? "NVIDIA AI"
      : analysis.provider === "deepseek"
        ? "DeepSeek AI"
        : "Auto-Defender";

  await logSecurityEvent({
    eventType: "AI_DEFENSE_SCAN",
    severity:
      analysis.threatLevel === "critical" || analysis.threatLevel === "high"
        ? "high"
        : "info",
    actor,
    summary: `${scanLabel} scan: ${analysis.headline}`,
    details: {
      provider: analysis.provider,
      model: analysis.model,
      threatLevel: analysis.threatLevel,
      executedDefenses,
    },
    resolved: true,
  });

  if (executedDefenses.length > 0) {
    report = await runSecurityAudit();
  } else {
    const { rows: latestEvents } = await query<{
      id: string;
      eventType: string;
      severity: "info" | "warning" | "high" | "critical";
      actor: string;
      ipAddress: string;
      userAgent: string;
      path: string;
      summary: string;
      details: Record<string, unknown>;
      occurrenceCount: number;
      lastSeenAt: Date | string;
      resolved: boolean;
      resolvedBy: string;
      resolvedAt: Date | string | null;
      createdAt: Date | string;
    }>(
      `select id,
              event_type as "eventType",
              severity,
              actor,
              ip_address as "ipAddress",
              user_agent as "userAgent",
              path,
              summary,
              details,
              coalesce(occurrence_count, 1) as "occurrenceCount",
              last_seen_at as "lastSeenAt",
              resolved,
              resolved_by as "resolvedBy",
              resolved_at as "resolvedAt",
              created_at as "createdAt"
       from security_events
       order by last_seen_at desc
       limit 80`,
    );
    report = {
      ...report,
      scannedAt: new Date().toISOString(),
      recentEvents: latestEvents.map((r) => ({
        ...r,
        occurrenceCount: Number(r.occurrenceCount ?? 1),
        lastSeenAt: new Date(r.lastSeenAt).toISOString(),
        details: r.details && typeof r.details === "object" ? r.details : {},
        resolvedAt: r.resolvedAt ? new Date(r.resolvedAt).toISOString() : null,
        createdAt: new Date(r.createdAt).toISOString(),
      })),
    };
  }
  const aiStatus = await getSecurityAiPublicStatus();

  return { report, aiStatus, executedDefenses };
}

const ONE_STRIKE_ATTACK_EVENTS = new Set([
  "SCANNER_PROBE",
  "XSS_INJECTION_ATTEMPT",
  "SUSPICIOUS_INPUT",
  "ORIGIN_MISMATCH",
]);

export async function runFastLockdown(actor: string): Promise<{
  report: SecurityAuditReport;
  aiStatus: SecurityAiPublicStatus;
  blockedIps: BlockedIpRecord[];
  actionsExecuted: string[];
}> {
  await ensureAiRow();
  const actionsExecuted: string[] = [];

  // 1. Heal any tampered content, links, CSS, notices, events, enquiries
  const healed = await autoHealTamperedContent(actor);
  if (healed.healedCount > 0) {
    actionsExecuted.push(...healed.actions);
  }

  // 2. Block external attacking IPs from recent 24h high/critical alerts or >=5 failed logins
  const { rows: attackerIps } = await query<{
    ipAddress: string;
    totalEvents: string;
  }>(
    `select ip_address as "ipAddress",
            coalesce(sum(coalesce(occurrence_count, 1)), 0)::text as "totalEvents"
     from security_events
     where ip_address <> ''
       and last_seen_at > now() - interval '24 hours'
       and (
         severity in ('high', 'critical')
         or event_type in ('SCANNER_PROBE', 'XSS_INJECTION_ATTEMPT', 'ORIGIN_MISMATCH', 'SUSPICIOUS_INPUT')
       )
     group by ip_address`,
  );

  for (const row of attackerIps) {
    const ip = row.ipAddress.trim();
    if (!ip || isLoopbackIp(ip)) continue;
    const already = await isIpBlocked(ip);
    if (!already.blocked) {
      await blockIpAddress({
        ipAddress: ip,
        reason: `Fast Lockdown auto-block (${row.totalEvents} attack event(s) in 24h)`,
        source: "ai-auto-defense",
        blockedBy: actor,
        durationHours: 24,
      });
      actionsExecuted.push(`Blocked external attacker IP ${ip} for 24h.`);
    }
  }

  // 3. Revoke non-superadmin sessions without kicking out the acting Super Admin
  const revokedRes = await query<{ id: string }>(
    `update admins
     set session_valid_after = now(), updated_at = now()
     where role <> 'superadmin'
     returning id`,
  );
  if (revokedRes.rows.length > 0) {
    for (const row of revokedRes.rows) {
      invalidateAdminAuthCache(row.id);
    }
    invalidateSecurityAuditCache();
    actionsExecuted.push(
      `Revoked active sessions for ${revokedRes.rows.length} non-superadmin account(s).`,
    );
  }

  // 4. Mark all open security alerts resolved so score recovers cleanly
  const resolvedRes = await query<{ id: string }>(
    `update security_events
     set resolved = true,
         resolved_by = $1,
         resolved_at = now()
     where resolved = false
     returning id`,
    [actor],
  );
  if (resolvedRes.rows.length > 0) {
    actionsExecuted.push(
      `Marked ${resolvedRes.rows.length} open security alert(s) resolved.`,
    );
  }

  // 5. Log lockdown summary
  await logSecurityEvent({
    eventType: "AI_FAST_LOCKDOWN",
    severity: "info",
    actor,
    summary:
      actionsExecuted.length > 0
        ? `Fast Lockdown completed (${actionsExecuted.length} remediation step(s))`
        : "Fast Lockdown verified: site clean with zero open alerts",
    details: { actionsExecuted },
    resolved: true,
  });

  const [report, aiStatus, blockedIps] = await Promise.all([
    runSecurityAudit(),
    getSecurityAiPublicStatus(),
    listBlockedIps(),
  ]);

  return { report, aiStatus, blockedIps, actionsExecuted };
}

export async function triggerRealtimeAutoDefense(event: {
  eventType: string;
  severity?: string;
  actor?: string;
  ipAddress?: string;
}): Promise<void> {
  try {
    if (event.eventType.startsWith("AI_")) return;
    if (event.severity !== "high" && event.severity !== "critical" && event.eventType !== "UNAUTHORIZED_ACCESS") {
      return;
    }

    const cfg = await getSecurityAiConfigRaw();
    if (!cfg.autoDefendEnabled) return;

    const ip = (event.ipAddress ?? "").trim();

    // 1. 1-strike immediate block for high-confidence external exploit probes, 2-strike for other high/critical alerts
    if (
      cfg.autoBlockIpEnabled &&
      ip &&
      !isLoopbackIp(ip) &&
      (event.severity === "high" || event.severity === "critical")
    ) {
      const isOneStrike =
        event.severity === "critical" ||
        ONE_STRIKE_ATTACK_EVENTS.has(event.eventType);

      let shouldBlock = isOneStrike;
      let count = 1;
      if (!shouldBlock) {
        const { rows } = await query<{ cnt: string }>(
          `select coalesce(sum(coalesce(occurrence_count, 1)), 0)::text as cnt
           from security_events
           where ip_address = $1
             and severity in ('high', 'critical')
             and last_seen_at > now() - interval '30 minutes'`,
          [ip],
        );
        count = Number(rows[0]?.cnt ?? 0);
        shouldBlock = count >= 2;
      }

      if (shouldBlock) {
        const already = await isIpBlocked(ip);
        if (!already.blocked) {
          const reason = isOneStrike
            ? `1-strike immediate AI Defense block (${event.eventType})`
            : `Real-time AI Defense block after ${count} high-severity attack alerts (${event.eventType})`;
          markIpBlockedInMemory(ip, reason, Date.now() + 24 * 60 * 60 * 1000);
          const activeLabel =
            cfg.preferredProvider === "deepseek" && cfg.deepseekApiKey
              ? `DeepSeek (${cfg.deepSeekModel})`
              : cfg.nvidiaApiKey
                ? `NVIDIA (${cfg.nvidiaModel})`
                : cfg.deepseekApiKey
                  ? `DeepSeek (${cfg.deepSeekModel})`
                  : "AI Defender";
          await blockIpAddress({
            ipAddress: ip,
            reason,
            source: "ai-auto-defense",
            blockedBy: activeLabel,
            durationHours: 24,
          });
          await logSecurityEvent({
            eventType: "AI_IP_BLOCKED",
            severity: "high",
            actor: "AI Auto-Defender",
            ipAddress: ip,
            summary: `Automatically blocked attacking IP ${ip} for 24h after ${event.eventType}`,
            resolved: true,
          });
        }
      }
    }

    // 2. Auto-heal immediately on any XSS injection alert
    if (cfg.autoHealContentEnabled && event.eventType === "XSS_INJECTION_ATTEMPT") {
      await autoHealTamperedContent("AI Auto-Defender");
    }

    // 3. Auto-revoke suspicious non-superadmin sessions on repeated permission escalation
    if (
      cfg.autoLockSuspiciousAdmin &&
      event.eventType === "UNAUTHORIZED_ACCESS" &&
      event.actor
    ) {
      const { rows } = await query<{ cnt: string }>(
        `select coalesce(sum(coalesce(occurrence_count, 1)), 0)::text as cnt
         from security_events
         where event_type = 'UNAUTHORIZED_ACCESS'
           and actor = $1
           and last_seen_at > now() - interval '15 minutes'`,
        [event.actor],
      );
      if (Number(rows[0]?.cnt ?? 0) >= 4) {
        await query(
          `update admins
           set session_valid_after = now(), updated_at = now()
           where role <> 'superadmin'
             and (lower(coalesce(login_id, '')) = lower($1) or lower(email) = lower($1))`,
          [event.actor],
        );
        invalidateAdminAuthCache();
        invalidateSecurityAuditCache();
        await logSecurityEvent({
          eventType: "AI_SESSION_REVOKED",
          severity: "high",
          actor: "AI Auto-Defender",
          summary: `Revoked sessions for "${event.actor}" after repeated unauthorized access probes`,
          resolved: true,
        });
      }
    }

    // 4. Throttled background AI analysis on high/critical alerts (max once per 2 minutes)
    if (
      (cfg.nvidiaApiKey || cfg.deepseekApiKey) &&
      (event.severity === "high" || event.severity === "critical")
    ) {
      const nowMs = Date.now();
      const lastRunMs = Math.max(
        cfg.lastAiRunAt ? new Date(cfg.lastAiRunAt).getTime() : 0,
        globalThis.lastRealtimeAiCycleMs ?? 0,
      );
      if (nowMs - lastRunMs > 2 * 60 * 1000) {
        globalThis.lastRealtimeAiCycleMs = nowMs;
        void runAiDefenseCycle({
          actor: "AI Auto-Defender (Real-Time)",
          runAi: true,
        }).catch(() => {});
      }
    }
  } catch (err) {
    console.error("triggerRealtimeAutoDefense error:", err);
  }
}
