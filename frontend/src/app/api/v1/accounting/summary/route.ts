import { NextResponse, type NextRequest } from "next/server";
import { requireAccountingAuth } from "@/lib/accounting/auth";
import { getDashboardSummary } from "@/lib/accounting/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const companyId = req.nextUrl.searchParams.get("companyId");
  const summary = await getDashboardSummary(companyId);

  return NextResponse.json(
    {
      success: true,
      summary,
      actor: {
        name: auth.actor.name,
        accountingRole: auth.actor.accountingRole,
        permissions: auth.actor.permissions,
      },
      correlationId: auth.correlationId,
    },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}
