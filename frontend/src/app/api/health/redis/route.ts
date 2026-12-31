import { NextResponse } from "next/server";
import { pingRedis } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await pingRedis();
  return NextResponse.json(
    {
      success: status.ok,
      cache: status.mode,
      configured: status.configured,
    },
    { status: status.ok ? 200 : 503 },
  );
}
