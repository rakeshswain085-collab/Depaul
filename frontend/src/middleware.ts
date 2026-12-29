import { NextResponse } from "next/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function middleware() {
  if (!API_URL) {
    return NextResponse.next();
  }

  try {
    const res = await fetch(`${API_URL}/api/v1/public/server-status`, {
      cache: "no-store",
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.lockdown) {
        const reason =
          typeof data.reason === "string" && data.reason.trim()
            ? escapeHtml(data.reason.trim())
            : "Under security protection. Please check back shortly.";

        return new NextResponse(
          `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Website Temporarily Closed</title>
  </head>
  <body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;background:#f8fafc;color:#0f172a;">
    <main style="max-width:480px;">
      <h1>Website Temporarily Closed</h1>
      <p>${reason}</p>
    </main>
  </body>
</html>`,
          {
            status: 503,
            headers: { "content-type": "text/html; charset=utf-8" },
          }
        );
      }
    }
  } catch {
    // Keep site reachable if status API is briefly unreachable
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
