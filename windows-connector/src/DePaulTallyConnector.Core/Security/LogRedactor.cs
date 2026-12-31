using System.Text.RegularExpressions;

namespace DePaulTallyConnector.Core.Security;

public static partial class LogRedactor
{
    public static string Redact(string input)
    {
        if (string.IsNullOrEmpty(input)) return "";
        var output = input;
        output = BearerRegex().Replace(output, "Bearer [REDACTED]");
        output = TokenJsonRegex().Replace(output, "\"$1\":\"[REDACTED]\"");
        output = ActivationCodeRegex().Replace(output, "[ACTIVATION_CODE_REDACTED]");
        output = PasswordRegex().Replace(output, "$1=[REDACTED]");
        return output;
    }

    [GeneratedRegex(@"Bearer\s+[A-Za-z0-9._\-]{12,}", RegexOptions.IgnoreCase)]
    private static partial Regex BearerRegex();

    [GeneratedRegex("\"(accessToken|password|activationCode|authorization|secret|token|serviceRoleKey)\"\\s*:\\s*\"[^\"]*\"", RegexOptions.IgnoreCase)]
    private static partial Regex TokenJsonRegex();

    [GeneratedRegex(@"\b[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\b", RegexOptions.IgnoreCase)]
    private static partial Regex ActivationCodeRegex();

    [GeneratedRegex(@"(password|pwd|pass|token|secret)\s*=\s*[^&\s;]+", RegexOptions.IgnoreCase)]
    private static partial Regex PasswordRegex();
}
