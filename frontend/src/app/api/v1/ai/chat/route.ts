import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NVIDIA_INVOKE_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const DEFAULT_MODEL = "moonshotai/kimi-k3.1-pro";

export async function POST(req: NextRequest) {
  const admin = await getCurrentAdmin(true);
  if (!admin) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { success: false, error: "NVIDIA_API_KEY is not configured in server environment variables." },
      { status: 500 },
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
    return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
  }

  const prompt = String(body.prompt ?? "").trim();
  if (!prompt) {
    return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
  }

  const content: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: prompt }];

  if (body.imageUrl && /^https:\/\//i.test(body.imageUrl)) {
    content.push({
      type: "image_url",
      image_url: { url: body.imageUrl },
    });
  }

  const stream = Boolean(body.stream ?? false);
  const payload = {
    messages: [{ role: "user", content }],
    model: body.model?.trim() || DEFAULT_MODEL,
    max_tokens: Math.min(16384, Math.max(128, Number(body.maxTokens ?? 4096) || 4096)),
    seed: 0,
    stream,
    reasoning_effort: body.reasoningEffort ?? "low",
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
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => "");
      return NextResponse.json(
        { success: false, error: `NVIDIA API error (${upstream.status})`, details: errText.slice(0, 500) },
        { status: upstream.status },
      );
    }

    if (stream && upstream.body) {
      return new NextResponse(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const data = await upstream.json();
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to reach NVIDIA API" },
      { status: 502 },
    );
  }
}
