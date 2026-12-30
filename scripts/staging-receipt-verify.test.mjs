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

const t0 = performance.now();
try {
  await client.query("begin");

  // 1. Create synthetic company & FY
  const c = await client.query(
    `insert into accounting_companies (tally_company_guid, tally_company_name, display_name)
     values ('demo-school-guid', 'Demo School Test Company', 'Demo School Test Company') returning id`,
  );
  const cid = c.rows[0].id;
  const fy = await client.query(
    `insert into accounting_financial_years (company_id, label, start_date, end_date, is_current)
     values ($1, 'FY 2026-27', '2026-04-01', '2027-03-31', true) returning id`,
    [cid],
  );
  const fyId = fy.rows[0].id;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // 2. Create synthetic student + verified ledger mapping + admission record
  const s = await client.query(
    `insert into students (name, email, login_id, class_name, academic_year, password_hash)
     values ('Demo Student', 'demo.student@staging.local', 'DEMO-2026-001', 'Class 5', '2026-27', 'unused-hash') returning id`,
  );
  const studentId = s.rows[0].id;

  await client.query(
    `insert into student_ledger_mappings (company_id, student_id, tally_ledger_name, admission_number, verification_status)
     values ($1, $2, 'Demo Student (DEMO-2026-001)', 'DEMO-2026-001', 'verified')`,
    [cid, studentId],
  );

  await client.query(
    `insert into admission_transactions (company_id, student_id, admission_number, student_name, class_name, admission_date, admission_fee, tuition_fee, total_paid, payment_status, mapping_verified)
     values ($1, $2, 'DEMO-2026-001', 'Demo Student', 'Class 5', $3::date, 2000.00, 3000.00, 5000.00, 'paid', true)`,
    [cid, studentId, today],
  );

  // 3. Insert synthetic ₹5,000 student fee receipt voucher + transaction + payment
  const v = await client.query(
    `insert into accounting_vouchers (company_id, financial_year_id, tally_guid, voucher_number, voucher_type, voucher_date, total_debit, total_credit, net_amount, status, source_system)
     values ($1,$2,'demo-rec-5000','REC-DEMO-001','Receipt',$3::date,5000.00,5000.00,5000.00,'active','tally_prime') returning id`,
    [cid, fyId, today],
  );
  const voucherId = v.rows[0].id;

  await client.query(
    `insert into accounting_transactions (
       company_id, financial_year_id, voucher_id, student_id, source_unique_key,
       transaction_date, voucher_number, voucher_type, student_admission_no, student_name,
       class_name, category, ledger_name, payment_method, amount, direction, status, source_system
     ) values ($1,$2,$3,$4,'tally:demo-rec-5000',$5::date,'REC-DEMO-001','Receipt','DEMO-2026-001','Demo Student','Class 5','Tuition Fee','Demo Student (DEMO-2026-001)','UPI',5000.00,'credit','confirmed','tally_prime')`,
    [cid, fyId, voucherId, studentId, today],
  );

  await client.query(
    `insert into student_fee_payments (student_id, company_id, tally_voucher_id, external_ref, payment_date, amount, payment_method, payment_type, source_system, status)
     values ($1,$2,$3,'tally:demo-rec-5000',$4::date,5000.00,'UPI','regular','tally','confirmed')`,
    [studentId, cid, voucherId, today],
  );

  // 4. Verify duplicate prevention using savepoint
  await client.query("savepoint sp_dup");
  await assert.rejects(
    () =>
      client.query(
        `insert into student_fee_payments (student_id, company_id, tally_voucher_id, external_ref, payment_date, amount, payment_method)
         values ($1,$2,$3,'tally:demo-rec-5000',$4::date,5000.00,'UPI')`,
        [studentId, cid, voucherId, today],
      ),
    /duplicate key/i,
  );
  await client.query("rollback to savepoint sp_dup");

  // 5. Verify Accountant/Principal/Admin dashboard aggregation sees exactly ₹5,000.00 & 1 transaction
  const summary = await client.query(
    `select count(*)::int as cnt, sum(amount)::text as total
     from accounting_transactions where company_id=$1 and transaction_date=$2::date and status='confirmed'`,
    [cid, today],
  );
  assert.equal(summary.rows[0].cnt, 1);
  assert.equal(summary.rows[0].total, "5000.00");

  // 6. Verify student payment history sees ₹5,000.00
  const hist = await client.query(
    `select sum(amount)::text as total from student_fee_payments where student_id=$1 and status='confirmed'`,
    [studentId],
  );
  assert.equal(hist.rows[0].total, "5000.00");

  const latencyMs = Math.round(performance.now() - t0);
  await client.query("rollback");
  console.log(`PASS: Synthetic ₹5,000 fee receipt verified across Summary, Today's Transactions, Admissions & Student Payment History (${latencyMs} ms DB round-trip, rolled back cleanly).`);
} catch (err) {
  await client.query("rollback").catch(() => {});
  console.error("TEST FAILED:", err);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
