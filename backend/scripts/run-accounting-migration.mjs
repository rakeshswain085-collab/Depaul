import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../../frontend/.env.local") });
dotenv.config({ path: resolve(__dirname, "../.env") });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is missing. Aborting migration.");
  process.exit(1);
}

const sqlPath = resolve(
  __dirname,
  "../supabase/migrations/014_school_accounting_system.sql",
);
const sql = readFileSync(sqlPath, "utf8");

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

try {
  await client.connect();
  await client.query(sql);
  const { rows } = await client.query(`
    select count(*)::int as table_count
    from information_schema.tables
    where table_schema = 'public'
      and (
        table_name like 'accounting_%'
        or table_name like 'student_fee_%'
        or table_name in ('student_ledger_mappings', 'admission_transactions', 'financial_budgets', 'financial_report_exports')
      )
  `);
  console.log(
    `Migration 014_school_accounting_system.sql applied successfully. Accounting tables present: ${rows[0]?.table_count ?? 0}`,
  );
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
