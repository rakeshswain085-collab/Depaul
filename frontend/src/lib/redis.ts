import "server-only";

/**
 * Lightweight, serverless-safe Redis cache layer (Upstash REST API).
 * - Uses HTTPS REST (zero persistent TCP sockets — ideal for Vercel Serverless).
 * - Automatically falls back to bounded in-memory TTL cache when
 *   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not configured
 *   or if Redis is temporarily unreachable (fail-open so pages never break).
 */

type MemoryEntry = { value: string; expiresAt: number };

declare global {
  // eslint-disable-next-line no-var
  var __depaulMemoryCache: Map<string, MemoryEntry> | undefined;
}

const REDIS_TIMEOUT_MS = 2_500;
const MAX_MEMORY_ENTRIES = 250;

function getConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "") || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || "";
  if (!url || !token || !/^https:\/\//i.test(url)) return null;
  return { url, token };
}

export function isRedisConfigured(): boolean {
  return getConfig() !== null;
}

function getMemStore(): Map<string, MemoryEntry> {
  return (globalThis.__depaulMemoryCache ??= new Map());
}

function memGet<T>(key: string): T | null {
  const store = getMemStore();
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  try {
    return JSON.parse(entry.value) as T;
  } catch {
    store.delete(key);
    return null;
  }
}

function memSet<T>(key: string, value: T, ttlSeconds: number): void {
  const store = getMemStore();
  if (store.size >= MAX_MEMORY_ENTRIES) {
    // Evict expired entries first; if still full, clear oldest
    const now = Date.now();
    for (const [k, v] of store.entries()) {
      if (v.expiresAt <= now) store.delete(k);
    }
    if (store.size >= MAX_MEMORY_ENTRIES) store.clear();
  }
  store.set(key, {
    value: JSON.stringify(value),
    expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
  });
}

async function redisCommand<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const cfg = getConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: T };
    return data.result ?? null;
  } catch {
    return null;
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  // Fast L1 in-memory check first (0 ms)
  const local = memGet<T>(key);
  if (local !== null) return local;

  if (!isRedisConfigured()) return null;

  const raw = await redisCommand<string | null>(["GET", key]);
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as T;
    // Populate short L1 cache (10s) to avoid repeating REST round-trip inside same container
    memSet(key, parsed, 10);
    return parsed;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds: number,
): Promise<void> {
  const ttl = Math.max(1, Math.floor(ttlSeconds));
  memSet(key, value, ttl);

  if (!isRedisConfigured()) return;
  try {
    await redisCommand(["SET", key, JSON.stringify(value), "EX", ttl]);
  } catch {
    // Fail-open: memory cache still holds the entry
  }
}

export async function cacheDel(keys: string[]): Promise<void> {
  const store = getMemStore();
  for (const k of keys) store.delete(k);

  if (!isRedisConfigured() || keys.length === 0) return;
  await redisCommand(["DEL", ...keys]);
}

export async function cacheWrap<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;
  const fresh = await fetcher();
  await cacheSet(key, fresh, ttlSeconds);
  return fresh;
}

export async function pingRedis(): Promise<{
  configured: boolean;
  mode: "upstash-rest" | "memory-fallback";
  ok: boolean;
}> {
  if (!isRedisConfigured()) {
    return { configured: false, mode: "memory-fallback", ok: true };
  }
  const pong = await redisCommand<string>(["PING"]);
  return {
    configured: true,
    mode: "upstash-rest",
    ok: pong === "PONG",
  };
}

type CounterEntry = { count: number; resetAt: number };

declare global {
  // eslint-disable-next-line no-var
  var __depaulRateLimitMem: Map<string, CounterEntry> | undefined;
}

/**
 * Distributed fixed-window rate limiter using Upstash Redis REST (zero DB load!).
 * Automatically falls back to a bounded in-memory counter when Redis is not configured.
 * Returns { allowed, remaining, retryAfterSeconds }.
 */
export async function rateLimit(
  namespace: string,
  identifier: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const safeId = (identifier || "unknown").trim().slice(0, 120);
  const windowSec = Math.max(1, Math.floor(windowSeconds));
  const limit = Math.max(1, Math.floor(maxRequests));
  const key = `rl:${namespace}:${safeId}`;

  if (isRedisConfigured()) {
    const count = await redisCommand<number>(["INCR", key]);
    if (typeof count === "number") {
      if (count === 1) {
        await redisCommand(["EXPIRE", key, windowSec]);
      }
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        retryAfterSeconds: count <= limit ? 0 : windowSec,
      };
    }
  }

  // In-memory fallback (fail-open if Redis unreachable)
  const store = (globalThis.__depaulRateLimitMem ??= new Map());
  const now = Date.now();
  if (store.size > 1000) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) store.delete(k);
    }
    if (store.size > 1000) store.clear();
  }

  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: existing.count <= limit ? 0 : retryAfterSeconds,
  };
}
