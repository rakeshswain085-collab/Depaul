import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getAccountingSettings } from "@/lib/accounting/queries";
import { enforceRateLimit } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "connector_updates", 30, 60);
  if (limited) return limited;

  const settings = await getAccountingSettings();

  let manifest: Record<string, unknown> | null = null;
  const manifestPaths = [
    resolve(process.cwd(), "../windows-connector/release-manifest.json"),
    resolve(process.cwd(), "windows-connector/release-manifest.json"),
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

  const signatureStatus = String(manifest?.digitalSignatureStatus ?? "unsigned");
  const isSigned = signatureStatus.toLowerCase() === "signed";

  return NextResponse.json({
    success: true,
    latestVersion: manifest?.connectorVersion ?? settings.latest_connector_version,
    minRequiredVersion: manifest?.minSupportedVersion ?? settings.min_connector_version,
    releaseDate: manifest?.releaseDate ?? null,
    fileName: manifest?.fileName ?? "School-Tally-Connector-Setup.exe",
    fileSizeBytes: manifest?.fileSizeBytes ?? null,
    sha256: manifest?.sha256 ?? null,
    supportedWindowsVersions: manifest?.supportedWindowsVersions ?? ["Windows 10 (64-bit)", "Windows 11 (64-bit)"],
    supportedTallyVersions: manifest?.supportedTallyVersions ?? ["Tally ERP 9", "TallyPrime", "TallyPrime Edit Log"],
    digitalSignatureStatus: signatureStatus,
    autoInstallAllowed: isSigned,
    releaseNotes: manifest?.releaseNotes ?? "",
    downloadPath: "/api/v1/accounting/connector/download",
    githubReleaseUrl: manifest?.githubReleaseUrl ?? null,
    checkedAt: new Date().toISOString(),
  });
}
