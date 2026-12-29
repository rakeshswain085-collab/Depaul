import { NextResponse } from "next/server";
import { getWebDesignRecord } from "@/lib/web-design";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const record = await getWebDesignRecord();
    return NextResponse.json(
      {
        success: true,
        design: record.design,
        updatedAt: record.updatedAt,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/web-design failed:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load web design." },
      { status: 500 },
    );
  }
}
