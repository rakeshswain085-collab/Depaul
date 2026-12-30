using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using SchoolTallyConnector.Core.Models;

namespace SchoolTallyConnector.Core.Security;

public static partial class SecretStore
{
    private static readonly string DataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
        "DePaulSchool",
        "TallyConnector");

    public static string ConfigPath => Path.Combine(DataDir, "config.json");
    public static string QueueDbPath => Path.Combine(DataDir, "offline-queue.db");
    public static string LogDir => Path.Combine(DataDir, "logs");

    public static void EnsureDirectories()
    {
        Directory.CreateDirectory(DataDir);
        Directory.CreateDirectory(LogDir);
    }

    public static string ProtectString(string plainText)
    {
        if (string.IsNullOrEmpty(plainText)) return "";
        var bytes = Encoding.UTF8.GetBytes(plainText);
        if (OperatingSystem.IsWindows())
        {
            var protectedBytes = ProtectedData.Protect(bytes, null, DataProtectionScope.LocalMachine);
            return Convert.ToBase64String(protectedBytes);
        }
        return Convert.ToBase64String(bytes);
    }

    public static string UnprotectString(string protectedBase64)
    {
        if (string.IsNullOrEmpty(protectedBase64)) return "";
        var bytes = Convert.FromBase64String(protectedBase64);
        if (OperatingSystem.IsWindows())
        {
            var plainBytes = ProtectedData.Unprotect(bytes, null, DataProtectionScope.LocalMachine);
            return Encoding.UTF8.GetString(plainBytes);
        }
        return Encoding.UTF8.GetString(bytes);
    }

    public static ConnectorConfig LoadConfig()
    {
        EnsureDirectories();
        if (!File.Exists(ConfigPath)) return new ConnectorConfig();
        try
        {
            var json = File.ReadAllText(ConfigPath);
            return JsonSerializer.Deserialize<ConnectorConfig>(json) ?? new ConnectorConfig();
        }
        catch
        {
            return new ConnectorConfig();
        }
    }

    public static void SaveConfig(ConnectorConfig config)
    {
        EnsureDirectories();
        var json = JsonSerializer.Serialize(config, new JsonSerializerOptions { WriteIndented = true });
        File.WriteAllText(ConfigPath, json);
    }

    public static string Redact(string input)
    {
        if (string.IsNullOrEmpty(input)) return "";
        var s = BearerRegex().Replace(input, "Bearer [REDACTED]");
        s = TokenRegex().Replace(s, "stc_[REDACTED]");
        s = SecretKeyRegex().Replace(s, "$1=[REDACTED]");
        return s;
    }

    public static void WriteLog(string level, string message)
    {
        try
        {
            EnsureDirectories();
            var path = Path.Combine(LogDir, $"connector-{DateTime.UtcNow:yyyy-MM-dd}.log");
            var line = $"{DateTimeOffset.UtcNow:O} [{level.ToUpperInvariant()}] {Redact(message)}{Environment.NewLine}";
            File.AppendAllText(path, line);
        }
        catch
        {
            // Never crash service due to log write error
        }
    }

    [GeneratedRegex(@"Bearer\s+[A-Za-z0-9._-]+", RegexOptions.IgnoreCase)]
    private static partial Regex BearerRegex();

    [GeneratedRegex(@"stc_[A-Za-z0-9_-]+")]
    private static partial Regex TokenRegex();

    [GeneratedRegex(@"(password|token|secret|activationCode|x-vercel-protection-bypass)\s*[:=]\s*""?[^\s,""}]+", RegexOptions.IgnoreCase)]
    private static partial Regex SecretKeyRegex();
}
