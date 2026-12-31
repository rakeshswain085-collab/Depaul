using System.Text.Json;
using DePaulTallyConnector.Core.Api;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;
using DePaulTallyConnector.Core.Storage;
using DePaulTallyConnector.Core.Tally;

namespace DePaulTallyConnector.Core.Sync;

/// <summary>
/// Orchestrates authorized TallyPrime/ERP read-only synchronization:
/// 1. Verifies device activation & authorized company access inside Tally.
/// 2. Dynamically discovers and syncs all historical financial years (e.g., FY 2010-11 to current).
/// 3. Incrementally syncs new, modified, and cancelled vouchers every N seconds (default 30s).
/// 4. Persists batches to the DPAPI-protected SQLite queue when offline and resumes automatically.
/// 5. Immediately halts collection when device token is revoked or Tally access becomes unavailable.
/// </summary>
public sealed class SyncEngine : IDisposable
{
    public const string ConnectorVersion = "2.0.0";
    private const int VoucherBatchSize = 150;

    private readonly SettingsRepository _settingsRepo;
    private readonly OfflineQueueStore _queue;
    private readonly SchoolBackendClient _backend;
    private readonly TallyXmlClient _tally;
    private readonly SemaphoreSlim _cycleLock = new(1, 1);

    private CancellationTokenSource? _loopCts;
    private Task? _loopTask;

    public event Action<SyncStatusSnapshot>? StatusChanged;
    public event Action<ActivityLogEntry>? LogAdded;

    public SyncStatusSnapshot CurrentStatus { get; private set; } = new();

    public SyncEngine(
        SettingsRepository settingsRepo,
        OfflineQueueStore queue,
        SchoolBackendClient backend,
        TallyXmlClient tally)
    {
        _settingsRepo = settingsRepo;
        _queue = queue;
        _backend = backend;
        _tally = tally;
    }

    public void StartBackgroundSync()
    {
        if (_loopTask is { IsCompleted: false }) return;
        _loopCts = new CancellationTokenSource();
        var ct = _loopCts.Token;
        CurrentStatus.IsSyncRunning = true;
        EmitLog("INFO", "Automatic background synchronization started.");
        _loopTask = Task.Run(() => RunLoopAsync(ct), ct);
    }

    public async Task StopBackgroundSyncAsync()
    {
        if (_loopCts == null) return;
        _loopCts.Cancel();
        try
        {
            if (_loopTask != null) await _loopTask;
        }
        catch (OperationCanceledException) { }
        finally
        {
            _loopCts.Dispose();
            _loopCts = null;
            _loopTask = null;
            CurrentStatus.IsSyncRunning = false;
            UpdateStatus(ConnectorConnectionStatus.Paused, "Synchronization paused by user.");
            EmitLog("INFO", "Synchronization paused.");
        }
    }

    private async Task RunLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await RunSingleCycleAsync(forceFullHistorical: false, ct);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch (Exception ex)
            {
                var msg = LogRedactor.Redact(ex.Message);
                UpdateStatus(ConnectorConnectionStatus.SynchronizationFailed, msg);
                EmitLog("ERROR", $"Sync cycle error: {msg}");
            }

            var interval = Math.Clamp(_settingsRepo.Load().SyncIntervalSeconds, 10, 3600);
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(interval), ct);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    public async Task RunSingleCycleAsync(bool forceFullHistorical = false, CancellationToken ct = default)
    {
        if (!await _cycleLock.WaitAsync(0, ct))
        {
            EmitLog("INFO", "Sync cycle already running; skipping overlapping trigger.");
            return;
        }

        try
        {
            var settings = _settingsRepo.Load();
            var token = _settingsRepo.GetAccessToken(settings);
            var bypass = _settingsRepo.GetStagingBypassSecret(settings);
            if (string.IsNullOrWhiteSpace(token))
            {
                UpdateStatus(ConnectorConnectionStatus.ActivationRequired, "Enter the 15-minute website activation code first.");
                return;
            }

            _tally.Port = settings.TallyPort;

            // Step 1: Drain offline queue whenever internet is reachable
            await FlushQueueAsync(settings, token, bypass, ct);

            // Step 2: Verify authorized Tally company access (NEVER assumes open port = authorized)
            var access = await _tally.CheckAuthorizedAccessAsync(ct);
            if (!access.TallyRunning)
            {
                UpdateStatus(ConnectorConnectionStatus.TallyNotRunning, access.Message);
                await SendSafeHeartbeatAsync(settings, token, bypass, ConnectorConnectionStatus.TallyNotRunning, false, "", "", access.Message, ct);
                return;
            }
            if (!access.Authorized)
            {
                UpdateStatus(ConnectorConnectionStatus.AwaitingTallyAuthorization, access.Message);
                await SendSafeHeartbeatAsync(settings, token, bypass, ConnectorConnectionStatus.AwaitingTallyAuthorization, true, "", "", access.Message, ct);
                return;
            }

            var selectedCompany = access.Companies.FirstOrDefault(c =>
                                      !string.IsNullOrWhiteSpace(settings.SelectedCompanyGuid) &&
                                      string.Equals(c.TallyCompanyGuid, settings.SelectedCompanyGuid, StringComparison.OrdinalIgnoreCase))
                                  ?? access.Companies.FirstOrDefault(c =>
                                      !string.IsNullOrWhiteSpace(settings.SelectedCompanyName) &&
                                      string.Equals(c.TallyCompanyName, settings.SelectedCompanyName, StringComparison.OrdinalIgnoreCase))
                                  ?? access.Companies[0];

            settings.SelectedCompanyGuid = selectedCompany.TallyCompanyGuid;
            settings.SelectedCompanyName = selectedCompany.TallyCompanyName;
            _settingsRepo.Save(settings);

            CurrentStatus.ActiveCompanyName = selectedCompany.TallyCompanyName;
            CurrentStatus.AuthVerified = true;
            UpdateStatus(ConnectorConnectionStatus.Synchronizing, $"Syncing {selectedCompany.TallyCompanyName}...");

            // Step 3: Discover all financial years dynamically
            var allYears = TallyXmlClient.DiscoverFinancialYears(selectedCompany.BooksFrom);
            var fyRange = allYears.Count > 0 ? $"{allYears[0].Label} – {allYears[^1].Label}" : selectedCompany.FinancialYearLabel;
            settings.HistoricalFyRange = fyRange;
            CurrentStatus.HistoricalFyRange = fyRange;

            // Step 4: Sync masters (groups & ledgers)
            var groups = await _tally.FetchGroupsAsync(selectedCompany.TallyCompanyName, ct);
            var ledgers = await _tally.FetchLedgersAsync(selectedCompany.TallyCompanyName, ct);

            await EnqueueAndSendAsync(
                settings, token, bypass,
                $"masters:{selectedCompany.TallyCompanyGuid}:{DateTimeOffset.UtcNow:yyyyMMddHHmm}",
                new SyncBatchPayload
                {
                    JobType = "master_sync",
                    Company = selectedCompany,
                    FinancialYears = allYears,
                    HistoricalFyRange = fyRange,
                    AuthVerified = true,
                    AuthVerificationNote = access.LimitationNote,
                    Groups = groups,
                    Ledgers = ledgers
                },
                ct);

            // Step 5: Historical multi-FY sync (runs automatically on first sync or when forced)
            var completedSet = new HashSet<string>(settings.CompletedHistoricalFyLabels, StringComparer.OrdinalIgnoreCase);
            var historicalYears = settings.SyncAllHistoricalFinancialYears
                ? allYears.Where(y => y.IsHistorical && (forceFullHistorical || !completedSet.Contains(y.Label))).ToList()
                : [];

            var syncedThisCycle = groups.Count + ledgers.Count;
            if (historicalYears.Count > 0)
            {
                EmitLog("INFO", $"Starting historical sync for {historicalYears.Count} financial year(s): {fyRange}");
                for (var idx = 0; idx < historicalYears.Count; idx++)
                {
                    ct.ThrowIfCancellationRequested();
                    var fy = historicalYears[idx];
                    CurrentStatus.CurrentActivity = $"Historical sync: {fy.Label} ({idx + 1}/{historicalYears.Count})";
                    CurrentStatus.HistoricalProgressPercent = (int)Math.Round(((idx) / (double)historicalYears.Count) * 100);
                    EmitStatus();

                    var fyVouchers = await _tally.FetchVouchersAsync(
                        selectedCompany.TallyCompanyName,
                        fy.StartDate,
                        fy.EndDate,
                        minAlterId: 0,
                        sourceSystem: selectedCompany.SourceSystem,
                        ct);

                    syncedThisCycle += await UploadVoucherChunksAsync(
                        settings, token, bypass, selectedCompany, allYears, fyRange, access.LimitationNote,
                        "full_sync", $"hist:{fy.Label}", fyVouchers, ct);

                    completedSet.Add(fy.Label);
                    settings.CompletedHistoricalFyLabels = completedSet.OrderBy(x => x).ToList();
                    _settingsRepo.Save(settings);
                    EmitLog("INFO", $"Completed historical year {fy.Label}: {fyVouchers.Count} voucher(s).");
                }
                settings.LastHistoricalSyncAt = DateTimeOffset.UtcNow;
                CurrentStatus.HistoricalProgressPercent = 100;
            }

            // Step 6: Incremental sync for current FY (new, modified, cancelled vouchers)
            var currentFy = allYears.LastOrDefault(y => y.IsCurrent) ?? allYears.Last();
            var (lastAlterId, _) = await _queue.GetCheckpointAsync($"vouchers:{selectedCompany.TallyCompanyGuid}", ct);

            // Safety overlap: always scan last 3 days so edited/cancelled vouchers with unchanged timestamps are caught
            var todayIso = DateOnly.FromDateTime(DateTime.Now).ToString("yyyy-MM-dd");
            var incFrom = lastAlterId == 0 || forceFullHistorical
                ? currentFy.StartDate
                : DateOnly.FromDateTime(DateTime.Now.AddDays(-3)).ToString("yyyy-MM-dd");

            CurrentStatus.CurrentActivity = $"Checking {currentFy.Label} ({incFrom} to {todayIso})";
            EmitStatus();

            var incVouchers = await _tally.FetchVouchersAsync(
                selectedCompany.TallyCompanyName,
                incFrom,
                todayIso,
                minAlterId: forceFullHistorical ? 0 : lastAlterId,
                sourceSystem: selectedCompany.SourceSystem,
                ct);

            if (incVouchers.Count > 0)
            {
                syncedThisCycle += await UploadVoucherChunksAsync(
                    settings, token, bypass, selectedCompany, allYears, fyRange, access.LimitationNote,
                    "incremental_sync", $"inc:{DateTimeOffset.UtcNow:yyyyMMddHHmmss}", incVouchers, ct);

                var maxAlter = incVouchers.Max(v => v.TallyAlterId);
                await _queue.SaveCheckpointAsync($"vouchers:{selectedCompany.TallyCompanyGuid}", maxAlter, todayIso, ct);
                EmitLog("INFO", $"Incremental sync processed {incVouchers.Count} voucher(s) for {currentFy.Label}.");
            }

            // Flush any newly queued batches immediately
            await FlushQueueAsync(settings, token, bypass, ct);
            var (pending, failed) = await _queue.GetCountsAsync(ct);

            settings.TotalSyncedRecords += syncedThisCycle;
            if (pending == 0) settings.LastSuccessfulSyncAt = DateTimeOffset.UtcNow;
            _settingsRepo.Save(settings);

            CurrentStatus.TotalSyncedRecords = settings.TotalSyncedRecords;
            CurrentStatus.PendingQueueCount = pending;
            CurrentStatus.FailedQueueCount = failed;
            CurrentStatus.LastSuccessfulSyncAt = settings.LastSuccessfulSyncAt;
            CurrentStatus.CurrentActivity = pending > 0 ? $"Offline queue: {pending} pending" : "Up to date";

            var finalStatus = pending > 0
                ? ConnectorConnectionStatus.InternetUnavailable
                : ConnectorConnectionStatus.Connected;
            UpdateStatus(finalStatus, pending > 0
                ? $"Saved {pending} batch(es) locally; will retry automatically when internet returns."
                : $"Synchronized cleanly with {selectedCompany.TallyCompanyName}.");

            await SendSafeHeartbeatAsync(settings, token, bypass, finalStatus, true, selectedCompany.TallyCompanyName, selectedCompany.TallyCompanyGuid, "", ct);
        }
        catch (UnauthorizedAccessException ex)
        {
            UpdateStatus(ConnectorConnectionStatus.AwaitingTallyAuthorization, ex.Message);
            EmitLog("WARN", ex.Message);
        }
        finally
        {
            _cycleLock.Release();
        }
    }

    private async Task<int> UploadVoucherChunksAsync(
        ConnectorSettings settings,
        string token,
        string bypass,
        TallyCompanyInfo company,
        List<TallyFinancialYearInfo> allYears,
        string fyRange,
        string authNote,
        string jobType,
        string prefix,
        List<TallyVoucherDto> vouchers,
        CancellationToken ct)
    {
        var total = 0;
        for (var i = 0; i < vouchers.Count; i += VoucherBatchSize)
        {
            var chunk = vouchers.Skip(i).Take(VoucherBatchSize).ToList();
            var payload = new SyncBatchPayload
            {
                JobType = jobType,
                Company = company,
                FinancialYears = allYears,
                HistoricalFyRange = fyRange,
                AuthVerified = true,
                AuthVerificationNote = authNote,
                Vouchers = chunk
            };
            await EnqueueAndSendAsync(settings, token, bypass, $"{prefix}:{i}", payload, ct);
            total += chunk.Count;
        }
        return total;
    }

    private async Task EnqueueAndSendAsync(
        ConnectorSettings settings,
        string token,
        string bypass,
        string idempotencyKey,
        SyncBatchPayload payload,
        CancellationToken ct)
    {
        await _queue.EnqueueAsync(idempotencyKey, payload, ct);
        await FlushQueueAsync(settings, token, bypass, ct);
    }

    private async Task FlushQueueAsync(ConnectorSettings settings, string token, string bypass, CancellationToken ct)
    {
        var due = await _queue.GetDueItemsAsync(limit: 10, ct);
        foreach (var item in due)
        {
            ct.ThrowIfCancellationRequested();
            if (string.IsNullOrEmpty(item.PayloadJson))
            {
                await _queue.MarkSucceededAsync(item.Id, ct);
                continue;
            }

            var res = await _backend.UploadSyncBatchAsync(
                settings.ServerUrl, token, item.PayloadJson, item.IdempotencyKey, bypass, ct);

            if (res.Success)
            {
                await _queue.MarkSucceededAsync(item.Id, ct);
                continue;
            }

            if (res.IsUnauthorizedOrRevoked)
            {
                UpdateStatus(ConnectorConnectionStatus.Revoked, "This device token was revoked or expired. Re-activate from the school website.");
                EmitLog("ERROR", "Device authorization revoked by server. Stopping sync.");
                _ = StopBackgroundSyncAsync();
                return;
            }

            await _queue.MarkFailedWithBackoffAsync(item.Id, item.Attempts + 1, res.Error, ct);
            EmitLog("WARN", $"Upload deferred (queued offline): {res.Error}");
            break; // Stop draining on network failure to preserve FIFO ordering
        }
    }

    private async Task SendSafeHeartbeatAsync(
        ConnectorSettings settings,
        string token,
        string bypass,
        ConnectorConnectionStatus status,
        bool tallyRunning,
        string companyName,
        string companyGuid,
        string lastError,
        CancellationToken ct)
    {
        var (pending, failed) = await _queue.GetCountsAsync(ct);
        var res = await _backend.SendHeartbeatAsync(
            settings.ServerUrl,
            token,
            status,
            tallyRunning,
            settings.TallyPort,
            "",
            ConnectorVersion,
            companyName,
            companyGuid,
            pending,
            failed,
            lastError,
            bypass,
            ct);

        if (res.IsUnauthorizedOrRevoked)
        {
            UpdateStatus(ConnectorConnectionStatus.Revoked, "Device access revoked by administrator.");
            _ = StopBackgroundSyncAsync();
            return;
        }

        if (res.Success && !string.IsNullOrWhiteSpace(res.ResponseBody))
        {
            try
            {
                using var doc = JsonDocument.Parse(res.ResponseBody);
                if (doc.RootElement.TryGetProperty("paused", out var p) && p.GetBoolean())
                {
                    UpdateStatus(ConnectorConnectionStatus.Paused, "Paused by administrator from the web dashboard.");
                }
            }
            catch { }
        }
    }

    private void UpdateStatus(ConnectorConnectionStatus status, string detail)
    {
        CurrentStatus.Status = status;
        CurrentStatus.DetailMessage = detail;
        EmitStatus();
    }

    private void EmitStatus() => StatusChanged?.Invoke(CurrentStatus);

    private void EmitLog(string level, string message) =>
        LogAdded?.Invoke(new ActivityLogEntry { Timestamp = DateTimeOffset.Now, Level = level, Message = LogRedactor.Redact(message) });

    public void Dispose()
    {
        _loopCts?.Cancel();
        _loopCts?.Dispose();
        _cycleLock.Dispose();
    }
}
