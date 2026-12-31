namespace DePaulTallyConnector.Core.Security;

public sealed record ParsedProtocolRequest(bool IsValid, string Action, string? ServerUrl, string Error);

/// <summary>
/// Strictly validates custom URI launches (depaul-tally://activate?server=https://...).
/// Never accepts activation codes, tokens, passwords, or arbitrary executable paths via URI.
/// </summary>
public static class ProtocolUriParser
{
    public const string Scheme = "depaul-tally";

    private static readonly HashSet<string> ForbiddenQueryKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "code", "activationcode", "token", "accesstoken", "password", "pwd", "secret", "key", "exe", "path", "cmd"
    };

    public static ParsedProtocolRequest Parse(string rawUri)
    {
        if (string.IsNullOrWhiteSpace(rawUri) || rawUri.Length > 512)
        {
            return new ParsedProtocolRequest(false, "", null, "URI is empty or exceeds maximum length.");
        }

        if (!Uri.TryCreate(rawUri.Trim(), UriKind.Absolute, out var uri))
        {
            return new ParsedProtocolRequest(false, "", null, "Malformed URI.");
        }

        if (!string.Equals(uri.Scheme, Scheme, StringComparison.OrdinalIgnoreCase))
        {
            return new ParsedProtocolRequest(false, "", null, $"Unsupported URI scheme '{uri.Scheme}'.");
        }

        var action = uri.Host.ToLowerInvariant();
        if (action is not ("activate" or "open" or "sync"))
        {
            return new ParsedProtocolRequest(false, "", null, $"Unsupported action '{action}'.");
        }

        string? validatedServer = null;
        if (!string.IsNullOrEmpty(uri.Query))
        {
            var query = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
            foreach (var pair in query)
            {
                var eq = pair.IndexOf('=');
                if (eq <= 0) continue;
                var key = Uri.UnescapeDataString(pair[..eq]).Trim();
                var value = Uri.UnescapeDataString(pair[(eq + 1)..]).Trim();

                if (ForbiddenQueryKeys.Contains(key))
                {
                    return new ParsedProtocolRequest(
                        false,
                        action,
                        null,
                        $"Security policy rejected forbidden parameter '{key}' in custom URI.");
                }

                if (string.Equals(key, "server", StringComparison.OrdinalIgnoreCase))
                {
                    if (!TryValidateServerUrl(value, out var cleanUrl))
                    {
                        return new ParsedProtocolRequest(
                            false,
                            action,
                            null,
                            "Server URL must be a valid HTTPS origin (or localhost for local development).");
                    }
                    validatedServer = cleanUrl;
                }
            }
        }

        return new ParsedProtocolRequest(true, action, validatedServer, "");
    }

    public static bool TryValidateServerUrl(string rawUrl, out string normalizedOrigin)
    {
        normalizedOrigin = "";
        if (string.IsNullOrWhiteSpace(rawUrl)) return false;
        if (!Uri.TryCreate(rawUrl.Trim(), UriKind.Absolute, out var uri)) return false;
        if (!string.IsNullOrEmpty(uri.UserInfo)) return false;

        var isHttps = string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase);
        var isLoopbackHttp = string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase)
                             && uri.IsLoopback;

        if (!isHttps && !isLoopbackHttp) return false;

        normalizedOrigin = uri.GetLeftPart(UriPartial.Authority).TrimEnd('/');
        return true;
    }
}
