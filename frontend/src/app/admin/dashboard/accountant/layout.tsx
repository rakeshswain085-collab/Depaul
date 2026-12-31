import { redirect } from "next/navigation";
import { destroyAdminSession } from "@/lib/auth";
import { resolveAccountingActor } from "@/lib/accounting/auth";
import { ACCOUNTANT_NAV_ITEMS } from "@/lib/accounting/types";
import { AccountingShell } from "@/components/accounting/AccountingShell";

export const dynamic = "force-dynamic";

export default async function AccountantLayout({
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
      portalTitle="Accountant Portal — Tally ERP & Financial Management"
      portalBadge="Accountant Section"
      userName={actor.name}
      userRole={actor.accountingRole}
      navItems={ACCOUNTANT_NAV_ITEMS}
      signOutAction={signOutAction}
    >
      {children}
    </AccountingShell>
  );
}
