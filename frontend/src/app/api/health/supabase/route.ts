import { NextResponse } from "next/server";
import { query } from "@/lib/database";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await query("select 1");

    return NextResponse.json({
      success: true,
      database: "Supabase PostgreSQL",
      message: "Supabase Postgres connected successfully",
    });
  } catch (error) {
    console.error("Supabase Postgres connection failed:", error);

    return NextResponse.json(
      {
        success: false,
        database: "Supabase PostgreSQL",
        message: "Supabase Postgres connection failed.",
      },
      { status: 500 },
    );
  }
}
