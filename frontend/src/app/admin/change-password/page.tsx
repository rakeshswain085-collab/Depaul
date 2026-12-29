import { redirect } from "next/navigation";
import { destroyAdminSession, getCurrentAdmin } from "@/lib/auth";
import { AdminChangePasswordForm } from "@/components/admin-change-password-form";

export const dynamic = "force-dynamic";

export default async function AdminChangePasswordPage() {
  const admin = await getCurrentAdmin();

  if (!admin) {
    redirect("/admin/login");
  }

  async function signOutAction() {
    "use server";
    await destroyAdminSession();
    redirect("/admin/login");
  }

  return (
    <AdminChangePasswordForm
      adminName={admin.name}
      adminEmail={admin.email}
      loginId={admin.loginId}
      role={admin.role}
      permissions={admin.permissions}
      mustChangePassword={admin.mustChangePassword}
      signOutAction={signOutAction}
    />
  );
}
