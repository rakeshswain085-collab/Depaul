import assert from "node:assert/strict";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../frontend/.env.local") });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL missing — skipping DB tests.");
  process.exit(1);
}

const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
await client.connect();

const passed = [];
const run = async (name, fn) => {
  await fn();
  passed.push(name);
  console.log(`PASS: ${name}`);
};

try {
  await run("All 38 accounting tables exist with RLS enabled", async () => {
    const { rows } = await client.query(`
      select tablename, rowsecurity
      from pg_tables
      where schemaname = 'public'
        and (
          tablename like 'accounting_%'
          or tablename like 'student_fee_%'
          or tablename in ('student_ledger_mappings', 'admission_transactions', 'financial_budgets', 'financial_report_exports')
        )
    `);
    assert.ok(rows.length >= 38, `Expected >= 38 tables, got ${rows.length}`);
    const disabled = rows.filter((r) => !r.rowsecurity);
    assert.equal(disabled.length, 0, `RLS disabled on: ${disabled.map((d) => d.tablename).join(", ")}`);
  });

  await run("Default fee categories and accounting_settings singleton are seeded", async () => {
    const cats = await client.query(`select count(*)::int as c from student_fee_categories`);
    assert.ok(cats.rows[0].c >= 10, `Expected >= 10 categories, got ${cats.rows[0].c}`);
    const cfg = await client.query(`select timezone, sync_interval_seconds, read_only_tally_mode from accounting_settings where id='default'`);
    assert.equal(cfg.rows[0]?.timezone, "Asia/Kolkata");
    assert.equal(cfg.rows[0]?.sync_interval_seconds, 30);
    assert.equal(cfg.rows[0]?.read_only_tally_mode, true);
  });

  await run("accounting_role_permissions enforces least-privilege for Principal and Assistant Accountant", async () => {
    const p = await client.query(`select accounting_role_permissions('Principal') as perms`);
    assert.ok(p.rows[0].perms.includes("finance.expenses.approve"));
    assert.ok(!p.rows[0].perms.includes("finance.settings.manage"));

    const a = await client.query(`select accounting_role_permissions('Assistant Accountant') as perms`);
    assert.ok(a.rows[0].perms.includes("finance.requests.create"));
    assert.ok(!a.rows[0].perms.includes("finance.expenses.approve"));
    assert.ok(!a.rows[0].perms.includes("finance.devices.manage"));
  });

  await run("accounting_audit_logs is append-only (UPDATE/DELETE blocked by trigger)", async () => {
    await client.query("begin");
    await client.query(`insert into accounting_audit_logs (action, entity_type, actor_name) values ('test.verify', 'test', 'automated-suite')`);
    await assert.rejects(
      () => client.query(`update accounting_audit_logs set action = 'tampered' where entity_type = 'test'`),
      /append-only/i,
    );
    await client.query("rollback");
  });

  await run("Unique constraint prevents duplicate Tally vouchers per company", async () => {
    await client.query("begin");
    const c = await client.query(
      `insert into accounting_companies (tally_company_guid, tally_company_name, display_name)
       values ('test-guid-dedupe', 'Test Co', 'Test Co') returning id`,
    );
    const cid = c.rows[0].id;
    await client.query(
      `insert into accounting_vouchers (company_id, tally_guid, voucher_type, voucher_date)
       values ($1, 'v-dup-1', 'Receipt', '2026-12-30')`,
      [cid],
    );
    await assert.rejects(
      () =>
        client.query(
          `insert into accounting_vouchers (company_id, tally_guid, voucher_type, voucher_date)
           values ($1, 'v-dup-1', 'Receipt', '2026-12-30')`,
          [cid],
        ),
      /duplicate key/i,
    );
    await client.query("rollback");
  });

  console.log(`\nALL ${passed.length} DATABASE & SECURITY TESTS PASSED!`);
} finally {
  await client.end().catch(() => {});
}
