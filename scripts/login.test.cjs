const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("node:crypto");
test("pre-migration sign-in is local only and cannot grant ERP access", async () => {
  const password = randomUUID();
  const account = {
    id: "fixture",
    name: "Fixture",
    email: "fixture@example.invalid",
    is_active: true,
    role: "admin",
    password_hash: await bcrypt.hash(password, 4),
    erp_role: null,
    flags: [],
  };
  let token = "",
    legacy = true;
  const env = {
    NODE_ENV: "development",
    LOCAL_PRE_ERP_LOGIN: "true",
    ADMIN_SESSION_SECRET: randomUUID(),
  };
  const deps = {
    "server-only": {},
    "next/headers": {
      headers: async () => new Headers(),
      cookies: async () => ({
        get: () => ({ value: token }),
        set: (_, v) => {
          token = v;
        },
      }),
    },
    "@/lib/database": {
      query: async (sql) => {
        if (sql.includes("pg_catalog")) return { rows: [{ legacy }] };
        assert.match(sql, /from public.admins where/);
        return { rows: [account] };
      },
    },
  };
  function load(name) {
    const src = fs.readFileSync("frontend/src/" + name + ".ts", "utf8");
    const code = ts.transpileModule(src, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText;
    const exports = {};
    new Function("exports", "require", "process", code)(
      exports,
      (k) => deps[k.replace(/^\.\//, "@/lib/")] ?? require(k),
      { env },
    );
    return exports;
  }
  for (const name of ["admin-permissions","pre-erp", "operations", "gateway", "auth"])
    deps["@/lib/" + name] = load("lib/" + name);
  const { POST } = load("app/api/admin/login/route");
  const { getCurrentAdmin, destroyAdminSession } = deps["@/lib/auth"];
  const login = (p) =>
    POST(
      new Request("http://localhost/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: account.email, password: p }),
      }),
    );
  assert.equal((await login("invalid")).status, 401);
  assert.equal((await login(password)).status, 200);
  assert.equal((await getCurrentAdmin()).id, account.id);
  assert.equal(await getCurrentAdmin(true), null);
  legacy = false;
  assert.equal(await getCurrentAdmin(), null);
  legacy = true;
  env.NODE_ENV = "production";
  assert.equal(await getCurrentAdmin(), null);
  env.NODE_ENV = "development";
  env.REQUIRE_MFA = "true";
  assert.equal(await getCurrentAdmin(), null);
  delete env.REQUIRE_MFA;
  await destroyAdminSession();
  assert.equal(await getCurrentAdmin(), null);
});
