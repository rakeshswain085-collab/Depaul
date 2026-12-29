import { NextResponse } from "next/server";
import { getCampusFacilities } from "@/lib/campus-facilities";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const facilities = await getCampusFacilities();
    return NextResponse.json(
      { success: true, facilities },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("Public campus-facilities GET failed:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load campus facilities." },
      { status: 500 },
    );
  }
}
