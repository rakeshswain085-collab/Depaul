import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import {
  normalizePermissions,
  type AdminRole,
} from "@/lib/admin-permissions";
import {
  AdminManagementPanel,
  type AdminAccount,
  type TaskItem,
} from "@/components/admin-management-panel";
import { getWebsiteSettings } from "@/lib/website-settings";

export const dynamic = "force-dynamic";

type AdminRow = {
  id: string;
  name: string;
  email: string;
  loginId: string | null;
  designation: string | null;
  role: AdminRole;
  permissions: unknown;
  isActive: boolean;
  mustChangePassword: boolean | null;
  passwordChangedAt: Date | string | null;
  lastLoginAt: Date | string | null;
  createdAt: Date | string;
};

type TaskRow = {
  id: string;
  title: string;
  description: string;
  permissionKey: string;
  assignedTo: string;
  assignedToName: string;
  assignedToLoginId: string;
  assignedBy: string;
  priority: TaskItem["priority"];
  status: TaskItem["status"];
  dueDate: Date | string | null;
  createdAt: Date | string;
};

export default async function ManageAdminsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");

  if (admin.role !== "superadmin") {
    redirect("/admin/dashboard");
  }

  const resolvedSearch = await searchParams;
  const initialTab = resolvedSearch?.tab === "tasks" ? "tasks" : "admins";

  const [adminsRes, tasksRes, websiteSettings] = await Promise.all([
    query<AdminRow>(
      `select a.id,
              a.name,
              a.email,
              coalesce(to_jsonb(a)->>'login_id', '') as "loginId",
              coalesce(to_jsonb(a)->>'designation', '') as designation,
              a.role,
              coalesce(to_jsonb(a)->'permissions', '[]'::jsonb) as permissions,
              coalesce(a.is_active, true) as "isActive",
              coalesce((to_jsonb(a)->>'must_change_password')::boolean, false) as "mustChangePassword",
              to_jsonb(a)->>'password_changed_at' as "passwordChangedAt",
              to_jsonb(a)->>'last_login_at' as "lastLoginAt",
              a.created_at as "createdAt"
       from admins a
       order by
         case when a.role = 'superadmin' then 0 else 1 end,
         a.created_at desc`,
    ),
    query<TaskRow>(
      `select t.id,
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
              t.created_at as "createdAt"
       from admin_tasks t
       left join admins a on a.id = t.assigned_to
       order by
         case t.status when 'Pending' then 0 when 'In Progress' then 1 else 2 end,
         t.created_at desc`,
    ).catch(() => ({ rows: [] as TaskRow[] })),
    getWebsiteSettings(),
  ]);

  const initialAdmins: AdminAccount[] = adminsRes.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    loginId: row.loginId ?? "",
    designation: row.designation ?? "",
    role: row.role,
    permissions: normalizePermissions(row.permissions),
    isActive: row.isActive,
    mustChangePassword: Boolean(row.mustChangePassword),
    passwordChangedAt: row.passwordChangedAt
      ? new Date(row.passwordChangedAt).toISOString()
      : null,
    lastLoginAt: row.lastLoginAt
      ? new Date(row.lastLoginAt).toISOString()
      : null,
    createdAt: new Date(row.createdAt).toISOString(),
  }));

  const initialTasks: TaskItem[] = tasksRes.rows.map((row) => ({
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
    createdAt: new Date(row.createdAt).toISOString(),
  }));

  return (
    <AdminManagementPanel
      initialTab={initialTab}
      initialAdmins={initialAdmins}
      initialCurrentAdminId={admin.id}
      initialTasks={initialTasks}
      initialStaffIdPrefix={websiteSettings.staffIdPrefix}
      initialStaffEmailDomain={websiteSettings.staffEmailDomain}
    />
  );
}
