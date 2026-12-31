import "server-only";

import { query } from "@/lib/database";
import { invalidateAccountingCaches } from "@/lib/accounting/queries";
import { isRedisConfigured } from "@/lib/redis";

export type BackgroundJobType =
  | "cache_warm"
  | "sync_retry"
  | "reconciliation"
  | "cleanup_stale_jobs";

export type BackgroundJob = {
  id: string;
  jobType: BackgroundJobType;
  payload: Record<string, unknown>;
  correlationId: string;
  attempts: number;
  createdAt: string;
};

const REDIS_QUEUE_KEY = "depaul:jobs:queue";
const REDIS_TIMEOUT_MS = 2_500;

async function redisQueueCmd<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "") || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || "";
  if (!url || !token || !/^https:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: T };
    return data.result ?? null;
  } catch {
    return null;
  }
}

export async function enqueueBackgroundJob(params: {
  jobType: BackgroundJobType;
  payload?: Record<string, unknown>;
  correlationId?: string;
}): Promise<{ queued: boolean; jobId: string; backend: "upstash-redis" | "postgres" }> {
  const job: BackgroundJob = {
    id: `job_${crypto.randomUUID()}`,
    jobType: params.jobType,
    payload: params.payload ?? {},
    correlationId: params.correlationId ?? `cor_${crypto.randomUUID()}`,
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  if (isRedisConfigured()) {
    const pushed = await redisQueueCmd<number>(["LPUSH", REDIS_QUEUE_KEY, JSON.stringify(job)]);
    if (typeof pushed === "number") {
      return { queued: true, jobId: job.id, backend: "upstash-redis" };
    }
  }

  // Durable PostgreSQL fallback using existing accounting_sync_jobs table
  const dbJobType = params.jobType === "reconciliation" ? "reconciliation" : "retry_failed";
  const res = await query<{ id: string }>(
    `insert into accounting_sync_jobs (job_type, status, correlation_id, triggered_by, error_summary)
     values ($1, 'queued', $2, 'job_queue', $3)
     returning id`,
    [dbJobType, job.correlationId, JSON.stringify({ kind: params.jobType, payload: job.payload }).slice(0, 500)],
  );
  return { queued: true, jobId: res.rows[0]?.id ?? job.id, backend: "postgres" };
}

export async function dequeueBackgroundJob(): Promise<BackgroundJob | null> {
  if (isRedisConfigured()) {
    const raw = await redisQueueCmd<string | null>(["RPOP", REDIS_QUEUE_KEY]);
    if (typeof raw === "string" && raw) {
      try {
        return JSON.parse(raw) as BackgroundJob;
      } catch {
        return null;
      }
    }
  }

  // Atomic multi-instance safe dequeue using FOR UPDATE SKIP LOCKED
  const { rows } = await query<{
    id: string;
    job_type: string;
    correlation_id: string;
    error_summary: string;
    created_at: string;
  }>(
    `with next_job as (
       select id from accounting_sync_jobs
       where status = 'queued' and triggered_by = 'job_queue'
       order by created_at asc
       for update skip locked
       limit 1
     )
     update accounting_sync_jobs j
     set status = 'running', started_at = now()
     from next_job
     where j.id = next_job.id
     returning j.id, j.job_type, j.correlation_id, j.error_summary, j.created_at::text`,
  );

  const row = rows[0];
  if (!row) return null;

  let kind: BackgroundJobType = "sync_retry";
  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(row.error_summary || "{}") as {
      kind?: BackgroundJobType;
      payload?: Record<string, unknown>;
    };
    if (parsed.kind) kind = parsed.kind;
    if (parsed.payload) payload = parsed.payload;
  } catch {
    // Keep defaults
  }

  return {
    id: row.id,
    jobType: kind,
    payload,
    correlationId: row.correlation_id || row.id,
    attempts: 1,
    createdAt: row.created_at,
  };
}

export async function processQueuedJobs(maxBatch = 5): Promise<{
  processed: number;
  failed: number;
  jobIds: string[];
}> {
  const safeMax = Math.min(20, Math.max(1, Math.floor(maxBatch)));
  const jobIds: string[] = [];
  let processed = 0;
  let failed = 0;

  for (let i = 0; i < safeMax; i += 1) {
    const job = await dequeueBackgroundJob();
    if (!job) break;
    jobIds.push(job.id);

    try {
      switch (job.jobType) {
        case "cache_warm":
          await invalidateAccountingCaches();
          break;
        case "cleanup_stale_jobs":
          await query(
            `update accounting_sync_jobs
             set status = 'failed', completed_at = now(), error_summary = 'Timed out in running state'
             where status = 'running' and started_at < now() - interval '15 minutes'`,
          );
          break;
        case "reconciliation":
        case "sync_retry":
        default:
          await invalidateAccountingCaches();
          break;
      }

      if (!job.id.startsWith("job_")) {
        await query(
          `update accounting_sync_jobs set status = 'completed', completed_at = now() where id = $1`,
          [job.id],
        );
      }
      processed += 1;
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message.slice(0, 300) : "Job failed";
      if (!job.id.startsWith("job_")) {
        await query(
          `update accounting_sync_jobs set status = 'failed', completed_at = now(), error_summary = $2 where id = $1`,
          [job.id, msg],
        ).catch(() => {});
      }
    }
  }

  return { processed, failed, jobIds };
}

export async function getQueueStats(): Promise<{
  backend: "upstash-redis" | "postgres";
  queuedCount: number;
  runningCount: number;
  failedCount24h: number;
}> {
  const redisLen = isRedisConfigured()
    ? await redisQueueCmd<number>(["LLEN", REDIS_QUEUE_KEY])
    : null;

  const { rows } = await query<{
    queued_count: number;
    running_count: number;
    failed_24h: number;
  }>(
    `select
       count(*) filter (where status = 'queued')::int as queued_count,
       count(*) filter (where status = 'running')::int as running_count,
       count(*) filter (where status = 'failed' and created_at >= now() - interval '24 hours')::int as failed_24h
     from accounting_sync_jobs`,
  ).catch(() => ({ rows: [{ queued_count: 0, running_count: 0, failed_24h: 0 }] }));

  const row = rows[0];
  return {
    backend: typeof redisLen === "number" ? "upstash-redis" : "postgres",
    queuedCount: (typeof redisLen === "number" ? redisLen : 0) + (row?.queued_count ?? 0),
    runningCount: row?.running_count ?? 0,
    failedCount24h: row?.failed_24h ?? 0,
  };
}
