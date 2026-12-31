using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;

namespace DePaulTallyConnector.Core.Api;

public sealed record ApiCallResult(bool Success, HttpStatusCode StatusCode, bool IsUnauthorizedOrRevoked, string ResponseBody, string Error);

public sealed class SchoolBackendClient : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly HttpClient _http;
    private readonly bool _ownsHttp;

    public SchoolBackendClient(HttpClient? httpClient = null)
    {
        _ownsHttp = httpClient == null;
        if (httpClient != null)
        {
            _http = httpClient;
        }
        else
        {
            var handler = new HttpClientHandler
            {
                SslProtocols = System.Security.Authentication.SslProtocols.Tls12 | System.Security.Authentication.SslProtocols.Tls13
            };
            _http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(45) };
        }
    }

    public async Task<ActivationResponse> ActivateDeviceAsync(
        string serverUrl,
        string activationCode,
        string deviceName,
        string connectorVersion,
        int tallyPort,
        string tallyAppName,
        string tallyVersion,
        string tallyCompanyName,
        string tallyCompanyGuid,
        string? stagingBypassSecret = null,
        CancellationToken ct = default)
    {
        if (!ProtocolUriParser.TryValidateServerUrl(serverUrl, out var origin))
        {
            return new ActivationResponse { Success = false, Error = "Server URL must use HTTPS (or localhost for local testing)." };
        }

        var payload = new
        {
            activationCode = activationCode.Trim().ToUpperInvariant(),
            deviceName,
            computerName = Environment.MachineName,
            osVersion = Environment.OSVersion.VersionString,
            connectorVersion,
            machineFingerprint = SettingsRepository.GetMachineFingerprint(),
            tallyPort,
            tallyAppName,
            tallyVersion,
            tallyCompanyName,
            tallyCompanyGuid
        };

        using var req = CreateRequest(HttpMethod.Post, $"{origin}/api/v1/accounting/connector/activate", null, stagingBypassSecret);
        req.Content = new StringContent(JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, "application/json");

        try
        {
            using var resp = await _http.SendAsync(req, ct);
            var body = await resp.Content.ReadAsStringAsync(ct);
            var parsed = JsonSerializer.Deserialize<ActivationResponse>(body, JsonOptions);
            if (!resp.IsSuccessStatusCode)
            {
                return new ActivationResponse
                {
                    Success = false,
                    Error = parsed?.Error ?? $"Activation failed ({(int)resp.StatusCode})."
                };
            }
            return parsed ?? new ActivationResponse { Success = false, Error = "Invalid server response." };
        }
        catch (Exception ex)
        {
            return new ActivationResponse { Success = false, Error = LogRedactor.Redact(ex.Message) };
        }
    }

    public async Task<ApiCallResult> SendHeartbeatAsync(
        string serverUrl,
        string accessToken,
        ConnectorConnectionStatus status,
        bool tallyRunning,
        int tallyPort,
        string tallyVersion,
        string connectorVersion,
        string companyName,
        string companyGuid,
        int pendingQueueCount,
        int failedQueueCount,
        string lastError,
        string? stagingBypassSecret = null,
        CancellationToken ct = default)
    {
        if (!ProtocolUriParser.TryValidateServerUrl(serverUrl, out var origin))
        {
            return new ApiCallResult(false, 0, false, "", "Invalid HTTPS server URL.");
        }

        var body = JsonSerializer.Serialize(new
        {
            status = ConnectorStatusMapper.ToApiStatus(status),
            tallyRunning,
            tallyPort,
            tallyVersion,
            connectorVersion,
            companyName,
            companyGuid,
            pendingQueueCount,
            failedQueueCount,
            memoryMb = Math.Round(Environment.WorkingSet / (1024.0 * 1024.0), 1),
            lastError = LogRedactor.Redact(lastError)
        }, JsonOptions);

        return await SendAuthenticatedJsonAsync($"{origin}/api/v1/accounting/connector/heartbeat", accessToken, body, null, stagingBypassSecret, ct);
    }

    public async Task<ApiCallResult> UploadSyncBatchAsync(
        string serverUrl,
        string accessToken,
        string payloadJson,
        string idempotencyKey,
        string? stagingBypassSecret = null,
        CancellationToken ct = default)
    {
        if (!ProtocolUriParser.TryValidateServerUrl(serverUrl, out var origin))
        {
            return new ApiCallResult(false, 0, false, "", "Invalid HTTPS server URL.");
        }

        return await SendAuthenticatedJsonAsync(
            $"{origin}/api/v1/accounting/connector/sync",
            accessToken,
            payloadJson,
            idempotencyKey,
            stagingBypassSecret,
            ct);
    }

    public async Task<ApiCallResult> UploadDiagnosticsAsync(
        string serverUrl,
        string accessToken,
        string reportJson,
        string? stagingBypassSecret = null,
        CancellationToken ct = default)
    {
        if (!ProtocolUriParser.TryValidateServerUrl(serverUrl, out var origin))
        {
            return new ApiCallResult(false, 0, false, "", "Invalid HTTPS server URL.");
        }

        return await SendAuthenticatedJsonAsync(
            $"{origin}/api/v1/accounting/connector/diagnostics",
            accessToken,
            reportJson,
            null,
            stagingBypassSecret,
            ct);
    }

    public async Task<UpdateManifestInfo?> CheckForUpdatesAsync(
        string serverUrl,
        string? stagingBypassSecret = null,
        CancellationToken ct = default)
    {
        if (!ProtocolUriParser.TryValidateServerUrl(serverUrl, out var origin)) return null;
        try
        {
            using var req = CreateRequest(HttpMethod.Get, $"{origin}/api/v1/accounting/connector/updates", null, stagingBypassSecret);
            using var resp = await _http.SendAsync(req, ct);
            if (!resp.IsSuccessStatusCode) return null;
            var json = await resp.Content.ReadAsStringAsync(ct);
            return JsonSerializer.Deserialize<UpdateManifestInfo>(json, JsonOptions);
        }
        catch
        {
            return null;
        }
    }

    private async Task<ApiCallResult> SendAuthenticatedJsonAsync(
        string url,
        string accessToken,
        string jsonBody,
        string? idempotencyKey,
        string? stagingBypassSecret,
        CancellationToken ct)
    {
        using var req = CreateRequest(HttpMethod.Post, url, accessToken, stagingBypassSecret);
        if (!string.IsNullOrWhiteSpace(idempotencyKey))
        {
            req.Headers.Add("idempotency-key", idempotencyKey);
        }
        req.Content = new StringContent(jsonBody, Encoding.UTF8, "application/json");

        try
        {
            using var resp = await _http.SendAsync(req, ct);
            var body = await resp.Content.ReadAsStringAsync(ct);
            var isUnauth = resp.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden;
            return new ApiCallResult(
                resp.IsSuccessStatusCode,
                resp.StatusCode,
                isUnauth,
                body,
                resp.IsSuccessStatusCode ? "" : $"HTTP {(int)resp.StatusCode}: {LogRedactor.Redact(body.Length > 300 ? body[..300] : body)}");
        }
        catch (Exception ex)
        {
            return new ApiCallResult(false, 0, false, "", LogRedactor.Redact(ex.Message));
        }
    }

    private static HttpRequestMessage CreateRequest(HttpMethod method, string url, string? bearerToken, string? stagingBypassSecret)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        req.Headers.Add("x-correlation-id", $"win_{Guid.NewGuid():N}");
        if (!string.IsNullOrWhiteSpace(bearerToken))
        {
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearerToken);
        }
        if (!string.IsNullOrWhiteSpace(stagingBypassSecret))
        {
            req.Headers.Add("x-vercel-protection-bypass", stagingBypassSecret);
        }
        return req;
    }

    public void Dispose()
    {
        if (_ownsHttp) _http.Dispose();
    }
}
