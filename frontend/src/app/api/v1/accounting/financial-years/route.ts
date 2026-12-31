import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import { requireAccountingAuth } from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.view", req);
  if (!auth.ok) return auth.response;

  const companyId = req.nextUrl.searchParams.get("companyId") || null;

  const [companiesRes, yearsRes] = await Promise.all([
    query<{
      id: string;
      tally_company_guid: string;
      tally_company_name: string;
      display_name: string;
      tally_version: string;
      books_from: string | null;
      is_primary: boolean;
    }>(
      `select id, tally_company_guid, tally_company_name, display_name, tally_version, books_from::text, is_primary
       from accounting_companies
       where is_active
       order by is_primary desc, tally_company_name asc`,
    ),
    query<{
      id: string;
      company_id: string;
      label: string;
      start_date: string;
      end_date: string;
      is_current: boolean;
      voucher_count: number;
    }>(
      `select fy.id, fy.company_id, fy.label, fy.start_date::text, fy.end_date::text, fy.is_current,
              coalesce((
                select count(*)::int from accounting_vouchers v
                where v.financial_year_id = fy.id and v.status not in ('cancelled','deleted_in_tally')
              ), 0) as voucher_count
       from accounting_financial_years fy
       where ($1::text is null or fy.company_id = $1::text)
       order by fy.start_date desc`,
      [companyId],
    ),
  ]);

  return NextResponse.json(
    {
      success: true,
      companies: companiesRes.rows,
      financialYears: yearsRes.rows,
      correlationId: auth.correlationId,
    },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}
