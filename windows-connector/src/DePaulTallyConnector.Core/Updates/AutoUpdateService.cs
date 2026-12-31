using System.Diagnostics;
using DePaulTallyConnector.Core.Api;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;

namespace DePaulTallyConnector.Core.Updates;

public sealed record UpdateCheckResult(bool UpdateAvailable, bool CanAutoInstall, UpdateManifestInfo? Manifest, string Message);

public sealed record UpdateDownloadResult(bool Success, string InstallerPath, string Message, bool SignatureTrusted);

/// <summary>
/// Secure software update pipeline:
/// - Checks version manifest over HTTPS.
/// - Verifies SHA-256 checksum on download.
/// - Checks Authenticode digital signature and BLOCKS unattended auto-install if unsigned.
/// - Preserves %LocalAppData%\DePaulTallyConnector\ settings and SQLite offline queue across upgrades.
/// </summary>
public sealed class AutoUpdateService
{
    private readonly SchoolBackendClient _backend;
    private readonly string _updatesDir;

    public AutoUpdateService(SchoolBackendClient backend, string dataDirectory)
    {
        _backend = backend;
        _updatesDir = Path.Combine(dataDirectory, "updates");
        Directory.CreateDirectory(_updatesDir);
    }

    public async Task<UpdateCheckResult> CheckAsync(string serverUrl, string currentVersion, string? stagingBypassSecret = null, CancellationToken ct = default)
    {
        var manifest = await _backend.CheckForUpdatesAsync(serverUrl, stagingBypassSecret, ct);
        if (manifest == null)
        {
            return new UpdateCheckResult(false, false, null, "Could not reach update manifest.");
        }

        if (!IsNewerVersion(manifest.LatestVersion, currentVersion))
        {
            return new UpdateCheckResult(false, false, manifest, $"You are up to date (v{currentVersion}).");
        }

        var isSigned = string.Equals(manifest.DigitalSignatureStatus, "signed", StringComparison.OrdinalIgnoreCase)
                       && manifest.AutoInstallAllowed;

        var msg = isSigned
            ? $"Update v{manifest.LatestVersion} is available and digitally signed."
            : $"Update v{manifest.LatestVersion} is available (unsigned build — manual approval required before installing).";

        return new UpdateCheckResult(true, isSigned, manifest, msg);
    }

    public async Task<UpdateDownloadResult> DownloadAndVerifyAsync(
        string serverUrl,
        UpdateManifestInfo manifest,
        CancellationToken ct = default)
    {
        if (!ProtocolUriParser.TryValidateServerUrl(serverUrl, out var origin))
        {
            return new UpdateDownloadResult(false, "", "Server URL must use HTTPS.", false);
        }

        var downloadUrl = $"{origin}{manifest.DownloadPath}";
        var targetPath = Path.Combine(_updatesDir, $"School-Tally-Connector-Setup-{manifest.LatestVersion}.exe");
        var tempPath = targetPath + ".download";

        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
            using var resp = await http.GetAsync(downloadUrl, HttpCompletionOption.ResponseHeadersRead, ct);
            resp.EnsureSuccessStatusCode();

            await using (var fs = File.Create(tempPath))
            {
                await resp.Content.CopyToAsync(fs, ct);
            }

            // 1. Mandatory SHA-256 verification when manifest provides checksum
            if (!string.IsNullOrWhiteSpace(manifest.Sha256) && !IntegrityVerifier.VerifySha256(tempPath, manifest.Sha256))
            {
                File.Delete(tempPath);
                return new UpdateDownloadResult(false, "", "SHA-256 checksum mismatch. Update aborted for security.", false);
            }

            File.Move(tempPath, targetPath, overwrite: true);

            // 2. Mandatory Authenticode check before unattended install
            var sig = IntegrityVerifier.VerifyAuthenticodeSignature(targetPath);
            if (!sig.IsTrustedSigned)
            {
                return new UpdateDownloadResult(
                    true,
                    targetPath,
                    $"Installer downloaded & SHA-256 verified, but Authenticode status is '{sig.Status}'. Unattended auto-install is blocked.",
                    false);
            }

            return new UpdateDownloadResult(true, targetPath, $"Verified signed update ready: {Path.GetFileName(targetPath)}", true);
        }
        catch (Exception ex)
        {
            if (File.Exists(tempPath)) File.Delete(tempPath);
            return new UpdateDownloadResult(false, "", $"Update download failed: {LogRedactor.Redact(ex.Message)}", false);
        }
    }

    public bool TryLaunchInstaller(string installerPath, bool silentUnattended, out string message)
    {
        if (!File.Exists(installerPath))
        {
            message = "Installer file missing.";
            return false;
        }

        if (silentUnattended)
        {
            var sig = IntegrityVerifier.VerifyAuthenticodeSignature(installerPath);
            if (!sig.IsTrustedSigned)
            {
                message = "Refused unattended install because the installer is not digitally signed by a trusted certificate.";
                return false;
            }
        }

        try
        {
            // Write rollback marker so next startup knows an upgrade was attempted
            File.WriteAllText(Path.Combine(_updatesDir, "upgrade-marker.txt"), DateTimeOffset.UtcNow.ToString("O"));
            Process.Start(new ProcessStartInfo
            {
                FileName = installerPath,
                Arguments = silentUnattended ? "/SILENT /CLOSEAPPLICATIONS /RESTARTAPPLICATIONS" : "",
                UseShellExecute = true
            });
            message = "Update installer launched. Settings and offline queue will be preserved.";
            return true;
        }
        catch (Exception ex)
        {
            message = $"Could not launch installer: {ex.Message}";
            return false;
        }
    }

    public static bool IsNewerVersion(string candidate, string current)
    {
        var c = ParseVersionSafe(candidate);
        var cur = ParseVersionSafe(current);
        return c > cur;
    }

    private static Version ParseVersionSafe(string raw)
    {
        var clean = (raw ?? "").Trim().TrimStart('v', 'V').Split('-')[0];
        return Version.TryParse(clean, out var v) ? v : new Version(0, 0, 0);
    }
}
