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
  const admin = await getCurrentAdmin();

  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");

  async function signOutAction() {
    "use server";
    await destroyAdminSession();
    redirect("/admin/login");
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
              .filter(([k]) => can(admin, k))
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
