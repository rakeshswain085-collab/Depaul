import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminAuthorization } from "@/lib/auth";
import {
  detectMaliciousPayload,
  getClientRequestMeta,
  logSecurityEvent,
} from "@/lib/security-audit";
import { getWebDesignRecord, saveWebDesignState } from "@/lib/web-design";
import {
  DEFAULT_WEB_DESIGN_STATE,
  WEB_DESIGN_PAGES,
  normalizeWebDesignState,
} from "@/lib/web-design-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

function revalidatePublicSite() {
  revalidatePath("/", "layout");
  for (const page of WEB_DESIGN_PAGES) {
    revalidatePath(page.path);
  }
}

export async function GET() {
  try {
    const auth = await requireAdminAuthorization("web-design");
    if (!auth.ok) return auth.response;

    const record = await getWebDesignRecord();
    return NextResponse.json(
      {
        success: true,
        ...record,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/web-design failed:", error);
    return errorResponse("Unable to load manual web design state.", 500);
  }
}

export async function PUT(request: NextRequest) {
  const meta = getClientRequestMeta(request);
  try {
    const auth = await requireAdminAuthorization("web-design");
    if (!auth.ok) return auth.response;

    const body = (await request.json()) as Record<string, unknown>;
    const updatedBy = auth.admin.name || auth.admin.email;

    if (body.action === "reset") {
      const saved = await saveWebDesignState(DEFAULT_WEB_DESIGN_STATE, updatedBy);

      revalidatePublicSite();
      await logSecurityEvent({
        eventType: "WEB_DESIGN_UPDATED",
        severity: "info",
        actor: auth.admin.loginId || auth.admin.email,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `${auth.admin.name} reset Manual Web Design to defaults`,
        resolved: true,
      });
      return NextResponse.json({
        success: true,
        ...saved,
        message: "Manual web design restored to defaults.",
      });
    }

    if (body.action === "reset-page" && typeof body.pathname === "string") {
      const current = await getWebDesignRecord();
      const prefix = `${body.pathname}::`;
      const filteredElements = Object.fromEntries(
        Object.entries(current.design.elements).filter(
          ([key]) => !key.startsWith(prefix),
        ),
      );
      const filteredBlocks = current.design.customBlocks.filter(
        (block) => block.pagePath !== body.pathname,
      );
      const saved = await saveWebDesignState(
        {
          ...current.design,
          elements: filteredElements,
          customBlocks: filteredBlocks,
        },
        updatedBy,
      );

      revalidatePublicSite();
      return NextResponse.json({
        success: true,
        ...saved,
        message: `Design changes and added blocks on ${body.pathname} cleared.`,
      });
    }

    const rawPayload = (
      body.design && typeof body.design === "object" ? body.design : body
    ) as Record<string, unknown>;
    const rawTheme =
      rawPayload.theme && typeof rawPayload.theme === "object"
        ? (rawPayload.theme as Record<string, unknown>)
        : {};
    const rawCustomCss =
      typeof rawTheme.customCss === "string" ? rawTheme.customCss : "";
    const rawCssIssue =
      detectMaliciousPayload(rawCustomCss, { allowCss: true }) ||
      detectMaliciousPayload(rawCustomCss, { checkSql: false });
    if (rawCssIssue) {
      await logSecurityEvent({
        eventType: "XSS_INJECTION_ATTEMPT",
        severity: "high",
        actor: auth.admin.loginId || auth.admin.email,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `Blocked unsafe CSS injection in Web Design Studio: ${rawCssIssue}`,
      });
      return errorResponse(`Unsafe CSS directive blocked: ${rawCssIssue}.`);
    }

    const nextDesign = normalizeWebDesignState(body.design ?? body);
    const cssIssue = detectMaliciousPayload(nextDesign.theme.customCss, {
      allowCss: true,
    });
    if (cssIssue) {
      await logSecurityEvent({
        eventType: "XSS_INJECTION_ATTEMPT",
        severity: "high",
        actor: auth.admin.loginId || auth.admin.email,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `Blocked unsafe CSS injection in Web Design Studio: ${cssIssue}`,
      });
      return errorResponse(`Unsafe CSS directive blocked: ${cssIssue}.`);
    }

    const saved = await saveWebDesignState(nextDesign, updatedBy);

    revalidatePublicSite();

    return NextResponse.json({
      success: true,
      ...saved,
      message: "Manual web design saved to database and published live.",
    });
  } catch (error) {
    console.error("PUT /api/admin/web-design failed:", error);
    return errorResponse("Unable to save manual web design.", 500);
  }
}
