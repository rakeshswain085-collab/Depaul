import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  actorHasPermission,
  createNotification,
  logAccountingAudit,
  publishRealtimeEvent,
  requireAccountingAuth,
} from "@/lib/accounting/auth";
import { toDecimalString } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const status = req.nextUrl.searchParams.get("status");
  const args: unknown[] = [];
  const where = status ? ((args.push(status)), `where status = $1`) : "";

  const { rows } = await query(
    `select * from accounting_approval_requests ${where} order by created_at desc limit 200`,
    args,
  );

  return NextResponse.json({ success: true, items: rows, correlationId: auth.correlationId });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "create");

  if (action === "create") {
    const auth = await requireAccountingAuth("finance.requests.create", req);
    if (!auth.ok) return auth.response;

    const requestType = String(body.requestType ?? "expense");
    const title = String(body.title ?? "").trim().slice(0, 200);
    const reason = String(body.reason ?? "").trim().slice(0, 2000);
    const requestedAmount = toDecimalString(body.requestedAmount);
    if (!title || !reason) {
      return NextResponse.json({ success: false, error: "Title and reason are required." }, { status: 400 });
    }

    const reqNumber = `APR-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const ins = await query<{ id: string }>(
      `insert into accounting_approval_requests (
        request_number, request_type, title, reason, requested_amount,
        status, submitted_by, submitted_by_name, student_id
      ) values ($1,$2,$3,$4,$5,'pending',$6,$7,$8) returning id`,
      [
        reqNumber,
        requestType,
        title,
        reason,
        requestedAmount,
        auth.actor.id,
        auth.actor.name,
        body.studentId ? String(body.studentId) : null,
      ],
    );
    const requestId = ins.rows[0].id;

    await query(
      `insert into accounting_approval_history (request_id, previous_status, new_status, actor_id, actor_name, comments)
       values ($1, null, 'pending', $2, $3, $4)`,
      [requestId, auth.actor.id, auth.actor.name, "Request submitted for approval"],
    );

    await createNotification({
      recipientRole: "principal",
      notificationType: "pending_approval",
      severity: "warning",
      title: `Approval Required: ${reqNumber}`,
      message: `${title} (₹${requestedAmount}) submitted by ${auth.actor.name}.`,
      linkHref: "/admin/dashboard/principal/approvals",
      entityRef: requestId,
    });

    await publishRealtimeEvent({
      eventType: "approval_updated",
      payload: { requestId, status: "pending", requestNumber: reqNumber },
    });

    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "approval.created",
      entityType: "accounting_approval_requests",
      entityId: requestId,
      correlationId: auth.correlationId,
      afterState: { reqNumber, requestType, title, requestedAmount },
    });

    return NextResponse.json({ success: true, id: requestId, requestNumber: reqNumber });
  }

  if (action === "approve" || action === "reject") {
    const auth = await requireAccountingAuth("finance.view", req);
    if (!auth.ok) return auth.response;

    const requestId = String(body.requestId ?? "");
    const comments = String(body.comments ?? "").trim().slice(0, 1000);
    const prevRes = await query<{ request_type: string; status: string; request_number: string; submitted_by: string | null }>(
      `select request_type, status, request_number, submitted_by from accounting_approval_requests where id = $1`,
      [requestId],
    );
    const prev = prevRes.rows[0];
    if (!prev) {
      return NextResponse.json({ success: false, error: "Approval request not found." }, { status: 404 });
    }

    const requiredPerm =
      prev.request_type === "refund" || prev.request_type === "fee_concession" || prev.request_type === "scholarship"
        ? "finance.refunds.approve"
        : "finance.expenses.approve";

    if (!actorHasPermission(auth.actor, requiredPerm)) {
      return NextResponse.json(
        { success: false, error: `Requires permission: ${requiredPerm}` },
        { status: 403 },
      );
    }

    const newStatus = action === "approve" ? "awaiting_tally_sync" : "rejected";
    await query(
      `update accounting_approval_requests set
         status = $1, reviewed_by = $2, reviewed_by_name = $3,
         reviewed_at = now(), review_comments = $4, updated_at = now()
       where id = $5`,
      [newStatus, auth.actor.id, auth.actor.name, comments, requestId],
    );

    await query(
      `insert into accounting_approval_history (request_id, previous_status, new_status, actor_id, actor_name, comments)
       values ($1,$2,$3,$4,$5,$6)`,
      [requestId, prev.status, newStatus, auth.actor.id, auth.actor.name, comments || action],
    );

    await createNotification({
      recipientUserId: prev.submitted_by,
      recipientRole: "accountant",
      notificationType: "approval_completed",
      severity: action === "approve" ? "success" : "warning",
      title: `Approval ${action === "approve" ? "Approved" : "Rejected"}: ${prev.request_number}`,
      message: comments || `Reviewed by ${auth.actor.name}.`,
      linkHref: "/admin/dashboard/accountant/approvals",
      entityRef: requestId,
    });

    await publishRealtimeEvent({
      eventType: "approval_updated",
      payload: { requestId, status: newStatus },
    });

    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: `approval.${action}`,
      entityType: "accounting_approval_requests",
      entityId: requestId,
      correlationId: auth.correlationId,
      beforeState: { status: prev.status },
      afterState: { status: newStatus, comments },
    });

    return NextResponse.json({ success: true, status: newStatus });
  }

  return NextResponse.json({ success: false, error: "Unsupported approval action" }, { status: 400 });
}
