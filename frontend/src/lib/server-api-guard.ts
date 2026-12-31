import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "./redis";

/**
 * Server-only helper to verify private API keys using constant-time SHA-256 comparison
 * and enforce per-IP rate limiting (never exposes keys to frontend bundles).
 */
export function verifyServerApiKey(
  req: Request | NextRequest,
  envVarName: string,
  headerName = "x-api-key",
): boolean {
  const expected = process.env[envVarName]?.trim();
  if (!expected) return false;

  const provided =
    req.headers.get(headerName)?.trim() ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";

  if (!provided) return false;

  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function getRateLimitClientKey(req: Request | NextRequest): string {
  const xRealIp = req.headers.get("x-real-ip")?.trim();
  if (xRealIp) return xRealIp.slice(0, 80);
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    // Prefer rightmost platform-appended IP when multiple values exist
    if (parts.length > 0) return parts[parts.length - 1].slice(0, 80);
  }
  return "unknown";
}

export async function enforceRateLimit(
  req: Request | NextRequest,
  namespace: string,
  maxRequests: number,
  windowSeconds: number,
  customKey?: string,
): Promise<NextResponse | null> {
  const key = customKey || getRateLimitClientKey(req);
  const res = await rateLimit(namespace, key, maxRequests, windowSeconds);
  if (res.allowed) return null;

  return NextResponse.json(
    {
      success: false,
      error: "Too many requests. Please slow down and try again shortly.",
      code: "RATE_LIMITED",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(res.retryAfterSeconds),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}
