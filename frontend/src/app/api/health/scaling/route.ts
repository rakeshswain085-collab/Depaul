import { NextResponse } from "next/server";
import { getQueueStats } from "@/lib/job-queue";
import { getLoadBalancerStatus } from "@/lib/load-balancer";
import { pingRedis } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const [cache, queue] = await Promise.all([
    pingRedis(),
    getQueueStats().catch(() => ({
      backend: "postgres" as const,
      queuedCount: 0,
      runningCount: 0,
      failedCount24h: 0,
    })),
  ]);
  const loadBalancer = getLoadBalancerStatus();

  return NextResponse.json({
    success: cache.ok,
    cache: cache.mode,
    queue,
    loadBalancer,
  });
}
