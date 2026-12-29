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
  DEFAULT_WEBSITE_SETTINGS,
  normalizeWebsiteSettings,
} from "@/lib/website-settings-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidOptionalUrl(value: string): boolean {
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

export async function GET() {
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;
    if (
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design")
    ) {
      return errorResponse(
        "You do not have permission for Website Settings.",
        403,
      );
    }

    const record = await getWebsiteSettingsRecord();

    return NextResponse.json(
      {
        success: true,
        ...record,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/settings failed:", error);
    return errorResponse("Unable to load website settings.", 500);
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
        "You do not have permission to update Website Settings.",
        403,
      );
    }

    const body = await request.json();
    const rawInput = (body.settings ?? body) as Record<string, unknown>;

    const nextSettings =
      body.action === "reset"
        ? DEFAULT_WEBSITE_SETTINGS
        : normalizeWebsiteSettings(rawInput);

    if (body.action !== "reset") {
      const hasRawLat =
        rawInput.schoolLat !== undefined &&
        rawInput.schoolLat !== null &&
        rawInput.schoolLat !== "";
      const hasRawLng =
        rawInput.schoolLng !== undefined &&
        rawInput.schoolLng !== null &&
        rawInput.schoolLng !== "";
      if (hasRawLat !== hasRawLng) {
        return errorResponse(
          "Provide both School Latitude and Longitude, or leave both empty.",
        );
      }
      if (
        hasRawLat &&
        hasRawLng &&
        (nextSettings.schoolLat === null || nextSettings.schoolLng === null)
      ) {
        return errorResponse(
          "Enter valid School Latitude (-90 to 90) and Longitude (-180 to 180).",
        );
      }
    }

    if (
      nextSettings.schoolName.length > 200 ||
      nextSettings.logoName.length > 200 ||
      nextSettings.shortName.length > 150 ||
      nextSettings.tagline.length > 200 ||
      nextSettings.affiliation.length > 50 ||
      nextSettings.address.length > 400 ||
      nextSettings.phone.length > 80 ||
      nextSettings.email.length > 254
    ) {
      return errorResponse("One or more website setting fields exceed maximum length.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextSettings.email)) {
      return errorResponse("Enter a valid school contact email address.");
    }

    if (
      nextSettings.staffIdPrefix.length > 12 ||
      !/^[A-Z0-9._-]*$/.test(nextSettings.staffIdPrefix)
    ) {
      return errorResponse(
        "Staff ID Prefix must be up to 12 characters using letters, numbers, dots, underscores, or hyphens.",
      );
    }

    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(nextSettings.staffEmailDomain)) {
      return errorResponse(
        "Staff Email Domain must be a valid domain such as school.local or myinstitution.edu.in.",
      );
    }

    const urlsToCheck: Array<[string, string]> = [
      ["YouTube URL", nextSettings.youtube],
      ["Facebook URL", nextSettings.facebook],
      ["X (Twitter) URL", nextSettings.twitter],
      ["Instagram URL", nextSettings.instagram],
      ["WhatsApp URL", nextSettings.whatsapp],
      ["Magazine URL", nextSettings.magazine],
      ["Google Play Store URL", nextSettings.playStoreUrl],
      ["Apple App Store URL", nextSettings.appStoreUrl],
      ["iOS Direct Download URL", nextSettings.iosDirectUrl],
    ];

    for (const [label, url] of urlsToCheck) {
      if (!isValidOptionalUrl(url)) {
        return errorResponse(`${label} must start with http:// or https://.`);
      }
    }

    for (const logo of nextSettings.headerLogos) {
      if (
        logo.imageUrl &&
        !logo.imageUrl.startsWith("/") &&
        !isValidOptionalUrl(logo.imageUrl)
      ) {
        return errorResponse(
          `Header logo "${logo.title}" has an invalid image URL.`,
        );
      }
      if (
        logo.linkUrl &&
        !logo.linkUrl.startsWith("/") &&
        !isValidOptionalUrl(logo.linkUrl)
      ) {
        return errorResponse(
          `Header logo "${logo.title}" link URL must start with http://, https://, or /.`,
        );
      }
      for (const [subField, subVal] of [
        ["headerLogo.title", logo.title],
        ["headerLogo.imageUrl", logo.imageUrl],
        ["headerLogo.linkUrl", logo.linkUrl],
      ]) {
        const logoIssue = detectMaliciousPayload(subVal, { checkSql: false });
        if (logoIssue) {
          await logSecurityEvent({
            eventType: "XSS_INJECTION_ATTEMPT",
            severity: "high",
            actor: auth.admin.loginId || auth.admin.email,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            path: meta.path,
            summary: `Blocked disallowed payload in Website Settings (${subField}): ${logoIssue}`,
          });
          return errorResponse(
            `Invalid script or unsafe HTML detected in ${subField}.`,
          );
        }
      }
    }

    for (const [field, value] of Object.entries(nextSettings)) {
      if (typeof value !== "string") continue;
      const issue = detectMaliciousPayload(value, { checkSql: false });
      if (issue) {
        await logSecurityEvent({
          eventType: "XSS_INJECTION_ATTEMPT",
          severity: "high",
          actor: auth.admin.loginId || auth.admin.email,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          path: meta.path,
          summary: `Blocked disallowed script payload in Website Settings (${field}): ${issue}`,
        });
        return errorResponse(`Invalid script or unsafe HTML detected in ${field}.`);
      }
    }

    const saved = await saveWebsiteSettings(
      nextSettings,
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
          ? `${auth.admin.name} reset website settings to defaults`
          : `${auth.admin.name} updated website settings & links`,
      resolved: true,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/admission");
    revalidatePath("/affiliation");
    revalidatePath("/contact");
    revalidatePath("/download");
    revalidatePath("/admin/dashboard/admins");
    revalidatePath("/admin/dashboard/settings");

    return NextResponse.json({
      success: true,
      ...saved,
      message:
        body.action === "reset"
          ? "Website settings restored to school defaults."
          : "Website settings saved and published.",
    });
  } catch (error) {
    console.error("PUT /api/admin/settings failed:", error);
    return errorResponse("Unable to save website settings.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  const meta = getClientRequestMeta(request);
  try {
    const auth = await requireAdminAuthorization();
    if (!auth.ok) return auth.response;

    const body = (await request.json()) as Record<string, unknown>;
    const isSchoolLocationPatch = body.action === "school-location";

    if (
      !hasAdminPermission(auth.admin, "settings") &&
      !hasAdminPermission(auth.admin, "web-design") &&
      auth.admin.role !== "superadmin"
    ) {
      return errorResponse(
        "You do not have permission to update these settings.",
        403,
      );
    }

    const current = await getWebsiteSettingsRecord();

    if (isSchoolLocationPatch) {
      const clearPin = body.clear === true;
      const lat = clearPin ? null : Number(body.schoolLat);
      const lng = clearPin ? null : Number(body.schoolLng);
      if (
        !clearPin &&
        (body.schoolLat === undefined ||
          body.schoolLat === null ||
          body.schoolLat === "" ||
          body.schoolLng === undefined ||
          body.schoolLng === null ||
          body.schoolLng === "" ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat! < -90 ||
          lat! > 90 ||
          lng! < -180 ||
          lng! > 180)
      ) {
        return errorResponse(
          "Select a point on the map or enter valid School Latitude (-90 to 90) and Longitude (-180 to 180).",
        );
      }

      const rawAddress =
        typeof body.address === "string" ? body.address.trim() : undefined;
      const rawMapQuery =
        typeof body.mapQuery === "string" ? body.mapQuery.trim() : undefined;

      if (rawAddress && rawAddress.length > 400) {
        return errorResponse("Campus address exceeds maximum length.");
      }

      for (const [f, v] of [
        ["address", rawAddress ?? ""],
        ["mapQuery", rawMapQuery ?? ""],
      ]) {
        if (!v) continue;
        const issue = detectMaliciousPayload(v, { checkSql: false });
        if (issue) {
          await logSecurityEvent({
            eventType: "XSS_INJECTION_ATTEMPT",
            severity: "high",
            actor: auth.admin.loginId || auth.admin.email,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            path: meta.path,
            summary: `Blocked disallowed payload in School Location (${f}): ${issue}`,
          });
          return errorResponse(`Invalid script or unsafe HTML in ${f}.`);
        }
      }

      const merged = normalizeWebsiteSettings({
        ...current.settings,
        schoolLat: clearPin ? null : Number(lat!.toFixed(6)),
        schoolLng: clearPin ? null : Number(lng!.toFixed(6)),
        ...(rawAddress ? { address: rawAddress } : {}),
        ...(rawMapQuery ? { mapQuery: rawMapQuery } : {}),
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
        summary: clearPin
          ? `${auth.admin.name} cleared custom school GPS pin`
          : `${auth.admin.name} updated School Campus Location (${saved.settings.schoolLat}, ${saved.settings.schoolLng})`,
        resolved: true,
      });

      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/contact");
      revalidatePath("/admin/dashboard/settings");

      return NextResponse.json({
        success: true,
        ...saved,
        schoolLocation:
          saved.settings.schoolLat !== null && saved.settings.schoolLng !== null
            ? {
                name: saved.settings.schoolName,
                address: saved.settings.address,
                lat: saved.settings.schoolLat,
                lng: saved.settings.schoolLng,
              }
            : null,
        message: clearPin
          ? "School GPS pin cleared."
          : `School location saved (${saved.settings.schoolLat}, ${saved.settings.schoolLng}) across maps and Contact page.`,
      });
    }

    const merged = normalizeWebsiteSettings({
      ...current.settings,
      ...(typeof body.staffIdPrefix === "string"
        ? { staffIdPrefix: body.staffIdPrefix }
        : {}),
      ...(typeof body.staffEmailDomain === "string"
        ? { staffEmailDomain: body.staffEmailDomain }
        : {}),
    });

    if (
      merged.staffIdPrefix.length > 12 ||
      !/^[A-Z0-9._-]*$/.test(merged.staffIdPrefix)
    ) {
      return errorResponse(
        "Staff ID Prefix must be up to 12 characters using letters, numbers, dots, underscores, or hyphens.",
      );
    }

    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(merged.staffEmailDomain)) {
      return errorResponse(
        "Staff Email Domain must be a valid domain such as school.local or myinstitution.edu.in.",
      );
    }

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
      summary: `${auth.admin.name} updated staff credential defaults (Prefix: ${merged.staffIdPrefix || "none"}, Domain: @${merged.staffEmailDomain})`,
      resolved: true,
    });

    revalidatePath("/admin/dashboard/admins");
    revalidatePath("/admin/dashboard/settings");

    return NextResponse.json({
      success: true,
      ...saved,
      message: `Saved default format: ${merged.staffIdPrefix ? `${merged.staffIdPrefix}-` : ""}NAME-123 & @${merged.staffEmailDomain}`,
    });
  } catch (error) {
    console.error("PATCH /api/admin/settings failed:", error);
    return errorResponse("Unable to save settings.", 500);
  }
}
