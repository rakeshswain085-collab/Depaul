import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const [items, prefs] = await Promise.all([
    query(
      `select id, notification_type, severity, title, message, link_href, is_read, read_at, created_at
       from accounting_notifications
       where recipient_user_id is null or recipient_user_id = $1
       order by created_at desc limit 100`,
      [auth.actor.id],
    ),
    query(
      `select in_app_enabled, email_enabled, muted_types
       from accounting_notification_preferences where user_id = $1`,
      [auth.actor.id],
    ),
  ]);

  const unreadCount = items.rows.filter((r) => !r.is_read).length;

  return NextResponse.json({
    success: true,
    items: items.rows,
    unreadCount,
    preferences: prefs.rows[0] ?? { in_app_enabled: true, email_enabled: false, muted_types: [] },
    correlationId: auth.correlationId,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "mark_read");

  if (action === "mark_all_read") {
    await query(
      `update accounting_notifications set is_read = true, read_at = now()
       where not is_read and (recipient_user_id is null or recipient_user_id = $1)`,
      [auth.actor.id],
    );
    return NextResponse.json({ success: true });
  }

  if (action === "mark_read" && body.id) {
    await query(
      `update accounting_notifications set is_read = true, read_at = now() where id = $1`,
      [String(body.id)],
    );
    return NextResponse.json({ success: true });
  }

  if (action === "save_preferences") {
    await query(
      `insert into accounting_notification_preferences (user_id, in_app_enabled, email_enabled, muted_types, updated_at)
       values ($1,$2,$3,$4::text[],now())
       on conflict (user_id) do update set
         in_app_enabled = excluded.in_app_enabled,
         email_enabled = excluded.email_enabled,
         muted_types = excluded.muted_types,
         updated_at = now()`,
      [
        auth.actor.id,
        Boolean(body.inAppEnabled ?? true),
        Boolean(body.emailEnabled ?? false),
        Array.isArray(body.mutedTypes) ? body.mutedTypes.map(String) : [],
      ],
    );
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
}
