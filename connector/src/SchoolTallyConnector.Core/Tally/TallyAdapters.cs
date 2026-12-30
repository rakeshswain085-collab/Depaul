namespace SchoolTallyConnector.Core.Tally;

public interface ITallyCompatibilityAdapter
{
    string Name { get; }
    string SourceSystemCode { get; }
    string InterfaceType { get; }
    IReadOnlyList<string> KnownLimitations { get; }
}

public sealed class TallyErp9Adapter : ITallyCompatibilityAdapter
{
    public string Name => "Tally ERP 9";
    public string SourceSystemCode => "tally_erp9";
    public string InterfaceType => "XML over HTTP (Port 9000) / ODBC";
    public IReadOnlyList<string> KnownLimitations =>
    [
        "Edit Log history is not natively tracked by Tally ERP 9; modifications are detected by payload hash comparison.",
        "Enable F12 -> Advanced Configuration -> Client/Server Configuration -> Enable ODBC Server.",
        "Supports read-only sync only; license/activation keys are never read or transmitted."
    ];
}

public sealed class TallyPrimeAdapter : ITallyCompatibilityAdapter
{
    public string Name => "TallyPrime";
    public string SourceSystemCode => "tally_prime";
    public string InterfaceType => "XML over HTTP (Port 9000) / ODBC";
    public IReadOnlyList<string> KnownLimitations =>
    [
        "Enable F1 (Help) -> Settings -> Connectivity -> Client/Server Configuration -> Port 9000.",
        "Supports incremental AlterID checkpoints and voucher cancellation tracking."
    ];
}

public sealed class TallyPrimeEditLogAdapter : ITallyCompatibilityAdapter
{
    public string Name => "TallyPrime Edit Log";
    public string SourceSystemCode => "tally_prime_edit_log";
    public string InterfaceType => "XML over HTTP (Port 9000) / Edit Log";
    public IReadOnlyList<string> KnownLimitations =>
    [
        "Provides enhanced voucher alteration history via AlterID and Edit Log versioning.",
        "All versions are preserved immutably in accounting_voucher_versions."
    ];
}

public static class TallyAdapterSelector
{
    public static ITallyCompatibilityAdapter Select(string? detectedVersion)
    {
        var v = (detectedVersion ?? "").ToLowerInvariant();
        if (v.Contains("edit log")) return new TallyPrimeEditLogAdapter();
        if (v.Contains("prime")) return new TallyPrimeAdapter();
        return new TallyErp9Adapter();
    }
}
