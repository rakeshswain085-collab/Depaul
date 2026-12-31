import "server-only";

import { createHash } from "node:crypto";
import { db, query } from "@/lib/database";
import {
  createNotification,
  logAccountingAudit,
  publishRealtimeEvent,
} from "./auth";
import { invalidateAccountingCaches } from "./queries";
import { toDecimalString } from "./types";

export type IncomingCompany = {
  tallyCompanyGuid: string;
  tallyCompanyName: string;
  address?: string;
  state?: string;
  country?: string;
  currencyCode?: string;
  tallyVersion?: string;
  booksFrom?: string | null;
  financialYearStart?: string | null;
  financialYearLabel?: string;
  financialYearEnd?: string | null;
};

export type IncomingFinancialYear = {
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  isCurrent?: boolean;
  isHistorical?: boolean;
};

type LedgerCategoryMapping = {
  ledger_name_pattern: string;
  match_type: "exact" | "contains" | "prefix";
  target_category: string;
  priority: number;
};

export type IncomingGroup = {
  tallyGuid: string;
  tallyMasterId?: string;
  tallyAlterId?: number;
  name: string;
  parentGroupName?: string;
  primaryGroupType?: string;
  isRevenue?: boolean;
};

export type IncomingLedger = {
  tallyGuid: string;
  tallyMasterId?: string;
  tallyAlterId?: number;
  name: string;
  alias?: string;
  parentGroupName?: string;
  openingBalance?: string | number;
  closingBalance?: string | number;
  bankAccountNoMasked?: string;
  ifscCode?: string;
  isDeleted?: boolean;
};

export type IncomingVoucherEntry = {
  ledgerName: string;
  entryType: "debit" | "credit";
  amount: string | number;
  billReference?: string;
  costCenter?: string;
  paymentInstrumentNo?: string;
  paymentInstrumentDate?: string | null;
  bankName?: string;
};

export type IncomingVoucher = {
  tallyGuid: string;
  tallyMasterId?: string;
  tallyAlterId?: number;
  voucherNumber?: string;
  voucherType: string;
  voucherDate: string; // YYYY-MM-DD
  effectiveDate?: string | null;
  recordedAt?: string | null;
  narration?: string;
  partyLedgerName?: string;
  referenceNumber?: string;
  paymentMethod?: string;
  isCancelled?: boolean;
  isOptional?: boolean;
  isDeleted?: boolean;
  createdByTally?: string;
  sourceSystem?: "tally" | "tally_erp9" | "tally_prime" | "tally_prime_edit_log";
  sourceVersion?: string;
  entries: IncomingVoucherEntry[];
};

function inferLedgerType(name: string, parent: string): string {
  const s = `${name} ${parent}`.toLowerCase();
  if (s.includes("cash")) return "cash";
  if (s.includes("bank")) return "bank";
  if (s.includes("salary") || s.includes("wages") || s.includes("payroll")) return "salary";
  if (s.includes("refund")) return "refund";
  if (s.includes("admission")) return "admission_fee";
  if (s.includes("tuition")) return "tuition_fee";
  if (s.includes("transport") || s.includes("bus")) return "transport_fee";
  if (s.includes("exam")) return "exam_fee";
  if (s.includes("fee")) return "fee_income";
  if (s.includes("expense") || s.includes("indirect exp") || s.includes("direct exp")) return "expense";
  if (s.includes("income") || s.includes("receipt")) return "other_income";
  if (s.includes("sundry debtor") || s.includes("student")) return "student";
  return "general";
}

function inferPrimaryGroupType(name: string, parent: string): string {
  const s = `${name} ${parent}`.toLowerCase();
  if (s.includes("cash")) return "Cash";
  if (s.includes("bank")) return "Bank";
  if (s.includes("salary")) return "Salary";
  if (s.includes("fee")) return "FeeIncome";
  if (s.includes("income") || s.includes("sales")) return "Income";
  if (s.includes("expense") || s.includes("purchase")) return "Expenses";
  if (s.includes("asset") || s.includes("debtor")) return "Assets";
  if (s.includes("liabilit") || s.includes("creditor") || s.includes("loan")) return "Liabilities";
  if (s.includes("capital") || s.includes("equity") || s.includes("reserve")) return "Equity";
  return "Other";
}

function normalizePaymentMethod(raw?: string, entries?: IncomingVoucherEntry[]): string {
  const s = `${raw ?? ""} ${(entries ?? []).map((e) => `${e.ledgerName} ${e.bankName ?? ""}`).join(" ")}`.toLowerCase();
  if (s.includes("upi") || s.includes("gpay") || s.includes("phonepe") || s.includes("paytm")) return "UPI";
  if (s.includes("cheque") || s.includes("chq")) return "Cheque";
  if (s.includes("demand draft") || /\bdd\b/.test(s)) return "DD";
  if (s.includes("card") || s.includes("pos")) return "Card";
  if (s.includes("neft") || s.includes("rtgs") || s.includes("imps") || s.includes("bank transfer")) return "Bank Transfer";
  if (s.includes("online") || s.includes("gateway")) return "Online";
  if (s.includes("cash")) return "Cash";
  if (s.includes("bank")) return "Bank Transfer";
  if (s.includes("journal")) return "Journal";
  return "Unknown";
}

function classifyTransactionCategory(
  voucherType: string,
  entries: IncomingVoucherEntry[],
  narration: string,
  customMappings: LedgerCategoryMapping[] = [],
): string {
  const vt = voucherType.toLowerCase();
  const ledgerNames = entries.map((e) => e.ledgerName.toLowerCase().trim());
  const text = `${narration} ${ledgerNames.join(" ")}`.toLowerCase();
  if (vt.includes("contra")) return "Contra";
  if (vt.includes("journal")) return "Journal";

  // Check configurable ledger category mappings first (ordered by priority)
  for (const m of customMappings) {
    const pattern = m.ledger_name_pattern.toLowerCase().trim();
    if (!pattern) continue;
    const matched = ledgerNames.some((ln) => {
      if (m.match_type === "exact") return ln === pattern;
      if (m.match_type === "prefix") return ln.startsWith(pattern);
      return ln.includes(pattern);
    });
    if (matched) return m.target_category;
  }

  if (text.includes("refund") || vt.includes("credit note")) return "Refund";
  if (text.includes("salary") || text.includes("payroll") || text.includes("wages")) return "Salary";
  if (vt.includes("payment") || vt.includes("purchase")) return "Expenditure";
  if (text.includes("admission")) return "Admission Fee";
  if (text.includes("registration")) return "Registration Fee";
  if (text.includes("development")) return "Development Fee";
  if (text.includes("tuition")) return "Tuition Fee";
  if (text.includes("transport") || text.includes("bus")) return "Transport Fee";
  if (text.includes("exam")) return "Examination Fee";
  if (text.includes("library")) return "Library Fee";
  if (text.includes("lab")) return "Laboratory Fee";
  if (text.includes("hostel")) return "Hostel Fee";
  if (text.includes("fee")) return "Other Fee";
  return vt.includes("receipt") || vt.includes("sales") ? "Other Income" : "Journal";
}

export async function upsertFinancialYears(
  companyId: string,
  years: IncomingFinancialYear[],
): Promise<number> {
  const valid = years.filter(
    (fy) => /^\d{4}-\d{2}-\d{2}$/.test(fy.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(fy.endDate),
  );
  if (valid.length === 0) return 0;

  const labels = valid.map(
    (fy) => fy.label.trim().slice(0, 40) || `FY ${fy.startDate.slice(0, 4)}-${fy.endDate.slice(2, 4)}`,
  );
  const startDates = valid.map((fy) => fy.startDate);
  const endDates = valid.map((fy) => fy.endDate);
  const isCurrentFlags = valid.map((fy) => Boolean(fy.isCurrent));

  // Single bulk upsert instead of N round-trips
  await query(
    `insert into accounting_financial_years (company_id, label, start_date, end_date, is_current)
     select $1, u.label, u.start_date::date, u.end_date::date, u.is_current
     from unnest($2::text[], $3::text[], $4::text[], $5::boolean[])
       as u(label, start_date, end_date, is_current)
     on conflict (company_id, start_date, end_date) do update set
       label = excluded.label,
       is_current = excluded.is_current,
       updated_at = now()`,
    [companyId, labels, startDates, endDates, isCurrentFlags],
  );
  return valid.length;
}

export async function upsertCompany(
  input: IncomingCompany,
  deviceId: string,
  correlationId: string,
): Promise<{ companyId: string; financialYearId: string | null }> {
  const { rows } = await query<{ id: string }>(
    `insert into accounting_companies (
      tally_company_guid, tally_company_name, display_name, address, state, country,
      currency_code, tally_version, books_from, financial_year_start, is_primary, is_active, updated_at
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
      not exists (select 1 from accounting_companies), true, now()
    )
    on conflict (tally_company_guid) do update set
      tally_company_name = excluded.tally_company_name,
      address = coalesce(nullif(excluded.address, ''), accounting_companies.address),
      state = coalesce(nullif(excluded.state, ''), accounting_companies.state),
      country = coalesce(nullif(excluded.country, ''), accounting_companies.country),
      currency_code = excluded.currency_code,
      tally_version = coalesce(nullif(excluded.tally_version, ''), accounting_companies.tally_version),
      books_from = coalesce(excluded.books_from, accounting_companies.books_from),
      financial_year_start = coalesce(excluded.financial_year_start, accounting_companies.financial_year_start),
      updated_at = now()
    returning id`,
    [
      input.tallyCompanyGuid.trim(),
      input.tallyCompanyName.trim(),
      input.tallyCompanyName.trim(),
      input.address ?? "",
      input.state ?? "Odisha",
      input.country ?? "India",
      (input.currencyCode ?? "INR").toUpperCase().slice(0, 3),
      input.tallyVersion ?? "",
      input.booksFrom ?? null,
      input.financialYearStart ?? null,
    ],
  );
  const companyId = rows[0].id;

  let financialYearId: string | null = null;
  if (input.financialYearStart) {
    const startDate = input.financialYearStart;
    const endDate =
      input.financialYearEnd ??
      `${Number(startDate.slice(0, 4)) + 1}-03-31`;
    const label =
      input.financialYearLabel ??
      `FY ${startDate.slice(0, 4)}-${endDate.slice(2, 4)}`;
    const fy = await query<{ id: string }>(
      `insert into accounting_financial_years (company_id, label, start_date, end_date, is_current)
       values ($1, $2, $3, $4, true)
       on conflict (company_id, start_date, end_date) do update set
         label = excluded.label, is_current = true, updated_at = now()
       returning id`,
      [companyId, label, startDate, endDate],
    );
    financialYearId = fy.rows[0]?.id ?? null;
  }

  await query(
    `update accounting_connector_devices
     set company_id = $1, tally_company_name = $2, tally_company_guid = $3,
         tally_version = coalesce(nullif($4,''), tally_version),
         financial_year_label = coalesce(nullif($5,''), financial_year_label),
         updated_at = now()
     where id = $6`,
    [
      companyId,
      input.tallyCompanyName.trim(),
      input.tallyCompanyGuid.trim(),
      input.tallyVersion ?? "",
      input.financialYearLabel ?? "",
      deviceId,
    ],
  );

  await publishRealtimeEvent({
    companyId,
    eventType: "company_synced",
    payload: { companyId, name: input.tallyCompanyName },
    dedupeKey: `company:${companyId}:${correlationId}`,
  });

  return { companyId, financialYearId };
}

export async function syncGroupsAndLedgers(params: {
  companyId: string;
  deviceId: string;
  groups?: IncomingGroup[];
  ledgers?: IncomingLedger[];
  correlationId: string;
}): Promise<{ groupsSynced: number; ledgersSynced: number; maxAlterId: number }> {
  let groupsSynced = 0;
  let ledgersSynced = 0;
  let maxAlterId = 0;

  const groups = params.groups ?? [];
  if (groups.length > 0) {
    const guids: string[] = [];
    const masterIds: string[] = [];
    const alterIds: number[] = [];
    const names: string[] = [];
    const parents: string[] = [];
    const primaryTypes: string[] = [];
    const isRevenues: boolean[] = [];

    for (const g of groups) {
      const alterId = Number(g.tallyAlterId ?? 0);
      if (alterId > maxAlterId) maxAlterId = alterId;
      guids.push(g.tallyGuid);
      masterIds.push(g.tallyMasterId ?? "");
      alterIds.push(alterId);
      names.push(g.name.slice(0, 200));
      parents.push(g.parentGroupName ?? "");
      primaryTypes.push(inferPrimaryGroupType(g.name, g.parentGroupName ?? ""));
      isRevenues.push(Boolean(g.isRevenue));
    }

    // Single bulk upsert for all accounting groups (eliminates N+1)
    await query(
      `insert into accounting_groups (
        company_id, tally_guid, tally_master_id, tally_alter_id, name,
        parent_group_name, primary_group_type, is_revenue, synced_at, updated_at
      )
      select $1, u.tally_guid, u.tally_master_id, u.tally_alter_id, u.name,
             u.parent_group_name, u.primary_group_type, u.is_revenue, now(), now()
      from unnest($2::text[], $3::text[], $4::bigint[], $5::text[], $6::text[], $7::text[], $8::boolean[])
        as u(tally_guid, tally_master_id, tally_alter_id, name, parent_group_name, primary_group_type, is_revenue)
      on conflict (company_id, tally_guid) do update set
        tally_master_id = excluded.tally_master_id,
        tally_alter_id = greatest(accounting_groups.tally_alter_id, excluded.tally_alter_id),
        name = excluded.name,
        parent_group_name = excluded.parent_group_name,
        primary_group_type = excluded.primary_group_type,
        is_revenue = excluded.is_revenue,
        synced_at = now(),
        updated_at = now()`,
      [params.companyId, guids, masterIds, alterIds, names, parents, primaryTypes, isRevenues],
    );
    groupsSynced = groups.length;
  }

  const ledgers = params.ledgers ?? [];
  if (ledgers.length > 0) {
    const guids: string[] = [];
    const masterIds: string[] = [];
    const alterIds: number[] = [];
    const names: string[] = [];
    const aliases: string[] = [];
    const parents: string[] = [];
    const ledgerTypes: string[] = [];
    const openingBalances: string[] = [];
    const closingBalances: string[] = [];
    const bankAccs: string[] = [];
    const ifscs: string[] = [];
    const isDeleteds: boolean[] = [];

    for (const l of ledgers) {
      const alterId = Number(l.tallyAlterId ?? 0);
      if (alterId > maxAlterId) maxAlterId = alterId;
      guids.push(l.tallyGuid);
      masterIds.push(l.tallyMasterId ?? "");
      alterIds.push(alterId);
      names.push(l.name.slice(0, 250));
      aliases.push(l.alias ?? "");
      parents.push(l.parentGroupName ?? "");
      ledgerTypes.push(inferLedgerType(l.name, l.parentGroupName ?? ""));
      openingBalances.push(toDecimalString(l.openingBalance));
      closingBalances.push(toDecimalString(l.closingBalance));
      bankAccs.push(l.bankAccountNoMasked ?? "");
      ifscs.push(l.ifscCode ?? "");
      isDeleteds.push(Boolean(l.isDeleted));
    }

    // Single bulk upsert for all ledgers (eliminates N+1)
    await query(
      `insert into accounting_ledgers (
        company_id, tally_guid, tally_master_id, tally_alter_id, name, alias,
        parent_group_name, ledger_type, opening_balance, closing_balance,
        bank_account_no_masked, ifsc_code, is_deleted_in_tally, synced_at, updated_at
      )
      select $1, u.tally_guid, u.tally_master_id, u.tally_alter_id, u.name, u.alias,
             u.parent_group_name, u.ledger_type, u.opening_balance::numeric(18,2), u.closing_balance::numeric(18,2),
             u.bank_account_no_masked, u.ifsc_code, u.is_deleted_in_tally, now(), now()
      from unnest(
        $2::text[], $3::text[], $4::bigint[], $5::text[], $6::text[], $7::text[],
        $8::text[], $9::text[], $10::text[], $11::text[], $12::text[], $13::boolean[]
      ) as u(
        tally_guid, tally_master_id, tally_alter_id, name, alias, parent_group_name,
        ledger_type, opening_balance, closing_balance, bank_account_no_masked, ifsc_code, is_deleted_in_tally
      )
      on conflict (company_id, tally_guid) do update set
        tally_master_id = excluded.tally_master_id,
        tally_alter_id = greatest(accounting_ledgers.tally_alter_id, excluded.tally_alter_id),
        name = excluded.name,
        alias = excluded.alias,
        parent_group_name = excluded.parent_group_name,
        ledger_type = excluded.ledger_type,
        opening_balance = excluded.opening_balance,
        closing_balance = excluded.closing_balance,
        bank_account_no_masked = coalesce(nullif(excluded.bank_account_no_masked,''), accounting_ledgers.bank_account_no_masked),
        ifsc_code = coalesce(nullif(excluded.ifsc_code,''), accounting_ledgers.ifsc_code),
        is_deleted_in_tally = excluded.is_deleted_in_tally,
        synced_at = now(),
        updated_at = now()`,
      [
        params.companyId,
        guids,
        masterIds,
        alterIds,
        names,
        aliases,
        parents,
        ledgerTypes,
        openingBalances,
        closingBalances,
        bankAccs,
        ifscs,
        isDeleteds,
      ],
    );
    ledgersSynced = ledgers.length;
  }

  if (maxAlterId > 0) {
    await query(
      `insert into accounting_sync_checkpoints (company_id, device_id, stream_name, last_alter_id, updated_at)
       values ($1, $2, 'ledgers', $3, now())
       on conflict (company_id, stream_name) do update set
         last_alter_id = greatest(accounting_sync_checkpoints.last_alter_id, excluded.last_alter_id),
         device_id = excluded.device_id,
         updated_at = now()`,
      [params.companyId, params.deviceId, maxAlterId],
    );
  }

  await publishRealtimeEvent({
    companyId: params.companyId,
    eventType: "ledgers_synced",
    payload: { groupsSynced, ledgersSynced },
    dedupeKey: `ledgers:${params.companyId}:${params.correlationId}`,
  });

  return { groupsSynced, ledgersSynced, maxAlterId };
}

export async function syncVouchersBatch(params: {
  companyId: string;
  deviceId: string;
  vouchers: IncomingVoucher[];
  correlationId: string;
  jobId?: string;
}): Promise<{
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  maxAlterId: number;
}> {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let maxAlterId = 0;

  const settingsRes = await query<{
    large_transaction_threshold: string;
    duplicate_detection_window_minutes: number;
  }>(`select large_transaction_threshold, duplicate_detection_window_minutes from accounting_settings where id='default'`);
  const largeThreshold = Number(settingsRes.rows[0]?.large_transaction_threshold ?? 25000);

  // Load configurable ledger mappings, financial years & verified student mappings ONCE (eliminates N+1 inside voucher loop)
  const [customMappingsRes, fyListRes, studentMapRes] = await Promise.all([
    query<LedgerCategoryMapping>(
      `select ledger_name_pattern, match_type, target_category, priority
       from accounting_ledger_category_mappings
       where is_active and (company_id is null or company_id = $1)
       order by case when company_id = $1 then 0 else 1 end, priority asc`,
      [params.companyId],
    ).catch(() => ({ rows: [] as LedgerCategoryMapping[] })),
    query<{ id: string; start_date: string; end_date: string }>(
      `select id, start_date::text, end_date::text
       from accounting_financial_years
       where company_id = $1`,
      [params.companyId],
    ),
    query<{
      tally_ledger_name: string;
      student_id: string;
      admission_number: string;
      student_name: string;
      class_name: string;
      section: string;
    }>(
      `select m.tally_ledger_name, m.student_id, m.admission_number,
              s.name as student_name, s.class_name, s.section
       from student_ledger_mappings m
       join students s on s.id = m.student_id
       where m.company_id = $1 and m.verification_status = 'verified'`,
      [params.companyId],
    ),
  ]);
  const customMappings = customMappingsRes.rows;
  const financialYearsList = fyListRes.rows;
  const studentMappingByLedger = new Map(
    studentMapRes.rows.map((r) => [r.tally_ledger_name.toLowerCase(), r]),
  );

  for (const v of params.vouchers) {
    const client = await db.connect();
    try {
      await client.query("begin");

      const alterId = Number(v.tallyAlterId ?? 0);
      if (alterId > maxAlterId) maxAlterId = alterId;

      const entries = Array.isArray(v.entries) ? v.entries : [];
      let totalDebitCents = 0;
      let totalCreditCents = 0;
      for (const e of entries) {
        const cents = Math.round(Math.abs(Number(e.amount || 0)) * 100);
        if (e.entryType === "debit") totalDebitCents += cents;
        else totalCreditCents += cents;
      }
      const totalDebit = (totalDebitCents / 100).toFixed(2);
      const totalCredit = (totalCreditCents / 100).toFixed(2);
      const netAmount = (Math.max(totalDebitCents, totalCreditCents) / 100).toFixed(2);

      const status = v.isDeleted
        ? "deleted_in_tally"
        : v.isCancelled
          ? "cancelled"
          : v.isOptional
            ? "optional"
            : "active";

      const payloadHash = createHash("sha256")
        .update(
          JSON.stringify({
            guid: v.tallyGuid,
            number: v.voucherNumber,
            type: v.voucherType,
            date: v.voucherDate,
            status,
            entries: entries.map((e) => [e.ledgerName, e.entryType, toDecimalString(e.amount)]),
          }),
        )
        .digest("hex");

      // Check existing voucher
      const existingRes = await client.query<{
        id: string;
        status: string;
        payload_hash: string;
        version_no: number;
      }>(
        `select id, status, payload_hash, version_no
         from accounting_vouchers where company_id = $1 and tally_guid = $2`,
        [params.companyId, v.tallyGuid],
      );
      const existing = existingRes.rows[0];

      if (existing && existing.payload_hash === payloadHash) {
        skipped += 1;
        await client.query("commit");
        continue;
      }

      const financialYearId =
        financialYearsList.find(
          (fy) => fy.start_date <= v.voucherDate && fy.end_date >= v.voucherDate,
        )?.id ?? null;

      const paymentMethod = normalizePaymentMethod(v.paymentMethod, entries);
      let voucherId: string;
      let changeType: "created" | "modified" | "cancelled" | "deleted_in_tally" = "created";
      let versionNo = 1;

      if (!existing) {
        const ins = await client.query<{ id: string }>(
          `insert into accounting_vouchers (
            company_id, financial_year_id, tally_guid, tally_master_id, tally_alter_id,
            voucher_number, voucher_type, voucher_date, effective_date, recorded_at,
            narration, party_ledger_name, reference_number, payment_method,
            total_debit, total_credit, net_amount, status, is_cancelled, is_optional,
            is_deleted_in_tally, version_no, payload_hash, source_system, source_version,
            created_by_tally, first_synced_at, last_synced_at
          ) values (
            $1,$2,$3,$4,$5,$6,$7,$8::date,$9::date,$10,$11,$12,$13,$14,
            $15,$16,$17,$18,$19,$20,$21,1,$22,$23,$24,$25,now(),now()
          ) returning id`,
          [
            params.companyId,
            financialYearId,
            v.tallyGuid,
            v.tallyMasterId ?? "",
            alterId,
            v.voucherNumber ?? "",
            v.voucherType,
            v.voucherDate,
            v.effectiveDate ?? null,
            v.recordedAt ?? null,
            v.narration ?? "",
            v.partyLedgerName ?? "",
            v.referenceNumber ?? "",
            paymentMethod,
            totalDebit,
            totalCredit,
            netAmount,
            status,
            Boolean(v.isCancelled),
            Boolean(v.isOptional),
            Boolean(v.isDeleted),
            payloadHash,
            v.sourceSystem ?? "tally",
            v.sourceVersion ?? "",
            v.createdByTally ?? "",
          ],
        );
        voucherId = ins.rows[0].id;
        inserted += 1;
      } else {
        voucherId = existing.id;
        versionNo = existing.version_no + 1;
        changeType = v.isDeleted
          ? "deleted_in_tally"
          : v.isCancelled
            ? "cancelled"
            : "modified";
        await client.query(
          `update accounting_vouchers set
            financial_year_id = $2,
            tally_alter_id = greatest(tally_alter_id, $3),
            voucher_number = $4,
            voucher_type = $5,
            voucher_date = $6::date,
            narration = $7,
            party_ledger_name = $8,
            reference_number = $9,
            payment_method = $10,
            total_debit = $11,
            total_credit = $12,
            net_amount = $13,
            status = $14,
            is_cancelled = $15,
            is_optional = $16,
            is_deleted_in_tally = $17,
            version_no = $18,
            payload_hash = $19,
            last_synced_at = now(),
            updated_at = now()
          where id = $1`,
          [
            voucherId,
            financialYearId,
            alterId,
            v.voucherNumber ?? "",
            v.voucherType,
            v.voucherDate,
            v.narration ?? "",
            v.partyLedgerName ?? "",
            v.referenceNumber ?? "",
            paymentMethod,
            totalDebit,
            totalCredit,
            netAmount,
            v.isCancelled || v.isDeleted ? status : "modified",
            Boolean(v.isCancelled),
            Boolean(v.isOptional),
            Boolean(v.isDeleted),
            versionNo,
            payloadHash,
          ],
        );
        await client.query(`delete from accounting_voucher_entries where voucher_id = $1`, [voucherId]);
        updated += 1;
      }

      // Record immutable version history
      await client.query(
        `insert into accounting_voucher_versions (
          voucher_id, company_id, version_no, tally_alter_id, change_type,
          previous_status, new_status, snapshot, changed_by
        ) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
        [
          voucherId,
          params.companyId,
          versionNo,
          alterId,
          changeType,
          existing?.status ?? null,
          status,
          JSON.stringify(v),
          `device:${params.deviceId}`,
        ],
      );

      // Bulk insert all voucher entry lines in 1 single query (eliminates N+1 per line)
      if (entries.length > 0) {
        await client.query(
          `insert into accounting_voucher_entries (
            voucher_id, company_id, line_no, ledger_name, entry_type, amount,
            bill_reference, cost_center, payment_instrument_no, payment_instrument_date, bank_name
          )
          select $1, $2, u.line_no, u.ledger_name, u.entry_type, u.amount::numeric(18,2),
                 u.bill_reference, u.cost_center, u.payment_instrument_no, nullif(u.payment_instrument_date,'')::date, u.bank_name
          from unnest(
            $3::int[], $4::text[], $5::text[], $6::text[],
            $7::text[], $8::text[], $9::text[], $10::text[], $11::text[]
          ) as u(line_no, ledger_name, entry_type, amount, bill_reference, cost_center, payment_instrument_no, payment_instrument_date, bank_name)`,
          [
            voucherId,
            params.companyId,
            entries.map((_, idx) => idx + 1),
            entries.map((e) => e.ledgerName),
            entries.map((e) => e.entryType),
            entries.map((e) => toDecimalString(Math.abs(Number(e.amount || 0)))),
            entries.map((e) => e.billReference ?? ""),
            entries.map((e) => e.costCenter ?? ""),
            entries.map((e) => e.paymentInstrumentNo ?? ""),
            entries.map((e) => e.paymentInstrumentDate ?? ""),
            entries.map((e) => e.bankName ?? ""),
          ],
        );
      }

      // Upsert normalized transaction record (never delete on cancel!)
      const category = classifyTransactionCategory(v.voucherType, entries, v.narration ?? "", customMappings);
      const direction: "debit" | "credit" =
        ["Expenditure", "Salary", "Refund"].includes(category) ? "debit" : "credit";

      const primaryLedger =
        v.partyLedgerName ||
        entries.find((e) => !/cash|bank/i.test(e.ledgerName))?.ledgerName ||
        entries[0]?.ledgerName ||
        "";

      // Verified student mapping lookup from pre-loaded Map (never auto-create students from Tally ledgers!)
      const mappedStudent = primaryLedger
        ? studentMappingByLedger.get(primaryLedger.toLowerCase()) ?? null
        : null;

      // Anomaly flags (read-only flags, never modifies accounting amounts!)
      const anomalyFlags: string[] = [];
      if (Number(netAmount) >= largeThreshold) anomalyFlags.push("large_transaction");
      if (status === "cancelled") anomalyFlags.push("cancelled_voucher");
      if (status === "deleted_in_tally") anomalyFlags.push("deleted_in_tally");

      const txStatus =
        status === "deleted_in_tally"
          ? "deleted_in_tally"
          : status === "cancelled"
            ? "cancelled"
            : changeType === "modified"
              ? "modified"
              : anomalyFlags.length > 0
                ? "flagged"
                : "confirmed";

      await client.query(
        `insert into accounting_transactions (
          company_id, financial_year_id, voucher_id, student_id, source_unique_key,
          transaction_date, transaction_time, voucher_number, voucher_type,
          student_admission_no, student_name, class_name, section,
          category, ledger_name, payment_method, amount, direction, status,
          source_system, created_by_name, notes, anomaly_flags, last_synced_at, updated_at
        ) values (
          $1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23::jsonb,now(),now()
        )
        on conflict (company_id, source_unique_key) do update set
          financial_year_id = excluded.financial_year_id,
          student_id = coalesce(excluded.student_id, accounting_transactions.student_id),
          voucher_number = excluded.voucher_number,
          voucher_type = excluded.voucher_type,
          student_admission_no = coalesce(nullif(excluded.student_admission_no,''), accounting_transactions.student_admission_no),
          student_name = coalesce(nullif(excluded.student_name,''), accounting_transactions.student_name),
          class_name = coalesce(nullif(excluded.class_name,''), accounting_transactions.class_name),
          section = coalesce(nullif(excluded.section,''), accounting_transactions.section),
          category = excluded.category,
          ledger_name = excluded.ledger_name,
          payment_method = excluded.payment_method,
          amount = excluded.amount,
          direction = excluded.direction,
          status = excluded.status,
          notes = excluded.notes,
          anomaly_flags = excluded.anomaly_flags,
          last_synced_at = now(),
          updated_at = now()`,
        [
          params.companyId,
          financialYearId,
          voucherId,
          mappedStudent?.student_id ?? null,
          `tally:${v.tallyGuid}`,
          v.voucherDate,
          v.recordedAt ?? null,
          v.voucherNumber ?? "",
          v.voucherType,
          mappedStudent?.admission_number ?? "",
          mappedStudent?.student_name ?? "",
          mappedStudent?.class_name ?? "",
          mappedStudent?.section ?? "",
          category,
          primaryLedger,
          paymentMethod,
          netAmount,
          direction,
          txStatus,
          v.sourceSystem ?? "tally",
          v.createdByTally ?? "",
          v.narration ?? "",
          JSON.stringify(anomalyFlags),
        ],
      );

      // Link payment into student_fee_payments idempotently if mapped student receipt
      if (mappedStudent && direction === "credit" && status === "active" && Number(netAmount) > 0) {
        await client.query(
          `insert into student_fee_payments (
            student_id, company_id, tally_voucher_id, external_ref,
            payment_date, amount, payment_method, payment_type, source_system, status, notes
          ) values ($1,$2,$3,$4,$5::date,$6,$7,$8,'tally','confirmed',$9)
          on conflict (company_id, external_ref) do nothing`,
          [
            mappedStudent.student_id,
            params.companyId,
            voucherId,
            `tally:${v.tallyGuid}`,
            v.voucherDate,
            netAmount,
            paymentMethod,
            category === "Admission Fee" ? "admission" : "regular",
            v.narration ?? "",
          ],
        );
      }

      // Notify on large transactions or cancellations
      if (Number(netAmount) >= largeThreshold && changeType === "created") {
        await createNotification({
          companyId: params.companyId,
          recipientRole: "principal",
          notificationType: "large_transaction",
          severity: "warning",
          title: `Large transaction synced (${v.voucherType})`,
          message: `Voucher ${v.voucherNumber || v.tallyGuid.slice(0, 8)} of ₹${netAmount} recorded on ${v.voucherDate}.`,
          linkHref: "/admin/dashboard/principal/today-transactions",
          entityRef: voucherId,
        });
      }

      await client.query("commit");
    } catch (err) {
      await client.query("rollback").catch(() => {});
      failed += 1;
      await query(
        `insert into accounting_sync_errors (job_id, device_id, company_id, entity_type, entity_ref, error_code, error_message)
         values ($1,$2,$3,'voucher',$4,'SYNC_VOUCHER_ERR',$5)`,
        [
          params.jobId ?? null,
          params.deviceId,
          params.companyId,
          v.tallyGuid,
          err instanceof Error ? err.message.slice(0, 500) : "Unknown voucher sync error",
        ],
      ).catch(() => {});
    } finally {
      client.release();
    }
  }

  if (maxAlterId > 0) {
    await query(
      `insert into accounting_sync_checkpoints (company_id, device_id, stream_name, last_alter_id, updated_at)
       values ($1, $2, 'vouchers', $3, now())
       on conflict (company_id, stream_name) do update set
         last_alter_id = greatest(accounting_sync_checkpoints.last_alter_id, excluded.last_alter_id),
         device_id = excluded.device_id,
         updated_at = now()`,
      [params.companyId, params.deviceId, maxAlterId],
    );
  }

  await query(
    `update accounting_connector_devices set
       total_synced_records = total_synced_records + $1,
       last_successful_sync_at = now(),
       status = case when is_paused then 'paused' when $2 > 0 then 'synchronization_failed' else 'connected' end,
       failed_records = $2,
       updated_at = now()
     where id = $3`,
    [inserted + updated, failed, params.deviceId],
  );

  await logAccountingAudit({
    companyId: params.companyId,
    actorId: params.deviceId,
    actorName: "Tally Connector",
    actorRole: "connector",
    action: "vouchers.sync",
    entityType: "accounting_vouchers",
    correlationId: params.correlationId,
    metadata: { inserted, updated, skipped, failed, maxAlterId },
  });

  if (inserted > 0 || updated > 0) {
    await Promise.all([
      invalidateAccountingCaches(),
      publishRealtimeEvent({
        companyId: params.companyId,
        eventType: "transactions_updated",
        payload: { inserted, updated, skipped, failed, at: new Date().toISOString() },
        dedupeKey: `tx:${params.companyId}:${params.correlationId}`,
      }),
    ]);
  }

  return { inserted, updated, skipped, failed, maxAlterId };
}
