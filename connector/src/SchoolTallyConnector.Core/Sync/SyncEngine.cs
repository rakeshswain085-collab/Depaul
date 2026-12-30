using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using SchoolTallyConnector.Core.Models;
using SchoolTallyConnector.Core.Security;
using SchoolTallyConnector.Core.Storage;
using SchoolTallyConnector.Core.Tally;

namespace SchoolTallyConnector.Core.Sync;

public sealed class SyncEngine
{
    private readonly HttpClient _http;
    private readonly OfflineQueueStore _queue;

    public SyncEngine(OfflineQueueStore? queue = null, HttpClient? httpClient = null)
    {
        _queue = queue ?? new OfflineQueueStore();
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(30) };
    }

    public async Task<ActivationResult> ActivateAsync(
        ConnectorConfig config,
        string activationCode,
        CancellationToken ct = default)
    {
        var req = new ActivationRequest(
            ActivationCode: activationCode.Trim(),
            DeviceName: config.DeviceName,
            ComputerName: Environment.MachineName,
            OsVersion: Environment.OSVersion.ToString(),
            ConnectorVersion: ConnectorVersionInfo.CurrentVersion,
            MachineFingerprint: $"{Environment.MachineName}:{Environment.UserDomainName}:{Environment.ProcessorCount}",
            TallyPort: config.TallyPort,
            TallyVersion: config.LastTallyVersion,
            TallyAppName: "Tally",
            TallyCompanyName: config.SelectedCompanyName,
            TallyCompanyGuid: config.SelectedCompanyGuid
        );

        var url = $"{config.ServerBaseUrl.TrimEnd('/')}/api/v1/accounting/connector/activate";
        var resp = await _http.PostAsJsonAsync(url, req, ct);
        var json = await resp.Content.ReadAsStringAsync(ct);

        if (!resp.IsSuccessStatusCode)
        {
            return new ActivationResult(false, "", "", 30, $"Activation failed ({(int)resp.StatusCode}): {SecretStore.Redact(json)}");
        }

        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        var deviceId = root.GetProperty("deviceId").GetString() ?? "";
        var token = root.GetProperty("accessToken").GetString() ?? "";
        var interval = root.TryGetProperty("syncIntervalSeconds", out var si) ? si.GetInt32() : 30;

        config.DeviceId = deviceId;
        config.ProtectedAccessToken = SecretStore.ProtectString(token);
        config.SyncIntervalSeconds = Math.Clamp(interval, 10, 3600);
        SecretStore.SaveConfig(config);

        SecretStore.WriteLog("info", $"Connector activated successfully as device {deviceId}");
        return new ActivationResult(true, deviceId, token, interval, null);
    }

    public async Task SendHeartbeatAsync(ConnectorConfig config, ConnectorStatus status, bool tallyRunning, string lastError = "", CancellationToken ct = default)
    {
        var token = SecretStore.UnprotectString(config.ProtectedAccessToken);
        if (string.IsNullOrEmpty(token)) return;

        var statusCode = status switch
        {
            ConnectorStatus.Connected => "connected",
            ConnectorStatus.Synchronizing => "synchronizing",
            ConnectorStatus.TallyNotRunning => "tally_not_running",
            ConnectorStatus.InternetUnavailable => "internet_unavailable",
            ConnectorStatus.AuthenticationFailed => "authentication_failed",
            ConnectorStatus.UpdateRequired => "update_required",
            ConnectorStatus.SynchronizationFailed => "synchronization_failed",
            ConnectorStatus.Paused => "paused",
            _ => "disconnected"
        };

        using var msg = new HttpRequestMessage(HttpMethod.Post, $"{config.ServerBaseUrl.TrimEnd('/')}/api/v1/accounting/connector/heartbeat");
        msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        ApplyStagingBypassHeader(msg, config);
        msg.Content = JsonContent.Create(new
        {
            status = statusCode,
            tallyRunning,
            tallyPort = config.TallyPort,
            tallyVersion = config.LastTallyVersion,
            connectorVersion = ConnectorVersionInfo.CurrentVersion,
            companyName = config.SelectedCompanyName,
            companyGuid = config.SelectedCompanyGuid,
            pendingQueueCount = _queue.GetPendingCount(),
            failedQueueCount = 0,
            lastError = SecretStore.Redact(lastError)
        });

        try
        {
            using var resp = await _http.SendAsync(msg, ct);
            if (resp.IsSuccessStatusCode)
            {
                var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
                if (doc.RootElement.TryGetProperty("paused", out var p))
                    config.IsPaused = p.GetBoolean();
            }
        }
        catch (Exception ex)
        {
            SecretStore.WriteLog("warning", $"Heartbeat failed: {ex.Message}");
        }
    }

    public async Task RunSyncCycleAsync(ConnectorConfig config, CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(config.ProtectedAccessToken)) return;
        if (config.IsPaused)
        {
            await SendHeartbeatAsync(config, ConnectorStatus.Paused, true, "", ct);
            return;
        }

        // First flush any durable offline queue items
        await FlushOfflineQueueAsync(config, ct);

        var tally = new TallyXmlClient(config.TallyPort);
        var running = await tally.IsRunningAsync(ct);
        if (!running)
        {
            await SendHeartbeatAsync(config, ConnectorStatus.TallyNotRunning, false, "Local Tally port is unreachable", ct);
            return;
        }

        try
        {
            await SendHeartbeatAsync(config, ConnectorStatus.Synchronizing, true, "", ct);
            var companies = await tally.GetCompaniesAsync(ct);
            var company = companies.FirstOrDefault(c =>
                string.IsNullOrEmpty(config.SelectedCompanyGuid) ||
                string.Equals(c.TallyCompanyGuid, config.SelectedCompanyGuid, StringComparison.OrdinalIgnoreCase))
                ?? companies.FirstOrDefault();

            if (company is null)
            {
                await SendHeartbeatAsync(config, ConnectorStatus.TallyNotRunning, true, "No company open in Tally", ct);
                return;
            }

            var adapter = TallyAdapterSelector.Select(config.LastTallyVersion);
            var lastAlterId = _queue.GetCheckpoint($"vouchers:{company.TallyCompanyGuid}");
            var ledgers = await tally.GetLedgersAsync(company.TallyCompanyName, ct);
            var vouchers = await tally.GetVouchersAsync(
                company.TallyCompanyName,
                lastAlterId,
                adapter.SourceSystemCode,
                config.LastTallyVersion,
                ct);

            var payload = new SyncPayload("incremental_sync", company, [], ledgers, vouchers);
            var payloadJson = JsonSerializer.Serialize(payload);
            var idempotencyKey = $"{company.TallyCompanyGuid}:{lastAlterId}:{vouchers.Count}:{ledgers.Count}:{DateTimeOffset.UtcNow:yyyyMMddHHmm}";

            var sent = await PostSyncPayloadAsync(config, idempotencyKey, payloadJson, ct);
            if (sent)
            {
                var maxAlter = vouchers.Count > 0 ? vouchers.Max(v => v.TallyAlterId) : lastAlterId;
                if (maxAlter > lastAlterId) _queue.SetCheckpoint($"vouchers:{company.TallyCompanyGuid}", maxAlter);
                config.LastSuccessfulSyncAt = DateTimeOffset.UtcNow;
                config.SelectedCompanyName = company.TallyCompanyName;
                config.SelectedCompanyGuid = company.TallyCompanyGuid;
                SecretStore.SaveConfig(config);
                await SendHeartbeatAsync(config, ConnectorStatus.Connected, true, "", ct);
            }
            else
            {
                _queue.Enqueue(idempotencyKey, payloadJson);
                await SendHeartbeatAsync(config, ConnectorStatus.InternetUnavailable, true, "Payload queued in encrypted SQLite offline store", ct);
            }
        }
        catch (Exception ex)
        {
            SecretStore.WriteLog("error", $"Sync cycle error: {ex.Message}");
            await SendHeartbeatAsync(config, ConnectorStatus.SynchronizationFailed, true, ex.Message, ct);
        }
    }

    private async Task FlushOfflineQueueAsync(ConnectorConfig config, CancellationToken ct)
    {
        var batch = _queue.PeekBatch(10);
        foreach (var item in batch)
        {
            var ok = await PostSyncPayloadAsync(config, item.IdempotencyKey, item.PayloadJson, ct);
            if (ok) _queue.MarkCompleted(item.Id);
            else
            {
                _queue.IncrementRetry(item.Id);
                break; // Preserve FIFO ordering
            }
        }
    }

    private async Task<bool> PostSyncPayloadAsync(ConnectorConfig config, string idempotencyKey, string payloadJson, CancellationToken ct)
    {
        try
        {
            var token = SecretStore.UnprotectString(config.ProtectedAccessToken);
            using var msg = new HttpRequestMessage(HttpMethod.Post, $"{config.ServerBaseUrl.TrimEnd('/')}/api/v1/accounting/connector/sync");
            msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            msg.Headers.Add("Idempotency-Key", idempotencyKey);
            ApplyStagingBypassHeader(msg, config);
            msg.Content = new StringContent(payloadJson, Encoding.UTF8, "application/json");
            using var resp = await _http.SendAsync(msg, ct);
            return resp.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private static void ApplyStagingBypassHeader(HttpRequestMessage msg, ConnectorConfig config)
    {
        if (string.IsNullOrWhiteSpace(config.ProtectedStagingBypassSecret)) return;
        try
        {
            var bypass = SecretStore.UnprotectString(config.ProtectedStagingBypassSecret);
            if (!string.IsNullOrWhiteSpace(bypass))
            {
                msg.Headers.TryAddWithoutValidation("x-vercel-protection-bypass", bypass);
            }
        }
        catch
        {
            // Ignore unreadable bypass token without breaking normal requests
        }
    }
}
