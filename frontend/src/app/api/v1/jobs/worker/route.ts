import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { enqueueBackgroundJob, getQueueStats, processQueuedJobs, type BackgroundJobType } from "@/lib/job-queue";
import { enforceRateLimit, verifyServerApiKey } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

const ALLOWED_JOB_TYPES = new Set<BackgroundJobType>([
  "cache_warm",
  "sync_retry",
  "reconciliation",
  "cleanup_stale_jobs",
]);

async function isAuthorizedWorkerOrSuperAdmin(req: NextRequest): Promise<boolean> {
  if (verifyServerApiKey(req, "JOB_WORKER_SECRET")) return true;
  const admin = await getCurrentAdmin(true);
  return Boolean(admin && admin.role === "superadmin");
}

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "jobs_status", 30, 60);
  if (limited) return limited;

  const authorized = await isAuthorizedWorkerOrSuperAdmin(req);
  if (!authorized) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const stats = await getQueueStats();
  return NextResponse.json({ success: true, queue: stats });
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "jobs_worker", 20, 60);
  if (limited) return limited;

  const authorized = await isAuthorizedWorkerOrSuperAdmin(req);
  if (!authorized) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "enqueue" | "process";
    jobType?: string;
    payload?: Record<string, unknown>;
    maxBatch?: number;
  };

  if (body.action === "enqueue") {
    const jobType = String(body.jobType ?? "") as BackgroundJobType;
    if (!ALLOWED_JOB_TYPES.has(jobType)) {
      return NextResponse.json({ success: false, error: "Invalid jobType." }, { status: 400 });
    }
    const enq = await enqueueBackgroundJob({ jobType, payload: body.payload });
    return NextResponse.json({ success: true, ...enq }, { status: 202 });
  }

  const result = await processQueuedJobs(Number(body.maxBatch ?? 5) || 5);
  return NextResponse.json({ success: true, ...result });
}
