import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import { getAccountingSettings } from "@/lib/accounting/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getAccountingSettings();

  let manifest: Record<string, unknown> | null = null;
  const manifestPaths = [
    resolve(process.cwd(), "../connector/release-manifest.json"),
    resolve(process.cwd(), "connector/release-manifest.json"),
  ];
  const found = manifestPaths.find((p) => existsSync(p));
  if (found) {
    try {
      manifest = JSON.parse(readFileSync(found, "utf8")) as Record<string, unknown>;
    } catch {
      manifest = null;
    }
  }

  return NextResponse.json({
    success: true,
    latestVersion: manifest?.connectorVersion ?? settings.latest_connector_version,
    minRequiredVersion: settings.min_connector_version,
    releaseDate: manifest?.releaseDate ?? null,
    fileName: manifest?.fileName ?? "School-Tally-Connector-Setup.exe",
    fileSizeBytes: manifest?.fileSizeBytes ?? null,
    sha256: manifest?.sha256 ?? null,
    supportedWindowsVersions: manifest?.supportedWindowsVersions ?? [],
    supportedTallyVersions: manifest?.supportedTallyVersions ?? [],
    digitalSignatureStatus: manifest?.digitalSignatureStatus ?? "unsigned",
    autoInstallAllowed: false,
    releaseNotes: manifest?.releaseNotes ?? "",
    downloadPath: "/api/v1/accounting/connector/download",
    githubReleaseUrl: manifest?.githubReleaseUrl ?? null,
    checkedAt: new Date().toISOString(),
  });
}
