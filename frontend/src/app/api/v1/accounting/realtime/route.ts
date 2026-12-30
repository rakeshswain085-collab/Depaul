import type { NextRequest } from "next/server";
import { query } from "@/lib/database";
import { requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const encoder = new TextEncoder();
  let lastId = Number(req.nextUrl.searchParams.get("lastEventId") ?? "0") || 0;

  if (lastId === 0) {
    const latest = await query<{ max_id: string }>(`select coalesce(max(id), 0)::text as max_id from accounting_realtime_events`).catch(
      () => ({ rows: [{ max_id: "0" }] }),
    );
    lastId = Number(latest.rows[0]?.max_id ?? 0);
  }

  let closed = false;
  req.signal.addEventListener("abort", () => {
    closed = true;
  });

  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ lastId, at: new Date().toISOString() })}\n\n`));

      const maxTicks = 12; // ~60s per SSE connection; EventSource reconnects automatically
      for (let tick = 0; tick < maxTicks && !closed; tick += 1) {
        await new Promise((r) => setTimeout(r, 5000));
        if (closed) break;

        try {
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
             limit 25`,
            [lastId],
          );

          for (const row of rows) {
            lastId = Math.max(lastId, Number(row.id));
            controller.enqueue(
              encoder.encode(
                `id: ${row.id}\nevent: accounting_update\ndata: ${JSON.stringify({
                  id: row.id,
                  eventType: row.event_type,
                  payload: row.payload,
                  createdAt: row.created_at,
                })}\n\n`,
              ),
            );
          }

          if (rows.length === 0) {
            controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`));
          }
        } catch {
          break;
        }
      }

      if (!closed) {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
