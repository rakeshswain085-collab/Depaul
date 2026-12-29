import { redirect } from "next/navigation";
import { AdminSecurityPanel } from "@/components/admin-security-panel";
import { getCurrentAdmin } from "@/lib/auth";
import {
  getSecurityAiPublicStatus,
  listBlockedIps,
} from "@/lib/security-ai";
import { runSecurityAudit } from "@/lib/security-audit";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");

  if (admin.role !== "superadmin") {
    redirect("/admin/dashboard");
  }

  const [report, aiStatus, blockedIps] = await Promise.all([
    runSecurityAudit(),
    getSecurityAiPublicStatus(),
    listBlockedIps(),
  ]);

  return (
    <AdminSecurityPanel
      initialReport={report}
      initialAiStatus={aiStatus}
      initialBlockedIps={blockedIps}
      currentAdminId={admin.id}
    />
  );
}
