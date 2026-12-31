import { can, modules } from "@/lib/operations";
import { redirect } from "next/navigation";
import { getCurrentAdmin, destroyAdminSession } from "@/lib/auth";
import { AdminDashboardShell } from "@/components/admin-dashboard-shell";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getCurrentAdmin(true);

  if (!admin) redirect("/admin/login");
  if (
    !admin.legacy &&
    admin.erp_role &&
    admin.erp_role !== "Accountant" &&
    admin.erp_role !== "Principal" &&
    admin.role !== "superadmin"
  ) {
    redirect("/operations");
  }
  if (admin.mustChangePassword) redirect("/admin/change-password");

  async function signOutAction() {
    "use server";
    await destroyAdminSession();
    redirect("/admin/login");
  }

  // Dedicated Accountant & Principal users open straight into their own full-screen portal (no outer Admin sidebar)
  if (
    !admin.legacy &&
    admin.role !== "superadmin" &&
    (admin.erp_role === "Accountant" || admin.erp_role === "Principal")
  ) {
    return <>{children}</>;
  }

  return (
    <AdminDashboardShell
      admin={{
        id: admin.id,
        name: admin.name,
        email: admin.email,
        loginId: admin.loginId,
        designation: admin.designation,
        role: admin.role,
        permissions: admin.permissions,
      }}
      extraLinks={[
        ...(!admin.legacy
          ? Object.entries(modules)
              .filter(([k]) => !["admins", "security", "accounts"].includes(k) && can(admin, k))
              .map(([k, title]) => ({
                title:
                  k === "settings"
                    ? "Publishing History"
                    : k === "enquiries"
                      ? "Enquiry Follow-ups"
                      : title,
                href: "/operations?m=" + k,
              }))
          : []),
      ]}
      signOutAction={signOutAction}
    >
      {children}
    </AdminDashboardShell>
  );
}
