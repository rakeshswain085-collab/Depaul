import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import {
  getClientIp,
  logAccountingAudit,
  requireAccountingAuth,
} from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAccountingAuth("finance.connector.download", req);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(req);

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
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "connector.installer_downloaded",
      entityType: "accounting_connector_installer",
      correlationId: auth.correlationId,
      ipAddress: ip,
      metadata: { source: "local_file", sizeBytes: stat.size },
    });
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.microsoft.portable-executable",
        "Content-Disposition": 'attachment; filename="School-Tally-Connector-Setup.exe"',
        "Content-Length": String(stat.size),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "x-correlation-id": auth.correlationId,
      },
    });
  }

  // 2. Otherwise stream from GitHub Release asset server-side (never exposing GITHUB_TOKEN to frontend!)
  const ghToken = process.env.GITHUB_RELEASE_TOKEN || process.env.GITHUB_TOKEN || "";
  const releaseRepo = process.env.CONNECTOR_RELEASE_REPO || "rakeshswain085-collab/Depaul";
  const releaseTag = process.env.CONNECTOR_RELEASE_TAG || "v1.0.0-beta.1";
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
          error: `Release asset ${releaseTag} is not accessible (${metaRes.status}). Configure GITHUB_RELEASE_TOKEN if the repository is private.`,
          correlationId: auth.correlationId,
        },
        { status: 502 },
      );
    }
    const release = (await metaRes.json()) as {
      assets?: { name: string; url: string; size: number }[];
    };
    const asset = release.assets?.find((a) => a.name === assetName);
    if (!asset) {
      return NextResponse.json(
        { success: false, error: `Asset ${assetName} not found in release ${releaseTag}.` },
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
        { success: false, error: `Failed to fetch installer binary (${binRes.status}).` },
        { status: 502 },
      );
    }

    await logAccountingAudit({
      actorId: auth.actor.id,
      actorName: auth.actor.name,
      actorRole: auth.actor.accountingRole,
      action: "connector.installer_downloaded",
      entityType: "accounting_connector_installer",
      correlationId: auth.correlationId,
      ipAddress: ip,
      metadata: { source: "github_release", releaseTag, sizeBytes: asset.size },
    });

    return new NextResponse(binRes.body, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.microsoft.portable-executable",
        "Content-Disposition": `attachment; filename="${assetName}"`,
        "Content-Length": String(asset.size),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "x-correlation-id": auth.correlationId,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to download release asset",
        correlationId: auth.correlationId,
      },
      { status: 502 },
    );
  }
}
