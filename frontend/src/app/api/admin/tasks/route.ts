import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/database";
import { requireAdminAuthorization } from "@/lib/auth";
import {
  ADMIN_PERMISSION_KEYS,
  normalizePermissions,
  type AdminPermissionKey,
} from "@/lib/admin-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TaskStatus = "Pending" | "In Progress" | "Completed";
type TaskPriority = "Low" | "Normal" | "High" | "Urgent";

type TaskRow = {
  id: string;
  title: string;
  description: string;
  permissionKey: string;
  assignedTo: string;
  assignedToName: string;
  assignedToLoginId: string;
  assignedBy: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: Date | string | null;
  completedAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

const VALID_PRIORITIES = new Set<string>(["Low", "Normal", "High", "Urgent"]);
const VALID_STATUSES = new Set<string>(["Pending", "In Progress", "Completed"]);
const VALID_PERMISSIONS = new Set<string>(ADMIN_PERMISSION_KEYS);

const TASK_SELECT = `
  t.id,
  t.title,
  t.description,
  t.permission_key as "permissionKey",
  t.assigned_to as "assignedTo",
  coalesce(a.name, '') as "assignedToName",
  coalesce(nullif(a.login_id, ''), a.email, '') as "assignedToLoginId",
  t.assigned_by as "assignedBy",
  t.priority,
  t.status,
  t.due_date as "dueDate",
  t.completed_at as "completedAt",
  t.created_at as "createdAt",
  t.updated_at as "updatedAt"
`;

function serializeTask(row: TaskRow) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    permissionKey: row.permissionKey,
    assignedTo: row.assignedTo,
    assignedToName: row.assignedToName,
    assignedToLoginId: row.assignedToLoginId,
    assignedBy: row.assignedBy,
    priority: row.priority,
    status: row.status,
    dueDate: row.dueDate
      ? new Date(row.dueDate).toISOString().slice(0, 10)
      : "",
    completedAt: row.completedAt
      ? new Date(row.completedAt).toISOString()
      : null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function GET() {
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;

    const isSuperAdmin = auth.admin.role === "superadmin";

    const { rows } = isSuperAdmin
      ? await query<TaskRow>(
          `select ${TASK_SELECT}
           from admin_tasks t
           left join admins a on a.id = t.assigned_to
           order by
             case t.status when 'Pending' then 0 when 'In Progress' then 1 else 2 end,
             t.created_at desc`,
        )
      : await query<TaskRow>(
          `select ${TASK_SELECT}
           from admin_tasks t
           left join admins a on a.id = t.assigned_to
           where t.assigned_to = $1
           order by
             case t.status when 'Pending' then 0 when 'In Progress' then 1 else 2 end,
             t.created_at desc`,
          [auth.admin.id],
        );

    return NextResponse.json(
      { success: true, tasks: rows.map(serializeTask) },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/tasks failed:", error);
    return errorResponse("Unable to load tasks.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const assignedTo =
      typeof body.assignedTo === "string" ? body.assignedTo.trim() : "";
    const permissionKey =
      typeof body.permissionKey === "string" &&
      VALID_PERMISSIONS.has(body.permissionKey)
        ? body.permissionKey
        : "";
    const priority =
      typeof body.priority === "string" && VALID_PRIORITIES.has(body.priority)
        ? (body.priority as TaskPriority)
        : "Normal";
    const dueDate =
      typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
        ? body.dueDate
        : null;
    const grantPermission = body.grantPermission !== false;

    if (!title || title.length > 200) {
      return errorResponse("Enter a task title (max 200 characters).");
    }
    if (description.length > 2000) {
      return errorResponse("Task instructions must be 2000 characters or fewer.");
    }
    if (!assignedTo) {
      return errorResponse("Select a teacher or admin to assign this task.");
    }

    const assigneeRes = await query<{
      id: string;
      role: string;
      permissions: unknown;
    }>("select id, role, permissions from admins where id = $1 limit 1", [
      assignedTo,
    ]);
    const assignee = assigneeRes.rows[0];
    if (!assignee) {
      return errorResponse("Selected teacher/admin was not found.", 404);
    }

    if (
      grantPermission &&
      permissionKey &&
      assignee.role !== "superadmin"
    ) {
      const current = normalizePermissions(assignee.permissions);
      if (!current.includes(permissionKey as AdminPermissionKey)) {
        const nextPermissions = [
          ...current,
          permissionKey as AdminPermissionKey,
        ];
        await query(
          "update admins set permissions = $1::jsonb, updated_at = now() where id = $2",
          [JSON.stringify(nextPermissions), assignee.id],
        );
      }
    }

    const inserted = await query<{ id: string }>(
      `insert into admin_tasks
        (title, description, permission_key, assigned_to, assigned_by, priority, status, due_date)
       values ($1, $2, $3, $4, $5, $6, 'Pending', $7)
       returning id`,
      [
        title,
        description,
        permissionKey,
        assignedTo,
        auth.admin.name || auth.admin.email,
        priority,
        dueDate,
      ],
    );

    const { rows } = await query<TaskRow>(
      `select ${TASK_SELECT}
       from admin_tasks t
       left join admins a on a.id = t.assigned_to
       where t.id = $1`,
      [inserted.rows[0].id],
    );

    return NextResponse.json(
      {
        success: true,
        task: serializeTask(rows[0]),
        message: "Task assigned successfully.",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/admin/tasks failed:", error);
    return errorResponse("Unable to assign task.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return errorResponse("Task ID is required.");

    const existingRes = await query<TaskRow>(
      `select ${TASK_SELECT}
       from admin_tasks t
       left join admins a on a.id = t.assigned_to
       where t.id = $1
       limit 1`,
      [id],
    );
    const existing = existingRes.rows[0];
    if (!existing) return errorResponse("Task not found.", 404);

    const isSuperAdmin = auth.admin.role === "superadmin";
    if (!isSuperAdmin && existing.assignedTo !== auth.admin.id) {
      return errorResponse("You can only update your own assigned tasks.", 403);
    }

    const status =
      typeof body.status === "string" && VALID_STATUSES.has(body.status)
        ? (body.status as TaskStatus)
        : existing.status;

    const title =
      isSuperAdmin && typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 200)
        : existing.title;
    const description =
      isSuperAdmin && typeof body.description === "string"
        ? body.description.trim().slice(0, 2000)
        : existing.description;
    const priority =
      isSuperAdmin &&
      typeof body.priority === "string" &&
      VALID_PRIORITIES.has(body.priority)
        ? (body.priority as TaskPriority)
        : existing.priority;

    const completedAt =
      status === "Completed"
        ? existing.completedAt ?? new Date()
        : null;

    await query(
      `update admin_tasks
       set title = $1,
           description = $2,
           priority = $3,
           status = $4,
           completed_at = $5,
           updated_at = now()
       where id = $6`,
      [title, description, priority, status, completedAt, id],
    );

    const { rows } = await query<TaskRow>(
      `select ${TASK_SELECT}
       from admin_tasks t
       left join admins a on a.id = t.assigned_to
       where t.id = $1`,
      [id],
    );

    return NextResponse.json({
      success: true,
      task: serializeTask(rows[0]),
      message: "Task updated.",
    });
  } catch (error) {
    console.error("PATCH /api/admin/tasks failed:", error);
    return errorResponse("Unable to update task.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const id = request.nextUrl.searchParams.get("id")?.trim() || "";
    if (!id) return errorResponse("Task ID is required.");

    const { rowCount } = await query("delete from admin_tasks where id = $1", [
      id,
    ]);
    if (!rowCount) return errorResponse("Task not found.", 404);

    return NextResponse.json({
      success: true,
      message: "Task deleted.",
    });
  } catch (error) {
    console.error("DELETE /api/admin/tasks failed:", error);
    return errorResponse("Unable to delete task.", 500);
  }
}
