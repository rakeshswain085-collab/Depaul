using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DePaulTallyConnector.Core.Models;

namespace DePaulTallyConnector.Core.Security;

public interface ISecretProtector
{
    string Protect(string plaintext);
    string Unprotect(string protectedBase64);
}

public sealed class DpapiSecretProtector : ISecretProtector
{
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("DePaul.School.TallyConnector.v2");

    public string Protect(string plaintext)
    {
        if (string.IsNullOrEmpty(plaintext)) return "";
        if (!OperatingSystem.IsWindows())
        {
            throw new PlatformNotSupportedException("Windows DPAPI is required to protect connector secrets at rest.");
        }
        return ProtectWindows(plaintext);
    }

    public string Unprotect(string protectedBase64)
    {
        if (string.IsNullOrEmpty(protectedBase64)) return "";
        if (!OperatingSystem.IsWindows())
        {
            throw new PlatformNotSupportedException("Windows DPAPI is required to unprotect connector secrets.");
        }
        return UnprotectWindows(protectedBase64);
    }

    [SupportedOSPlatform("windows")]
    private static string ProtectWindows(string plaintext)
    {
        var bytes = Encoding.UTF8.GetBytes(plaintext);
        var encrypted = ProtectedData.Protect(bytes, Entropy, DataProtectionScope.CurrentUser);
        return Convert.ToBase64String(encrypted);
    }

    [SupportedOSPlatform("windows")]
    private static string UnprotectWindows(string protectedBase64)
    {
        var encrypted = Convert.FromBase64String(protectedBase64);
        var decrypted = ProtectedData.Unprotect(encrypted, Entropy, DataProtectionScope.CurrentUser);
        return Encoding.UTF8.GetString(decrypted);
    }
}

public sealed class SettingsRepository
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true
    };

    private readonly string _settingsPath;
    private readonly ISecretProtector _protector;
    private readonly object _lock = new();

    public SettingsRepository(string? dataDirectory = null, ISecretProtector? protector = null)
    {
        var dir = dataDirectory ?? GetDefaultDataDirectory();
        Directory.CreateDirectory(dir);
        _settingsPath = Path.Combine(dir, "settings.json");
        _protector = protector ?? new DpapiSecretProtector();
    }

    public static string GetDefaultDataDirectory() =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DePaulTallyConnector");

    public string DataDirectory => Path.GetDirectoryName(_settingsPath)!;

    public ConnectorSettings Load()
    {
        lock (_lock)
        {
            if (!File.Exists(_settingsPath)) return new ConnectorSettings();
            try
            {
                var json = File.ReadAllText(_settingsPath, Encoding.UTF8);
                return JsonSerializer.Deserialize<ConnectorSettings>(json, JsonOptions) ?? new ConnectorSettings();
            }
            catch
            {
                return new ConnectorSettings();
            }
        }
    }

    public void Save(ConnectorSettings settings)
    {
        lock (_lock)
        {
            var tempPath = _settingsPath + ".tmp";
            var json = JsonSerializer.Serialize(settings, JsonOptions);
            File.WriteAllText(tempPath, json, Encoding.UTF8);
            File.Move(tempPath, _settingsPath, overwrite: true);
        }
    }

    public void SetAccessToken(ConnectorSettings settings, string plainToken, DateTimeOffset? expiresAt)
    {
        settings.ProtectedAccessToken = string.IsNullOrEmpty(plainToken) ? "" : _protector.Protect(plainToken);
        settings.TokenExpiresAt = expiresAt;
        Save(settings);
    }

    public string GetAccessToken(ConnectorSettings settings)
    {
        if (string.IsNullOrEmpty(settings.ProtectedAccessToken)) return "";
        try
        {
            return _protector.Unprotect(settings.ProtectedAccessToken);
        }
        catch
        {
            return "";
        }
    }

    public string GetStagingBypassSecret(ConnectorSettings settings)
    {
        if (string.IsNullOrEmpty(settings.ProtectedStagingBypassSecret)) return "";
        try
        {
            return _protector.Unprotect(settings.ProtectedStagingBypassSecret);
        }
        catch
        {
            return "";
        }
    }

    public static string GetMachineFingerprint()
    {
        var raw = $"{Environment.MachineName}|{Environment.OSVersion.VersionString}|{Environment.ProcessorCount}";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }
}
