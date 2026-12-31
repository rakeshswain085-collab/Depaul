import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import {
  createCorrelationId,
  getClientIp,
  logAccountingAudit,
  resolveAccountingActor,
} from "@/lib/accounting/auth";
import { enforceRateLimit } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "connector_download", 10, 600);
  if (limited) return limited;

  const correlationId = createCorrelationId(req);
  const ip = getClientIp(req);
  const actor = await resolveAccountingActor(true).catch(() => null);

  // 1. Prefer locally staged binary if available
  const candidatePaths = [
    resolve(process.cwd(), "public/downloads/School-Tally-Connector-Setup.exe"),
    resolve(process.cwd(), "../windows-connector/installer/Output/School-Tally-Connector-Setup.exe"),
    resolve(process.cwd(), "../connector/installer/Output/School-Tally-Connector-Setup.exe"),
  ];
  const filePath = candidatePaths.find((p) => existsSync(p));
  if (filePath) {
    const stat = statSync(filePath);
    const bytes = readFileSync(filePath);
    await logAccountingAudit({
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? "Unauthenticated Installer Download",
      actorRole: actor?.accountingRole ?? "public",
      action: "connector.installer_downloaded",
      entityType: "accounting_connector_installer",
      correlationId,
      ipAddress: ip,
      metadata: { source: "local_file", sizeBytes: stat.size },
    }).catch(() => {});
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.microsoft.portable-executable",
        "Content-Disposition": 'attachment; filename="School-Tally-Connector-Setup.exe"',
        "Content-Length": String(stat.size),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "x-correlation-id": correlationId,
      },
    });
  }

  // 2. Otherwise stream from GitHub Release asset server-side (never exposing GITHUB_TOKEN to frontend!)
  const ghToken = process.env.GITHUB_RELEASE_TOKEN || process.env.GITHUB_TOKEN || "";
  const releaseRepo = process.env.CONNECTOR_RELEASE_REPO || "rakeshswain085-collab/Depaul";
  const releaseTag = process.env.CONNECTOR_RELEASE_TAG || "v2.0.0";
  const assetName = "School-Tally-Connector-Setup.exe";

  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "DePaul-School-Accounting",
    };
    if (ghToken) headers.Authorization = `Bearer ${ghToken}`;

    const metaRes = await fetch(
      `https://api.github.com/repos/${releaseRepo}/releases/tags/${releaseTag}`,
      { headers, cache: "no-store" },
    );
    if (!metaRes.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Release asset ${releaseTag} is not yet published on GitHub (${metaRes.status}). Upload School-Tally-Connector-Setup.exe to https://github.com/${releaseRepo}/releases/new with tag ${releaseTag}.`,
          correlationId,
        },
        { status: 404 },
      );
    }
    const release = (await metaRes.json()) as {
      assets?: { name: string; url: string; size: number }[];
    };
    const asset = release.assets?.find((a) => a.name === assetName);
    if (!asset) {
      return NextResponse.json(
        { success: false, error: `Asset ${assetName} not found in release ${releaseTag}.`, correlationId },
        { status: 404 },
      );
    }

    const binHeaders: Record<string, string> = {
      Accept: "application/octet-stream",
      "User-Agent": "DePaul-School-Accounting",
    };
    if (ghToken) binHeaders.Authorization = `Bearer ${ghToken}`;

    const binRes = await fetch(asset.url, { headers: binHeaders, cache: "no-store" });
    if (!binRes.ok || !binRes.body) {
      return NextResponse.json(
        { success: false, error: `Failed to fetch installer binary (${binRes.status}).`, correlationId },
        { status: 502 },
      );
    }

    await logAccountingAudit({
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? "Unauthenticated Installer Download",
      actorRole: actor?.accountingRole ?? "public",
      action: "connector.installer_downloaded",
      entityType: "accounting_connector_installer",
      correlationId,
      ipAddress: ip,
      metadata: { source: "github_release", releaseTag, sizeBytes: asset.size },
    }).catch(() => {});

    return new NextResponse(binRes.body, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.microsoft.portable-executable",
        "Content-Disposition": `attachment; filename="${assetName}"`,
        "Content-Length": String(asset.size),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "x-correlation-id": correlationId,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to download release asset",
        correlationId,
      },
      { status: 502 },
    );
  }
}
