import { NextResponse } from "next/server";
import { getWebsiteSettings } from "@/lib/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getWebsiteSettings();
  return NextResponse.json(
    { success: true, settings },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    },
  );
}
