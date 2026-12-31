import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { limit } from "@/lib/operations";
import { trustedSource } from "@/lib/gateway";

export const dynamic = "force-dynamic";

const NVIDIA_INVOKE_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const DEFAULT_MODEL = "moonshotai/kimi-k3.1-pro";
const ALLOWED_MODELS = new Set([
  "moonshotai/kimi-k3.1-pro",
  "meta/llama-3.3-70b-instruct",
  "nvidia/llama-3.1-nemotron-70b-instruct",
]);
const MAX_PROMPT_CHARS = 4_000;
const MAX_OUTPUT_TOKENS = 4_096;
const REQUEST_TIMEOUT_MS = 30_000;

function isSafePublicHttpsImageUrl(raw: string): boolean {
  if (!raw || raw.length > 1000) return false;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.startsWith("[")
  ) {
    return false;
  }
  return true;
}

export async function POST(req: NextRequest) {
  const correlationId = `ai_${crypto.randomUUID()}`;
  const admin = await getCurrentAdmin(true);
  if (!admin) {
    return NextResponse.json(
      { success: false, error: "Authentication required", correlationId },
      { status: 401 },
    );
  }

  // Shared DB-backed rate limits: per account + per source IP
  const source = trustedSource(req) || "unknown";
  const [userAllowed, ipAllowed] = await Promise.all([
    limit("ai_chat_user", admin.id, 10, 60),
    limit("ai_chat_ip", source, 20, 60),
  ]).catch(() => [false, false]);

  if (!userAllowed || !ipAllowed) {
    return NextResponse.json(
      { success: false, error: "Too many AI requests. Please wait a minute.", correlationId },
      { status: 429 },
    );
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { success: false, error: "AI service is not configured on the server.", correlationId },
      { status: 503 },
    );
  }

  let body: {
    prompt?: string;
    imageUrl?: string;
    model?: string;
    stream?: boolean;
    maxTokens?: number;
    reasoningEffort?: "low" | "medium" | "high";
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload", correlationId },
      { status: 400 },
    );
  }

  const prompt = String(body.prompt ?? "").trim();
  if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
    return NextResponse.json(
      { success: false, error: `Prompt must be between 1 and ${MAX_PROMPT_CHARS} characters.`, correlationId },
      { status: 400 },
    );
  }

  const requestedModel = body.model?.trim() || DEFAULT_MODEL;
  if (!ALLOWED_MODELS.has(requestedModel)) {
    return NextResponse.json(
      { success: false, error: "Requested AI model is not permitted.", correlationId },
      { status: 400 },
    );
  }

  const content: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: prompt }];

  if (typeof body.imageUrl === "string" && body.imageUrl.trim()) {
    const cleanUrl = body.imageUrl.trim();
    if (!isSafePublicHttpsImageUrl(cleanUrl)) {
      return NextResponse.json(
        { success: false, error: "Image URL must be a valid public HTTPS address.", correlationId },
        { status: 400 },
      );
    }
    content.push({
      type: "image_url",
      image_url: { url: cleanUrl },
    });
  }

  const stream = Boolean(body.stream ?? false);
  const effort =
    body.reasoningEffort === "medium" || body.reasoningEffort === "high"
      ? body.reasoningEffort
      : "low";

  const payload = {
    messages: [{ role: "user", content }],
    model: requestedModel,
    max_tokens: Math.min(MAX_OUTPUT_TOKENS, Math.max(128, Number(body.maxTokens ?? 2048) || 2048)),
    seed: 0,
    stream,
    reasoning_effort: effort,
  };

  try {
    const upstream = await fetch(NVIDIA_INVOKE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: stream ? "text/event-stream" : "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { success: false, error: "AI provider rejected the request.", correlationId },
        { status: upstream.status >= 500 ? 502 : 400 },
      );
    }

    if (stream && upstream.body) {
      return new NextResponse(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Content-Type-Options": "nosniff",
          "x-correlation-id": correlationId,
        },
      });
    }

    const data = await upstream.json();
    return NextResponse.json(
      { success: true, data, correlationId },
      { headers: { "x-correlation-id": correlationId } },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to reach AI service. Please try again later.", correlationId },
      { status: 502 },
    );
  }
}
