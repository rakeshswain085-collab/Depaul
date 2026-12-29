import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { requireAdminAuthorization } from "@/lib/auth";
import {
  detectMaliciousPayload,
  getClientRequestMeta,
  logSecurityEvent,
} from "@/lib/security-audit";
import {
  getWebsiteSettingsRecord,
  saveWebsiteSettings,
} from "@/lib/website-settings";
import {
  DEFAULT_HEADER_LOGOS,
  normalizeHeaderLogos,
  normalizeWebsiteSettings,
  type HeaderLogoItem,
} from "@/lib/website-settings-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidImageUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidOptionalLinkUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function GET() {
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;
    if (
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design")
    ) {
      return errorResponse(
        "You do not have permission to view Header Partner Logos.",
        403,
      );
    }

    const record = await getWebsiteSettingsRecord();
    return NextResponse.json(
      {
        success: true,
        headerLogos: record.settings.headerLogos,
        updatedAt: record.updatedAt,
        updatedBy: record.updatedBy,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/header-logos failed:", error);
    return errorResponse("Unable to load header partner logos.", 500);
  }
}

export async function PUT(request: NextRequest) {
  const meta = getClientRequestMeta(request);
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;
    if (
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design")
    ) {
      return errorResponse(
        "You do not have permission to update Header Partner Logos.",
        403,
      );
    }

    const body = (await request.json()) as {
      action?: string;
      headerLogos?: unknown;
    };

    const nextLogos: HeaderLogoItem[] =
      body.action === "reset"
        ? DEFAULT_HEADER_LOGOS.map((item) => ({ ...item }))
        : normalizeHeaderLogos(body.headerLogos);

    for (const logo of nextLogos) {
      if (!isValidImageUrl(logo.imageUrl)) {
        return errorResponse(
          `Logo "${logo.title}" has an invalid image URL.`,
        );
      }
      if (!isValidOptionalLinkUrl(logo.linkUrl)) {
        return errorResponse(
          `Logo "${logo.title}" link URL must start with http://, https://, or /.`,
        );
      }
      for (const [field, val] of [
        ["title", logo.title],
        ["imageUrl", logo.imageUrl],
        ["linkUrl", logo.linkUrl],
      ]) {
        const issue = detectMaliciousPayload(val, { checkSql: false });
        if (issue) {
          await logSecurityEvent({
            eventType: "XSS_INJECTION_ATTEMPT",
            severity: "high",
            actor: auth.admin.loginId || auth.admin.email,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            path: meta.path,
            summary: `Blocked disallowed payload in Header Logos (${field}): ${issue}`,
          });
          return errorResponse(`Invalid or unsafe text detected in ${field}.`);
        }
      }
    }

    const current = await getWebsiteSettingsRecord();
    const merged = normalizeWebsiteSettings({
      ...current.settings,
      headerLogos: nextLogos,
    });

    const saved = await saveWebsiteSettings(
      merged,
      auth.admin.name || auth.admin.email,
    );


    await logSecurityEvent({
      eventType: "SETTINGS_UPDATED",
      severity: "info",
      actor: auth.admin.loginId || auth.admin.email,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      path: meta.path,
      summary:
        body.action === "reset"
          ? `${auth.admin.name} restored default header partner logos`
          : `${auth.admin.name} updated header partner & initiative logos (${saved.settings.headerLogos.length} items)`,
      resolved: true,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/admin/dashboard/settings");

    return NextResponse.json({
      success: true,
      headerLogos: saved.settings.headerLogos,
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy,
      message:
        body.action === "reset"
          ? "Default header partner logos restored."
          : "Header partner logos saved and published to the website.",
    });
  } catch (error) {
    console.error("PUT /api/admin/header-logos failed:", error);
    return errorResponse("Unable to save header partner logos.", 500);
  }
}
