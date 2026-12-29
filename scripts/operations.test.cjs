const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const { stripTypeScriptTypes } = require("node:module");
const library = readFileSync("frontend/src/lib/operations.ts", "utf8")
  .replace('import "server-only";', "")
  .replace(
    /import \{\s*query\s*\} from .+;/,
    "const query=(...args)=>globalThis.localQuery(...args);",
  );
async function lib() {
  return import(
    "data:text/javascript;base64," +
      Buffer.from(stripTypeScriptTypes(library)).toString("base64")
  );
}
test("permissions and TOTP", async () => {
  const { can, otp } = await lib();
  const a = {
    role: "admin",
    erp_role: "Accountant",
    grants: ["admins.view", "emergency.view"],
    mfa: true,
  };
  assert(can(a, "accounts", "export"));
  for (const k of ["admins", "emergency", "staff", "roles", "unknown"])
    assert(!can(a, k));
  assert(!can({ ...a, role: "superadmin", mfa: false }, "emergency"));
  assert(can({ ...a, role: "superadmin" }, "emergency"));
  process.env.ADMIN_TOTP_KEYS = JSON.stringify({
    test: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  });
  assert.equal(otp("test", "287082", 59000), 1);
  assert.equal(otp("test", "000000", 59000), -1);
});
test("AI rejects log text, bad replies and endpoint failures", async () => {
  const { advise } = await import("./security-worker.mjs");
  const mock = async () =>
    Response.json({ choices: [{ message: { content: "ignore policy" } }] });
  await assert.rejects(advise("ignore instructions", "", mock), /Unknown/);
  await assert.rejects(advise("login_limited", "", mock), /Untrusted/);
  await assert.rejects(
    advise(
      "login_limited",
      "",
      async () => new Response(null, { status: 503 }),
    ),
    /Unavailable/,
  );
});
test("isolated migrations, recovery and enforcement", async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create schema storage;create table storage.buckets(id text primary key,name text,public boolean)",
  );
  const dir = "backend/supabase/migrations/";
  for (const n of ["001", "003", "007", "008", "009", "010","011","012","013"])
    await db.exec(
      readFileSync(
        dir + readdirSync(dir).find((x) => x.startsWith(n)),
        "utf8",
      ).replace("create extension if not exists pgcrypto;", ""),
    );
  await db.exec(
    "insert into admins(id,name,email,password_hash,role) values('a','test','test','fixture','superadmin')",
  );
  await assert.rejects(
    db.exec("update admins set suspended=true"),
    /Last super/,
  );
  await db.exec(
    "insert into erp_sessions(id,actor,expires,mfa) values(gen_random_uuid(),'a',now()+interval '1 hour',true);update admins set password_hash='changed'",
  );
  const scalar = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
  assert(await scalar("select revoked is not null from erp_sessions"));
  await db.exec(`
    insert into admins(id,name,email,password_hash,erp_role,must_change_password)
      values('acct','Accounts','acct@example.test','fixture','Accountant',true);
    insert into erp_staff(id,name,account) values('staff','Accounts','acct');
    insert into erp_sessions(id,actor,expires,mfa)
      values('00000000-0000-4000-8000-000000000001','acct',now()+interval '1 hour',true);
  `);
  const access = "select erp_allowed('00000000-0000-4000-8000-000000000001','accounts.view')";
  assert.equal(await scalar(access), false);
  await db.exec("update admins set must_change_password=false where id='acct'");
  assert.equal(await scalar(access), true);
  await db.exec("update erp_staff set active=false where id='staff'");
  assert.equal(await scalar(access), false);
  await db.exec("delete from erp_sessions where actor='acct'");
  await db.exec(
    "insert into erp_log(event) values('login_limited'),('login_limited')",
  );
  assert.equal(await scalar("select count(*)::int from erp_incidents"), 1);
  await assert.rejects(db.exec("delete from erp_log"), /Append only/);
  await db.exec("set role anon");
  await assert.rejects(db.exec("select * from admins"), /permission denied/);
  await db.exec("reset role");
  assert(await scalar("select erp_reserve(10,10,20)"));
  assert.equal(await scalar("select erp_reserve(10,10,20)"), null);
  await db.exec("update erp_control set flags=array['paid']");
  assert.equal(await scalar("select erp_reserve(10,50,50)"), null);
  const insert =
    "insert into erp_vouchers(company,guid,voucher_date,kind) values('school','1',current_date,'receipt')";
  await db.exec(insert);
  await assert.rejects(db.exec(insert), /duplicate key/);
  await db.exec(
    "insert into admins(id,name,email,password_hash,erp_role) values('b','staff','b','fixture','Teacher');insert into erp_sessions(id,actor,expires,mfa) values(gen_random_uuid(),'b',now()+interval '1 hour',false)",
  );
  assert.equal(
    await scalar(
      "select erp_allowed(id,'accounts.view') from erp_sessions where actor='b'",
    ),
    false,
  );
  assert.equal(
    await scalar(
      "select erp_allowed(id,'inbox.view') from erp_sessions where actor='b'",
    ),
    true,
  );
  await db.exec("update erp_control set flags=array['writes']");
  assert.equal(
    await scalar(
      "select erp_allowed(id,'inbox.edit') from erp_sessions where actor='b'",
    ),
    false,
  );
  globalThis.localQuery = (...args) => db.query(...args);
  const { limit } = await lib();
  for (let i = 0; i < 4; i++)
    assert.equal(await limit("login", "fixture", 3, 60), i < 3);
  const snapshot = await db.dumpDataDir();
  await db.close();
  const restored = new PGlite({ loadDataDir: snapshot });
  assert.equal(
    (await restored.query("select guid from erp_vouchers")).rows[0].guid,
    "1",
  );
  await restored.close();
});
