import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { logAccountingAudit, requireAccountingAuth } from "@/lib/accounting/auth";
import { ACCOUNTING_PERMISSIONS, ACCOUNTING_ROLES } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.permissions.manage", req);
  if (!auth.ok) return auth.response;

  const [users, customRoles] = await Promise.all([
    query(
      `select a.id, a.name, a.email, a.role,
              coalesce(to_jsonb(a)->>'designation', '') as designation,
              coalesce(a.erp_role, '') as erp_role,
              coalesce(up.accounting_role, case when a.role='superadmin' then 'Super Admin' else 'Admin' end) as accounting_role,
              up.custom_role_id,
              coalesce(up.granted_permissions, '{}'::text[]) as granted_permissions,
              coalesce(up.revoked_permissions, '{}'::text[]) as revoked_permissions
       from admins a
       left join accounting_user_permissions up on up.user_id = a.id
       where coalesce(a.is_active, true)
       order by case when a.role='superadmin' then 0 else 1 end, a.name asc`,
    ),
    query(`select * from accounting_custom_roles order by name asc`),
  ]);

  return NextResponse.json({
    success: true,
    users: users.rows,
    customRoles: customRoles.rows,
    availableRoles: ACCOUNTING_ROLES,
    availablePermissions: ACCOUNTING_PERMISSIONS,
    correlationId: auth.correlationId,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.permissions.manage", req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "assign_user");

  if (action === "create_custom_role") {
    const name = String(body.name ?? "").trim().slice(0, 80);
    const description = String(body.description ?? "").trim().slice(0, 300);
    const permissions = Array.isArray(body.permissions)
      ? body.permissions.filter((p) => (ACCOUNTING_PERMISSIONS as readonly string[]).includes(String(p))).map(String)
      : [];
    if (!name) {
      return NextResponse.json({ success: false, error: "Role name is required." }, { status: 400 });
    }
    const { rows } = await query<{ id: string }>(
      `insert into accounting_custom_roles (name, description, permissions, created_by)
       values ($1,$2,$3::text[],$4)
       on conflict (name) do update set
         description = excluded.description, permissions = excluded.permissions, updated_at = now()
       returning id`,
      [name, description, permissions, auth.actor.id],
    );
    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "custom_role.saved",
      entityType: "accounting_custom_roles",
      entityId: rows[0]?.id,
      correlationId: auth.correlationId,
      afterState: { name, permissions },
    });
    return NextResponse.json({ success: true, id: rows[0]?.id });
  }

  if (action === "assign_user") {
    const userId = String(body.userId ?? "");
    const accountingRole = String(body.accountingRole ?? "Custom Authorized User");
    const validRole = (ACCOUNTING_ROLES as readonly string[]).includes(accountingRole)
      ? accountingRole
      : "Custom Authorized User";
    const granted = Array.isArray(body.grantedPermissions)
      ? body.grantedPermissions.filter((p) => (ACCOUNTING_PERMISSIONS as readonly string[]).includes(String(p))).map(String)
      : [];
    const revoked = Array.isArray(body.revokedPermissions)
      ? body.revokedPermissions.filter((p) => (ACCOUNTING_PERMISSIONS as readonly string[]).includes(String(p))).map(String)
      : [];
    const customRoleId = body.customRoleId ? String(body.customRoleId) : null;

    await query(
      `insert into accounting_user_permissions (
        user_id, accounting_role, custom_role_id, granted_permissions, revoked_permissions, updated_by, updated_at
      ) values ($1,$2,$3,$4::text[],$5::text[],$6,now())
      on conflict (user_id) do update set
        accounting_role = excluded.accounting_role,
        custom_role_id = excluded.custom_role_id,
        granted_permissions = excluded.granted_permissions,
        revoked_permissions = excluded.revoked_permissions,
        updated_by = excluded.updated_by,
        updated_at = now()`,
      [userId, validRole, customRoleId, granted, revoked, auth.actor.id],
    );

    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "user_permissions.updated",
      entityType: "accounting_user_permissions",
      entityId: userId,
      correlationId: auth.correlationId,
      afterState: { accountingRole: validRole, customRoleId, granted, revoked },
    });

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
}
