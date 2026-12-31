import { NextResponse, type NextRequest } from "next/server";
import { requireAccountingAuth } from "@/lib/accounting/auth";
import { getAccountingSettings, listTransactions } from "@/lib/accounting/queries";
import { getBusinessDate } from "@/lib/accounting/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const scope = sp.get("scope");

  let dateFrom = sp.get("dateFrom") ?? undefined;
  let dateTo = sp.get("dateTo") ?? undefined;
  if (scope === "today") {
    const settings = await getAccountingSettings();
    const today = getBusinessDate(settings.timezone || "Asia/Kolkata");
    dateFrom = today;
    dateTo = today;
  }

  const data = await listTransactions({
    companyId: sp.get("companyId") ?? undefined,
    financialYearId: sp.get("financialYearId") ?? undefined,
    dateFrom,
    dateTo,
    search: sp.get("search") ?? undefined,
    className: sp.get("className") ?? undefined,
    category: sp.get("category") ?? undefined,
    paymentMethod: sp.get("paymentMethod") ?? undefined,
    voucherType: sp.get("voucherType") ?? undefined,
    status: sp.get("status") ?? undefined,
    direction: sp.get("direction") ?? undefined,
    sortBy: sp.get("sortBy") ?? undefined,
    sortDir: sp.get("sortDir") === "asc" ? "asc" : "desc",
    page: Number(sp.get("page") ?? 1),
    pageSize: Number(sp.get("pageSize") ?? 25),
  });

  return NextResponse.json(
    { success: true, ...data, correlationId: auth.correlationId },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}
