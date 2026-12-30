import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

/**
 * Stateless, Vercel-compatible durable event catch-up endpoint backed by PostgreSQL.
 * Guarantees no missed updates across serverless cold starts or multiple instances.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const afterId = Math.max(0, Number(req.nextUrl.searchParams.get("afterId") ?? "0") || 0);

  if (afterId === 0) {
    const latest = await query<{ max_id: string }>(
      `select coalesce(max(id), 0)::text as max_id from accounting_realtime_events`,
    );
    return NextResponse.json({
      success: true,
      lastId: Number(latest.rows[0]?.max_id ?? 0),
      events: [],
      serverTime: new Date().toISOString(),
    });
  }

  const { rows } = await query<{
    id: string;
    event_type: string;
    payload: Record<string, unknown>;
    created_at: string;
  }>(
    `select id::text, event_type, payload, created_at
     from accounting_realtime_events
     where id > $1
     order by id asc
     limit 50`,
    [afterId],
  );

  const lastId = rows.length > 0 ? Number(rows[rows.length - 1].id) : afterId;

  return NextResponse.json({
    success: true,
    lastId,
    events: rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      payload: r.payload,
      createdAt: r.created_at,
    })),
    serverTime: new Date().toISOString(),
  });
}
