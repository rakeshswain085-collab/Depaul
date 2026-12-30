namespace SchoolTallyConnector.Core.Models;

public static class ConnectorVersionInfo
{
    public const string CurrentVersion = "1.0.0";
}

public enum ConnectorStatus
{
    Connected,
    Disconnected,
    Synchronizing,
    TallyNotRunning,
    InternetUnavailable,
    AuthenticationFailed,
    UpdateRequired,
    SynchronizationFailed,
    Paused
}

public sealed class ConnectorConfig
{
    public string ServerBaseUrl { get; set; } = "https://frontend-taupe-mu-74.vercel.app";
    public int TallyPort { get; set; } = 9000;
    public int SyncIntervalSeconds { get; set; } = 30;
    public string DeviceId { get; set; } = "";
    public string DeviceName { get; set; } = Environment.MachineName;
    public string SelectedCompanyName { get; set; } = "";
    public string SelectedCompanyGuid { get; set; } = "";
    public string ProtectedAccessToken { get; set; } = "";
    /// <summary>
    /// Optional DPAPI-encrypted Vercel Protection Bypass header value for staging Preview environments only.
    /// Never embedded in the installer, frontend, or Git repository.
    /// </summary>
    public string ProtectedStagingBypassSecret { get; set; } = "";
    public bool IsPaused { get; set; }
    public string LastTallyVersion { get; set; } = "";
    public DateTimeOffset? LastSuccessfulSyncAt { get; set; }
}

public sealed record CompanyInfo(
    string TallyCompanyGuid,
    string TallyCompanyName,
    string Address = "",
    string State = "Odisha",
    string Country = "India",
    string CurrencyCode = "INR",
    string TallyVersion = "",
    string? BooksFrom = null,
    string? FinancialYearStart = null,
    string? FinancialYearLabel = null
);

public sealed record GroupDto(
    string TallyGuid,
    string TallyMasterId,
    long TallyAlterId,
    string Name,
    string ParentGroupName,
    bool IsRevenue
);

public sealed record LedgerDto(
    string TallyGuid,
    string TallyMasterId,
    long TallyAlterId,
    string Name,
    string Alias,
    string ParentGroupName,
    decimal OpeningBalance,
    decimal ClosingBalance,
    bool IsDeleted = false
);

public sealed record VoucherEntryDto(
    string LedgerName,
    string EntryType,
    decimal Amount,
    string BillReference = "",
    string CostCenter = "",
    string PaymentInstrumentNo = "",
    string BankName = ""
);

public sealed record VoucherDto(
    string TallyGuid,
    string TallyMasterId,
    long TallyAlterId,
    string VoucherNumber,
    string VoucherType,
    string VoucherDate,
    string Narration,
    string PartyLedgerName,
    string PaymentMethod,
    bool IsCancelled,
    bool IsOptional,
    bool IsDeleted,
    string SourceSystem,
    string SourceVersion,
    List<VoucherEntryDto> Entries
);

public sealed record SyncPayload(
    string JobType,
    CompanyInfo? Company,
    List<GroupDto> Groups,
    List<LedgerDto> Ledgers,
    List<VoucherDto> Vouchers
);

public sealed record ActivationRequest(
    string ActivationCode,
    string DeviceName,
    string ComputerName,
    string OsVersion,
    string ConnectorVersion,
    string MachineFingerprint,
    int TallyPort,
    string TallyVersion,
    string TallyAppName,
    string TallyCompanyName,
    string TallyCompanyGuid
);

public sealed record ActivationResult(
    bool Success,
    string DeviceId,
    string AccessToken,
    int SyncIntervalSeconds,
    string? Error
);
