import assert from "node:assert/strict";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../frontend/.env.local") });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL missing.");
  process.exit(1);
}

const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
await client.connect();

try {
  // Everything runs in a single rolled-back transaction so production data is untouched.
  await client.query("begin");

  const cRes = await client.query(
    `insert into accounting_companies (tally_company_guid, tally_company_name, display_name)
     values ('synth-co-guid', 'Synthetic Test School', 'Synthetic Test School') returning id`,
  );
  const cid = cRes.rows[0].id;

  const fyRes = await client.query(
    `insert into accounting_financial_years (company_id, label, start_date, end_date, is_current)
     values ($1, 'FY 2026-27', '2026-04-01', '2027-03-31', true) returning id`,
    [cid],
  );
  const fyId = fyRes.rows[0].id;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // Seed synthetic transactions: Tuition credit, Expense debit, Contra transfer, Cancelled receipt, Refund debit
  const insertTx = (key, cat, dir, amt, status = "confirmed") =>
    client.query(
      `insert into accounting_transactions (
        company_id, financial_year_id, source_unique_key, transaction_date,
        voucher_type, category, amount, direction, status, source_system
      ) values ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,'tally')`,
      [cid, fyId, key, today, cat === "Contra" ? "Contra" : "Receipt", cat, amt, dir, status],
    );

  await insertTx("t1", "Tuition Fee", "credit", "5000.00");
  await insertTx("t2", "Admission Fee", "credit", "2500.50");
  await insertTx("t3", "Expenditure", "debit", "1200.25");
  await insertTx("t4", "Contra", "credit", "10000.00"); // Must NOT count as income or expenditure!
  await insertTx("t5", "Tuition Fee", "credit", "9999.00", "cancelled"); // Must NOT count!
  await insertTx("t6", "Refund", "debit", "500.00");

  // Re-verify exact decimal sums with Contra & Cancelled excluded
  const agg = await client.query(
    `select
       coalesce(sum(amount) filter (where direction='credit' and category <> 'Contra' and status not in ('cancelled','deleted_in_tally')), 0)::text as total_income,
       coalesce(sum(amount) filter (where direction='debit' and category in ('Expenditure','Salary') and status not in ('cancelled','deleted_in_tally')), 0)::text as total_exp,
       coalesce(sum(amount) filter (where category='Refund' and status not in ('cancelled','deleted_in_tally')), 0)::text as total_refunds,
       count(*) filter (where status not in ('cancelled','deleted_in_tally'))::int as active_count
     from accounting_transactions where company_id = $1`,
    [cid],
  );

  assert.equal(agg.rows[0].total_income, "7500.50", "Income must equal 5000.00 + 2500.50 (excluding Contra & Cancelled)");
  assert.equal(agg.rows[0].total_exp, "1200.25", "Expenditure must equal 1200.25");
  assert.equal(agg.rows[0].total_refunds, "500.00", "Refunds must equal 500.00");
  assert.equal(agg.rows[0].active_count, 5, "Cancelled voucher must not be counted in active transactions");
  console.log("PASS: Exact decimal income/expense/refund/contra/cancelled math verified");

  // Verify ledger balances (cash & bank separate)
  await client.query(
    `insert into accounting_ledgers (company_id, tally_guid, name, ledger_type, opening_balance, closing_balance) values
     ($1,'l-cash','Cash in Hand','cash',10000.00,15000.00),
     ($1,'l-bank','SBI Main Account','bank',200000.00,205000.00)`,
    [cid],
  );
  const bal = await client.query(
    `select
       sum(closing_balance) filter (where ledger_type='cash')::text as cash,
       sum(closing_balance) filter (where ledger_type='bank')::text as bank
     from accounting_ledgers where company_id = $1`,
    [cid],
  );
  assert.equal(bal.rows[0].cash, "15000.00");
  assert.equal(bal.rows[0].bank, "205000.00");
  console.log("PASS: Cash & Bank closing balance separation verified");

  // Verify admission pending calculation (generated column)
  const adm = await client.query(
    `insert into admission_transactions (
       company_id, admission_number, student_name, class_name, admission_date,
       admission_fee, registration_fee, tuition_fee, total_paid, payment_status
     ) values ($1,'ADM-TEST-999','Test Student','Class 1',$2::date,2000.00,500.00,1500.00,2500.00,'partial')
     returning total_payable::text, greatest(total_payable - total_paid, 0)::text as pending`,
    [cid, today],
  );
  assert.equal(adm.rows[0].total_payable, "4000.00");
  assert.equal(adm.rows[0].pending, "1500.00");
  console.log("PASS: Admission payable & pending generated calculations verified");

  // Verify duplicate transaction source key rejection
  await assert.rejects(() => insertTx("t1", "Tuition Fee", "credit", "5000.00"), /duplicate key/i);
  console.log("PASS: Duplicate transaction source_unique_key prevented by DB constraint");

  await client.query("rollback");
  console.log("\nALL FINANCIAL CALCULATION & INTEGRITY TESTS PASSED (zero synthetic data persisted)!");
} catch (err) {
  await client.query("rollback").catch(() => {});
  console.error("TEST FAILED:", err);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
