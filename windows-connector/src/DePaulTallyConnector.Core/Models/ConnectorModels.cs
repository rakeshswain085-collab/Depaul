using System.Text.Json.Serialization;

namespace DePaulTallyConnector.Core.Models;

public enum ConnectorConnectionStatus
{
    Disconnected,
    ActivationRequired,
    ActivatedAwaitingTally,
    TallyNotRunning,
    AwaitingTallyAuthorization,
    Connected,
    Synchronizing,
    InternetUnavailable,
    AuthenticationFailed,
    UpdateRequired,
    SynchronizationFailed,
    Paused,
    Revoked
}

public static class ConnectorStatusMapper
{
    public static string ToApiStatus(ConnectorConnectionStatus status) => status switch
    {
        ConnectorConnectionStatus.Connected => "connected",
        ConnectorConnectionStatus.Synchronizing => "synchronizing",
        ConnectorConnectionStatus.TallyNotRunning => "tally_not_running",
        ConnectorConnectionStatus.AwaitingTallyAuthorization => "authentication_failed",
        ConnectorConnectionStatus.InternetUnavailable => "internet_unavailable",
        ConnectorConnectionStatus.AuthenticationFailed => "authentication_failed",
        ConnectorConnectionStatus.UpdateRequired => "update_required",
        ConnectorConnectionStatus.SynchronizationFailed => "synchronization_failed",
        ConnectorConnectionStatus.Paused => "paused",
        ConnectorConnectionStatus.Revoked => "revoked",
        _ => "disconnected"
    };

    public static string ToDisplayLabel(ConnectorConnectionStatus status) => status switch
    {
        ConnectorConnectionStatus.Disconnected => "Disconnected",
        ConnectorConnectionStatus.ActivationRequired => "Activation Required",
        ConnectorConnectionStatus.ActivatedAwaitingTally => "Activated — Open TallyPrime",
        ConnectorConnectionStatus.TallyNotRunning => "Tally Not Running",
        ConnectorConnectionStatus.AwaitingTallyAuthorization => "Waiting for Tally Authorization",
        ConnectorConnectionStatus.Connected => "Connected & Authorized",
        ConnectorConnectionStatus.Synchronizing => "Synchronizing...",
        ConnectorConnectionStatus.InternetUnavailable => "Offline (Queuing Locally)",
        ConnectorConnectionStatus.AuthenticationFailed => "Authentication Failed",
        ConnectorConnectionStatus.UpdateRequired => "Update Required",
        ConnectorConnectionStatus.SynchronizationFailed => "Sync Error",
        ConnectorConnectionStatus.Paused => "Paused",
        ConnectorConnectionStatus.Revoked => "Device Revoked",
        _ => "Disconnected"
    };
}

public sealed class ConnectorSettings
{
    public string ServerUrl { get; set; } = "https://depaul.school";
    public string DeviceId { get; set; } = "";
    public string DeviceName { get; set; } = Environment.MachineName;
    public int TallyPort { get; set; } = 9000;
    public string TallyExecutablePath { get; set; } = "";
    public string SelectedCompanyGuid { get; set; } = "";
    public string SelectedCompanyName { get; set; } = "";
    public string SelectedFinancialYearLabel { get; set; } = "";
    public bool SyncAllHistoricalFinancialYears { get; set; } = true;
    public int SyncIntervalSeconds { get; set; } = 30;
    public bool StartWithWindows { get; set; } = true;
    public bool AutoStartSync { get; set; } = true;
    public string ProtectedAccessToken { get; set; } = "";
    public DateTimeOffset? TokenExpiresAt { get; set; }
    public string ProtectedStagingBypassSecret { get; set; } = "";
    public DateTimeOffset? LastSuccessfulSyncAt { get; set; }
    public DateTimeOffset? LastHistoricalSyncAt { get; set; }
    public string HistoricalFyRange { get; set; } = "";
    public long TotalSyncedRecords { get; set; }
    public List<string> CompletedHistoricalFyLabels { get; set; } = new();
}

public sealed class DiscoveredTallyInstallation
{
    public string DisplayName { get; set; } = "";
    public string ExecutablePath { get; set; } = "";
    public string Version { get; set; } = "";
    public string Edition { get; set; } = "tally_prime"; // tally_erp9 | tally_prime | tally_prime_edit_log
    public bool IsRunning { get; set; }
}

public sealed class TallyCompanyInfo
{
    public string TallyCompanyGuid { get; set; } = "";
    public string TallyCompanyName { get; set; } = "";
    public string Address { get; set; } = "";
    public string State { get; set; } = "";
    public string Country { get; set; } = "India";
    public string CurrencyCode { get; set; } = "INR";
    public string TallyVersion { get; set; } = "";
    public string SourceSystem { get; set; } = "tally_prime";
    public string? BooksFrom { get; set; }           // YYYY-MM-DD
    public string? FinancialYearStart { get; set; }  // YYYY-MM-DD
    public string? FinancialYearEnd { get; set; }    // YYYY-MM-DD
    public string FinancialYearLabel { get; set; } = "";
}

public sealed class TallyFinancialYearInfo
{
    public string Label { get; set; } = "";
    public string StartDate { get; set; } = ""; // YYYY-MM-DD
    public string EndDate { get; set; } = "";   // YYYY-MM-DD
    public bool IsCurrent { get; set; }
    public bool IsHistorical { get; set; }
}

public sealed class TallyAccessCheckResult
{
    public bool PortReachable { get; set; }
    public bool TallyRunning { get; set; }
    public bool Authorized { get; set; }
    public string TallyAppName { get; set; } = "";
    public string TallyVersion { get; set; } = "";
    public string SourceSystem { get; set; } = "tally_prime";
    public string Message { get; set; } = "";
    public string LimitationNote { get; set; } = "";
    public List<TallyCompanyInfo> Companies { get; set; } = new();
}

public sealed class TallyGroupDto
{
    public string TallyGuid { get; set; } = "";
    public string TallyMasterId { get; set; } = "";
    public long TallyAlterId { get; set; }
    public string Name { get; set; } = "";
    public string ParentGroupName { get; set; } = "";
    public bool IsRevenue { get; set; }
}

public sealed class TallyLedgerDto
{
    public string TallyGuid { get; set; } = "";
    public string TallyMasterId { get; set; } = "";
    public long TallyAlterId { get; set; }
    public string Name { get; set; } = "";
    public string Alias { get; set; } = "";
    public string ParentGroupName { get; set; } = "";
    public decimal OpeningBalance { get; set; }
    public decimal ClosingBalance { get; set; }
    public string BankAccountNoMasked { get; set; } = "";
    public string IfscCode { get; set; } = "";
    public bool IsDeleted { get; set; }
}

public sealed class TallyVoucherEntryDto
{
    public string LedgerName { get; set; } = "";
    public string EntryType { get; set; } = "debit"; // debit | credit
    public decimal Amount { get; set; }
    public string BillReference { get; set; } = "";
    public string CostCenter { get; set; } = "";
    public string PaymentInstrumentNo { get; set; } = "";
    public string? PaymentInstrumentDate { get; set; }
    public string BankName { get; set; } = "";
}

public sealed class TallyVoucherDto
{
    public string TallyGuid { get; set; } = "";
    public string TallyMasterId { get; set; } = "";
    public long TallyAlterId { get; set; }
    public string VoucherNumber { get; set; } = "";
    public string VoucherType { get; set; } = "";
    public string VoucherDate { get; set; } = ""; // YYYY-MM-DD
    public string? EffectiveDate { get; set; }
    public string? RecordedAt { get; set; }
    public string Narration { get; set; } = "";
    public string PartyLedgerName { get; set; } = "";
    public string ReferenceNumber { get; set; } = "";
    public string PaymentMethod { get; set; } = "";
    public bool IsCancelled { get; set; }
    public bool IsOptional { get; set; }
    public bool IsDeleted { get; set; }
    public string CreatedByTally { get; set; } = "";
    public string SourceSystem { get; set; } = "tally_prime";
    public string SourceVersion { get; set; } = "";
    public List<TallyVoucherEntryDto> Entries { get; set; } = new();
}

public sealed class SyncBatchPayload
{
    public string JobType { get; set; } = "incremental_sync";
    public TallyCompanyInfo? Company { get; set; }
    public List<TallyFinancialYearInfo>? FinancialYears { get; set; }
    public string? HistoricalFyRange { get; set; }
    public bool? AuthVerified { get; set; }
    public string? AuthVerificationNote { get; set; }
    public List<TallyGroupDto>? Groups { get; set; }
    public List<TallyLedgerDto>? Ledgers { get; set; }
    public List<TallyVoucherDto>? Vouchers { get; set; }
}

public sealed class ActivationResponse
{
    public bool Success { get; set; }
    public string DeviceId { get; set; } = "";
    public string AccessToken { get; set; } = "";
    public DateTimeOffset? TokenExpiresAt { get; set; }
    public int SyncIntervalSeconds { get; set; } = 30;
    public bool ReadOnlyTallyMode { get; set; } = true;
    public string LatestConnectorVersion { get; set; } = "2.0.0";
    public string MinConnectorVersion { get; set; } = "1.0.0";
    public string Error { get; set; } = "";
}

public sealed class UpdateManifestInfo
{
    public bool Success { get; set; }
    public string LatestVersion { get; set; } = "2.0.0";
    public string MinRequiredVersion { get; set; } = "1.0.0";
    public string? ReleaseDate { get; set; }
    public string FileName { get; set; } = "School-Tally-Connector-Setup.exe";
    public long? FileSizeBytes { get; set; }
    public string? Sha256 { get; set; }
    public string DigitalSignatureStatus { get; set; } = "unsigned";
    public bool AutoInstallAllowed { get; set; }
    public string ReleaseNotes { get; set; } = "";
    public string DownloadPath { get; set; } = "/api/v1/accounting/connector/download";
}

public sealed class QueuedBatchItem
{
    public long Id { get; set; }
    public string IdempotencyKey { get; set; } = "";
    public string PayloadJson { get; set; } = "";
    public int Attempts { get; set; }
    public DateTimeOffset NextAttemptAt { get; set; }
    public string LastError { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class SyncStatusSnapshot
{
    public ConnectorConnectionStatus Status { get; set; } = ConnectorConnectionStatus.Disconnected;
    public string StatusLabel => ConnectorStatusMapper.ToDisplayLabel(Status);
    public string DetailMessage { get; set; } = "";
    public string ActiveCompanyName { get; set; } = "";
    public string HistoricalFyRange { get; set; } = "";
    public string CurrentActivity { get; set; } = "Idle";
    public int HistoricalProgressPercent { get; set; }
    public long TotalSyncedRecords { get; set; }
    public int PendingQueueCount { get; set; }
    public int FailedQueueCount { get; set; }
    public DateTimeOffset? LastSuccessfulSyncAt { get; set; }
    public bool AuthVerified { get; set; }
    public bool IsSyncRunning { get; set; }
}

public sealed class ActivityLogEntry
{
    public DateTimeOffset Timestamp { get; set; } = DateTimeOffset.Now;
    public string Level { get; set; } = "INFO";
    public string Message { get; set; } = "";
    [JsonIgnore]
    public string Formatted => $"[{Timestamp:HH:mm:ss}] [{Level}] {Message}";
}
