import { redirect } from "next/navigation";
import { destroyAdminSession } from "@/lib/auth";
import { resolveAccountingActor } from "@/lib/accounting/auth";
import { PRINCIPAL_NAV_ITEMS } from "@/lib/accounting/types";
import { AccountingShell } from "@/components/accounting/AccountingShell";

export const dynamic = "force-dynamic";

export default async function PrincipalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await resolveAccountingActor(true);
  if (!actor) redirect("/admin/login");

  async function signOutAction() {
    "use server";
    await destroyAdminSession();
    redirect("/admin/login");
  }

  return (
    <AccountingShell
      portalTitle="Principal Financial Monitoring & Approvals"
      portalBadge="Principal Section (Read-Only + Approvals)"
      userName={actor.name}
      userRole={actor.accountingRole}
      navItems={PRINCIPAL_NAV_ITEMS}
      signOutAction={signOutAction}
    >
      {children}
    </AccountingShell>
  );
}
