using System.Diagnostics;
using System.Runtime.Versioning;
using DePaulTallyConnector.Core.Models;
using Microsoft.Win32;

namespace DePaulTallyConnector.Core.Tally;

/// <summary>
/// Dynamically discovers installed Tally ERP 9, TallyPrime, and TallyPrime Edit Log binaries
/// without hardcoding a single school path, company name, or version.
/// </summary>
public static class TallyDiscoveryService
{
    private static readonly string[] KnownProcessNames =
    [
        "tally",
        "TallyPrime",
        "tallyprime",
        "TallyPrimeEditLog",
        "tallywin"
    ];

    public static List<DiscoveredTallyInstallation> DiscoverInstallations()
    {
        var results = new List<DiscoveredTallyInstallation>();
        var seenPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        void TryAdd(string? path, bool running = false)
        {
            if (string.IsNullOrWhiteSpace(path)) return;
            var cleaned = path.Trim().Trim('"');
            if (!File.Exists(cleaned)) return;
            // Never list our own connector executable as a Tally installation
            var fileName = Path.GetFileName(cleaned);
            if (fileName.Contains("Connector", StringComparison.OrdinalIgnoreCase) ||
                fileName.Contains("DePaul", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(cleaned, Environment.ProcessPath, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            if (!seenPaths.Add(cleaned))
            {
                if (running)
                {
                    var existing = results.FirstOrDefault(r => string.Equals(r.ExecutablePath, cleaned, StringComparison.OrdinalIgnoreCase));
                    if (existing != null) existing.IsRunning = true;
                }
                return;
            }

            var versionInfo = FileVersionInfo.GetVersionInfo(cleaned);
            var label = string.Join(" ", new[] { versionInfo.ProductName, versionInfo.FileDescription, cleaned }
                .Where(s => !string.IsNullOrWhiteSpace(s)));
            var edition = DetectEdition(label);
            var displayName = edition switch
            {
                "tally_prime_edit_log" => "TallyPrime Edit Log",
                "tally_erp9" => "Tally.ERP 9",
                _ => "TallyPrime"
            };
            var version = !string.IsNullOrWhiteSpace(versionInfo.ProductVersion)
                ? versionInfo.ProductVersion
                : versionInfo.FileVersion ?? "";

            results.Add(new DiscoveredTallyInstallation
            {
                DisplayName = string.IsNullOrWhiteSpace(version) ? displayName : $"{displayName} ({version})",
                ExecutablePath = cleaned,
                Version = version,
                Edition = edition,
                IsRunning = running
            });
        }

        // 1. Running Tally processes first
        foreach (var procName in KnownProcessNames)
        {
            try
            {
                foreach (var proc in Process.GetProcessesByName(procName))
                {
                    try
                    {
                        TryAdd(proc.MainModule?.FileName, running: true);
                    }
                    catch { /* Access denied for elevated process */ }
                    finally { proc.Dispose(); }
                }
            }
            catch { }
        }

        // 2. Windows Uninstall Registry (dynamic discovery across drives)
        if (OperatingSystem.IsWindows())
        {
            DiscoverFromRegistry(TryAdd);
        }

        // 3. Common installation parent folders across ready fixed drives (dynamic scan)
        foreach (var drive in DriveInfo.GetDrives().Where(d => d.DriveType == DriveType.Fixed && d.IsReady))
        {
            var roots = new[]
            {
                Path.Combine(drive.RootDirectory.FullName, "Program Files"),
                Path.Combine(drive.RootDirectory.FullName, "Program Files (x86)"),
                drive.RootDirectory.FullName
            };
            foreach (var root in roots)
            {
                if (!Directory.Exists(root)) continue;
                try
                {
                    foreach (var dir in Directory.EnumerateDirectories(root, "*Tally*"))
                    {
                        TryAdd(Path.Combine(dir, "tally.exe"));
                        TryAdd(Path.Combine(dir, "TallyPrime.exe"));
                    }
                }
                catch { }
            }
        }

        return results.OrderByDescending(r => r.IsRunning).ThenBy(r => r.DisplayName).ToList();
    }

    public static bool IsAnyTallyProcessRunning()
    {
        foreach (var name in KnownProcessNames)
        {
            try
            {
                var procs = Process.GetProcessesByName(name);
                var any = procs.Length > 0;
                foreach (var p in procs) p.Dispose();
                if (any) return true;
            }
            catch { }
        }
        return false;
    }

    public static string DetectEdition(string text)
    {
        var s = (text ?? "").ToLowerInvariant();
        if (s.Contains("edit log") || s.Contains("editlog")) return "tally_prime_edit_log";
        if (s.Contains("erp 9") || s.Contains("erp9") || s.Contains("9.")) return "tally_erp9";
        return "tally_prime";
    }

    [SupportedOSPlatform("windows")]
    private static void DiscoverFromRegistry(Action<string?, bool> tryAdd)
    {
        var keyPaths = new[]
        {
            @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
        };

        foreach (var root in new[] { Registry.LocalMachine, Registry.CurrentUser })
        {
            foreach (var kp in keyPaths)
            {
                try
                {
                    using var baseKey = root.OpenSubKey(kp);
                    if (baseKey == null) continue;
                    foreach (var subName in baseKey.GetSubKeyNames())
                    {
                        using var sub = baseKey.OpenSubKey(subName);
                        var displayName = sub?.GetValue("DisplayName")?.ToString() ?? "";
                        if (!displayName.Contains("Tally", StringComparison.OrdinalIgnoreCase)) continue;
                        var installLoc = sub?.GetValue("InstallLocation")?.ToString();
                        if (!string.IsNullOrWhiteSpace(installLoc))
                        {
                            tryAdd(Path.Combine(installLoc, "tally.exe"), false);
                            tryAdd(Path.Combine(installLoc, "TallyPrime.exe"), false);
                        }
                        var icon = sub?.GetValue("DisplayIcon")?.ToString();
                        if (!string.IsNullOrWhiteSpace(icon))
                        {
                            var exe = icon.Split(',')[0].Trim().Trim('"');
                            if (exe.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                            {
                                tryAdd(exe, false);
                            }
                        }
                    }
                }
                catch { }
            }
        }
    }
}
