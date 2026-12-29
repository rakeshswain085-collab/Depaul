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
import { normalizeWebsiteSettings } from "@/lib/website-settings-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SocialLinksPayload = {
  phone: string;
  email: string;
  youtube: string;
  facebook: string;
  twitter: string;
  instagram: string;
  whatsapp: string;
  magazine: string;
};

function isValidOptionalHttpUrl(value: string): boolean {
  if (!value) return true;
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

function extractPayload(settings: SocialLinksPayload): SocialLinksPayload {
  return {
    phone: settings.phone,
    email: settings.email,
    youtube: settings.youtube,
    facebook: settings.facebook,
    twitter: settings.twitter,
    instagram: settings.instagram,
    whatsapp: settings.whatsapp,
    magazine: settings.magazine,
  };
}

export async function GET() {
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;
    if (
      !hasAdminPermission(auth.admin, "social-links") &&
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design")
    ) {
      return errorResponse(
        "You do not have permission to view Social Media & Top Bar Links.",
        403,
      );
    }

    const record = await getWebsiteSettingsRecord();

    return NextResponse.json(
      {
        success: true,
        links: extractPayload(record.settings),
        updatedAt: record.updatedAt,
        updatedBy: record.updatedBy,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/social-links failed:", error);
    return errorResponse("Unable to load social media & top bar settings.", 500);
  }
}

export async function PUT(request: NextRequest) {
  const meta = getClientRequestMeta(request);
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;
    if (
      !hasAdminPermission(auth.admin, "social-links") &&
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design")
    ) {
      return errorResponse(
        "You do not have permission to update Social Media & Top Bar Links.",
        403,
      );
    }

    const body = (await request.json()) as {
      links?: Partial<SocialLinksPayload>;
    } & Partial<SocialLinksPayload>;

    const input: Partial<SocialLinksPayload> = body.links ?? body;
    const current = await getWebsiteSettingsRecord();

    const rawPhone =
      typeof input.phone === "string"
        ? input.phone.trim()
        : current.settings.phone;
    const rawEmail =
      typeof input.email === "string"
        ? input.email.trim()
        : current.settings.email;

    if (!rawPhone || rawPhone.length > 80) {
      return errorResponse("Enter valid phone number(s) (max 80 characters).");
    }
    if (
      !rawEmail ||
      rawEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
    ) {
      return errorResponse("Enter a valid school contact email address.");
    }

    const nextLinks: SocialLinksPayload = {
      phone: rawPhone,
      email: rawEmail,
      youtube:
        typeof input.youtube === "string"
          ? input.youtube.trim()
          : current.settings.youtube,
      facebook:
        typeof input.facebook === "string"
          ? input.facebook.trim()
          : current.settings.facebook,
      twitter:
        typeof input.twitter === "string"
          ? input.twitter.trim()
          : current.settings.twitter,
      instagram:
        typeof input.instagram === "string"
          ? input.instagram.trim()
          : current.settings.instagram,
      whatsapp:
        typeof input.whatsapp === "string"
          ? input.whatsapp.trim()
          : current.settings.whatsapp,
      magazine:
        typeof input.magazine === "string"
          ? input.magazine.trim()
          : current.settings.magazine,
    };

    const urlLabels: Array<[keyof SocialLinksPayload, string]> = [
      ["youtube", "YouTube Channel URL"],
      ["facebook", "Facebook Page URL"],
      ["twitter", "X (Twitter) Profile URL"],
      ["instagram", "Instagram Profile URL"],
      ["whatsapp", "WhatsApp Link URL"],
      ["magazine", "School Magazine URL"],
    ];

    for (const [key, label] of urlLabels) {
      const val = nextLinks[key];
      if (val.length > 500) {
        return errorResponse(`${label} exceeds maximum length (500 chars).`);
      }
      if (!isValidOptionalHttpUrl(val)) {
        return errorResponse(
          `${label} must start with http:// or https:// (or leave blank to hide).`,
        );
      }
    }

    for (const [key, val] of Object.entries(nextLinks)) {
      const issue = detectMaliciousPayload(val, { checkSql: false });
      if (issue) {
        await logSecurityEvent({
          eventType: "XSS_INJECTION_ATTEMPT",
          severity: "high",
          actor: auth.admin.loginId || auth.admin.email,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          path: meta.path,
          summary: `Blocked disallowed payload in Social & Top Bar (${key}): ${issue}`,
        });
        return errorResponse(`Invalid or unsafe text detected in ${key}.`);
      }
    }

    const merged = normalizeWebsiteSettings({
      ...current.settings,
      ...nextLinks,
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
      summary: `${auth.admin.name} updated Top Bar & Social Media Links`,
      resolved: true,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/contact");
    revalidatePath("/admin/dashboard/social-links");
    revalidatePath("/admin/dashboard/settings");

    return NextResponse.json({
      success: true,
      links: extractPayload(saved.settings),
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy,
      message: "Top bar and social media links saved across website & app.",
    });
  } catch (error) {
    console.error("PUT /api/admin/social-links failed:", error);
    return errorResponse("Unable to save social media & top bar settings.", 500);
  }
}
