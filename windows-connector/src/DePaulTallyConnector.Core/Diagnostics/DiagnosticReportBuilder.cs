using System.Text.Json;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;
using DePaulTallyConnector.Core.Sync;

namespace DePaulTallyConnector.Core.Diagnostics;

public static class DiagnosticReportBuilder
{
    public static string BuildRedactedJson(
        ConnectorSettings settings,
        SyncStatusSnapshot status,
        IEnumerable<ActivityLogEntry> recentLogs)
    {
        var payload = new
        {
            generatedAtUtc = DateTimeOffset.UtcNow,
            connectorVersion = SyncEngine.ConnectorVersion,
            machineName = Environment.MachineName,
            osVersion = Environment.OSVersion.VersionString,
            dotnetRuntime = Environment.Version.ToString(),
            serverUrl = settings.ServerUrl,
            deviceId = settings.DeviceId,
            hasStoredDeviceToken = !string.IsNullOrEmpty(settings.ProtectedAccessToken),
            tallyPort = settings.TallyPort,
            selectedCompanyName = settings.SelectedCompanyName,
            historicalFyRange = settings.HistoricalFyRange,
            completedHistoricalFyCount = settings.CompletedHistoricalFyLabels.Count,
            syncIntervalSeconds = settings.SyncIntervalSeconds,
            status = status.StatusLabel,
            authVerified = status.AuthVerified,
            pendingQueueCount = status.PendingQueueCount,
            failedQueueCount = status.FailedQueueCount,
            totalSyncedRecords = status.TotalSyncedRecords,
            lastSuccessfulSyncAt = status.LastSuccessfulSyncAt,
            recentLogs = recentLogs
                .TakeLast(50)
                .Select(l => new
                {
                    timestamp = l.Timestamp,
                    level = l.Level,
                    message = LogRedactor.Redact(l.Message)
                })
                .ToList()
        };

        var json = JsonSerializer.Serialize(payload, new JsonSerializerOptions { WriteIndented = true });
        return LogRedactor.Redact(json);
    }
}
