import { localLimit, preErpLogin } from "@/lib/pre-erp";
import { boundedJson, acceptSource, trustedSource } from "@/lib/gateway";
import { limit, otp } from "@/lib/operations";

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { query } from "@/lib/database";
import { createAdminSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // Reject cross-origin browser requests.
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");

    if (origin && host && new URL(origin).host !== host) {
      return NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 },
      );
    }

    const legacy = await preErpLogin();
    if (
      legacy
        ? !localLimit("")
        : !(await acceptSource(request, "login")) ||
          !(await limit("login", "global", 120, 60))
    )
      return NextResponse.json({ error: "Try later" }, { status: 429 });
    const body = await boundedJson(request).catch(() => null);
    if (!body)
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !password ||
      password.length > 200
    ) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 400 },
      );
    }

    if (
      legacy ? !localLimit(email) : !(await limit("account", email, 8, 300))
    ) {
      if (!legacy)
        await query(
          "insert into erp_log(event,source) values ('login_limited',$1)",
          [trustedSource(request)],
        );
      return NextResponse.json({ error: "Try later" }, { status: 429 });
    }
    const result = await query<{
      role: string;
      erp_role: string | null;
      flags: string[];
      id: string;
      password_hash: string;
      is_active: boolean;
      must_change_password?: boolean;
    }>(
      legacy
        ? "select id,role,null::text as erp_role,array[]::text[] as flags,password_hash,is_active from public.admins where email=$1"
        : "select a.id,role,erp_role,flags,password_hash,is_active,coalesce((to_jsonb(a)->>'must_change_password')::boolean,false) must_change_password from admins a cross join erp_control where email = $1 and not suspended and not exists(select from erp_staff where account=a.id and not active)",
      [email],
    );
    const admin = result.rows[0];

    const step = admin ? otp(admin.id, body.code) : -1;
    const required =
      admin &&
      (process.env.REQUIRE_MFA === "true" ||
        Object.hasOwn(
          JSON.parse(process.env.ADMIN_TOTP_KEYS || "{}"),
          admin.id,
        ));
    if (
      !admin ||
      (required && step < 0) ||
      (admin.flags.includes("login") &&
        (admin.role !== "superadmin" || step < 0)) ||
      !admin.is_active ||
      !(await bcrypt.compare(password, admin.password_hash))
    ) {
      if (!legacy)
        await query(
          "insert into erp_log(event,source) values ('login_failed',$1)",
          [trustedSource(request)],
        );
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    await createAdminSession(
      admin.id,
      step >= 0,
      step,
      admin.password_hash,
      legacy,
    );

    return NextResponse.json({
      success: true,
      redirectTo:
        admin.must_change_password
          ? "/admin/staff-password"
          : admin.erp_role === "Accountant"
            ? "/admin/dashboard/accountant"
            : admin.erp_role === "Principal"
              ? "/admin/dashboard/principal"
              : admin.erp_role === "Admission Officer"
                ? "/operations?m=enquiries"
                : admin.erp_role || admin.flags.length
                  ? "/operations"
                  : "/admin/dashboard",
    });
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? String(error.code) : "";
    console.error(
      "Admin login failed",
      /^[A-Z0-9_]{5,24}$/.test(code) ? code : "configuration",
    );
    if (code === "42P01" || code === "42703")
      return NextResponse.json(
        {
          error:
            "Sign-in is unavailable until the database upgrade is complete.",
        },
        { status: 503 },
      );

    if (error instanceof Error && /EMAXCONNSESSION|max clients reached/i.test(error.message)) {
      return NextResponse.json(
        { error: "Database connection pool is busy. Please try again in a few seconds." },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { error: "Unable to sign in. Check the server configuration." },
      { status: 500 },
    );
  }
}
