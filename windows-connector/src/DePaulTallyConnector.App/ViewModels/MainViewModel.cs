using System.Collections.ObjectModel;
using System.IO;
using System.Windows;
using DePaulTallyConnector.Core.Api;
using DePaulTallyConnector.Core.Diagnostics;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;
using DePaulTallyConnector.Core.Storage;
using DePaulTallyConnector.Core.Sync;
using DePaulTallyConnector.Core.Tally;
using DePaulTallyConnector.Core.Updates;
using Microsoft.Win32;

namespace DePaulTallyConnector.App.ViewModels;

public sealed class MainViewModel : ObservableObject, IDisposable
{
    private const string RunRegistryKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Run";
    private const string RunValueName = "DePaulSchoolTallyConnector";

    private readonly SettingsRepository _settingsRepo;
    private readonly OfflineQueueStore _queue;
    private readonly SchoolBackendClient _backend;
    private readonly TallyXmlClient _tally;
    private readonly SyncEngine _syncEngine;
    private readonly AutoUpdateService _updater;
    private readonly ConnectorSettings _settings;

    private string _serverUrl = "";
    private string _activationCode = "";
    private string _deviceName = Environment.MachineName;
    private string _tallyExecutablePath = "";
    private int _tallyPort = 9000;
    private int _syncIntervalSeconds = 30;
    private bool _syncAllHistorical = true;
    private bool _startWithWindows = true;
    private bool _isDeviceActivated;
    private int _selectedTabIndex;

    private string _statusBadge = "Activation Required";
    private string _statusDetail = "Enter your 15-minute website activation code to authorize this PC.";
    private string _tallyCheckMessage = "Click 'Test Connection & Verify Access' after opening TallyPrime.";
    private string _activeCompanyName = "—";
    private string _historicalFyRange = "—";
    private string _currentActivity = "Idle";
    private string _lastSyncLabel = "Never";
    private long _totalSyncedRecords;
    private int _pendingQueueCount;
    private int _failedQueueCount;
    private int _historicalProgress;
    private bool _isSyncRunning;
    private bool _authVerified;
    private string _updateMessage = "Click 'Check for Updates' to inspect the latest release manifest.";
    private UpdateManifestInfo? _pendingUpdate;

    private DiscoveredTallyInstallation? _selectedInstallation;
    private TallyCompanyInfo? _selectedCompany;

    public ObservableCollection<DiscoveredTallyInstallation> DiscoveredInstallations { get; } = new();
    public ObservableCollection<TallyCompanyInfo> Companies { get; } = new();
    public ObservableCollection<ActivityLogEntry> ActivityLogs { get; } = new();

    public string ConnectorVersion => SyncEngine.ConnectorVersion;

    public int SelectedTabIndex { get => _selectedTabIndex; set => SetProperty(ref _selectedTabIndex, value); }
    public string ServerUrl { get => _serverUrl; set => SetProperty(ref _serverUrl, value); }
    public string ActivationCode { get => _activationCode; set => SetProperty(ref _activationCode, value); }
    public string DeviceName { get => _deviceName; set => SetProperty(ref _deviceName, value); }
    public string TallyExecutablePath { get => _tallyExecutablePath; set => SetProperty(ref _tallyExecutablePath, value); }
    public int TallyPort { get => _tallyPort; set => SetProperty(ref _tallyPort, value); }
    public int SyncIntervalSeconds { get => _syncIntervalSeconds; set => SetProperty(ref _syncIntervalSeconds, value); }
    public bool SyncAllHistorical { get => _syncAllHistorical; set => SetProperty(ref _syncAllHistorical, value); }
    public bool StartWithWindows { get => _startWithWindows; set => SetProperty(ref _startWithWindows, value); }
    public bool IsDeviceActivated
    {
        get => _isDeviceActivated;
        private set
        {
            if (SetProperty(ref _isDeviceActivated, value))
            {
                OpenTallyCommand.RaiseCanExecuteChanged();
                StartSyncCommand.RaiseCanExecuteChanged();
                SyncNowCommand.RaiseCanExecuteChanged();
            }
        }
    }

    public string StatusBadge { get => _statusBadge; set => SetProperty(ref _statusBadge, value); }
    public string StatusDetail { get => _statusDetail; set => SetProperty(ref _statusDetail, value); }
    public string TallyCheckMessage { get => _tallyCheckMessage; set => SetProperty(ref _tallyCheckMessage, value); }
    public string ActiveCompanyName { get => _activeCompanyName; set => SetProperty(ref _activeCompanyName, value); }
    public string HistoricalFyRange { get => _historicalFyRange; set => SetProperty(ref _historicalFyRange, value); }
    public string CurrentActivity { get => _currentActivity; set => SetProperty(ref _currentActivity, value); }
    public string LastSyncLabel { get => _lastSyncLabel; set => SetProperty(ref _lastSyncLabel, value); }
    public long TotalSyncedRecords { get => _totalSyncedRecords; set => SetProperty(ref _totalSyncedRecords, value); }
    public int PendingQueueCount { get => _pendingQueueCount; set => SetProperty(ref _pendingQueueCount, value); }
    public int FailedQueueCount { get => _failedQueueCount; set => SetProperty(ref _failedQueueCount, value); }
    public int HistoricalProgress { get => _historicalProgress; set => SetProperty(ref _historicalProgress, value); }
    public bool IsSyncRunning { get => _isSyncRunning; set => SetProperty(ref _isSyncRunning, value); }
    public bool AuthVerified { get => _authVerified; set => SetProperty(ref _authVerified, value); }
    public string UpdateMessage { get => _updateMessage; set => SetProperty(ref _updateMessage, value); }

    public DiscoveredTallyInstallation? SelectedInstallation
    {
        get => _selectedInstallation;
        set
        {
            if (SetProperty(ref _selectedInstallation, value) && value != null)
            {
                TallyExecutablePath = value.ExecutablePath;
            }
        }
    }

    public TallyCompanyInfo? SelectedCompany
    {
        get => _selectedCompany;
        set
        {
            if (SetProperty(ref _selectedCompany, value) && value != null)
            {
                _settings.SelectedCompanyGuid = value.TallyCompanyGuid;
                _settings.SelectedCompanyName = value.TallyCompanyName;
                _settingsRepo.Save(_settings);
                ActiveCompanyName = value.TallyCompanyName;
            }
        }
    }

    public AsyncRelayCommand ActivateDeviceCommand { get; }
    public RelayCommand ScanTallyCommand { get; }
    public RelayCommand BrowseTallyExeCommand { get; }
    public RelayCommand OpenTallyCommand { get; }
    public AsyncRelayCommand TestTallyAccessCommand { get; }
    public RelayCommand StartSyncCommand { get; }
    public AsyncRelayCommand StopSyncCommand { get; }
    public AsyncRelayCommand SyncNowCommand { get; }
    public AsyncRelayCommand FullHistoricalResyncCommand { get; }
    public RelayCommand SaveSettingsCommand { get; }
    public AsyncRelayCommand CheckUpdatesCommand { get; }
    public AsyncRelayCommand DownloadUpdateCommand { get; }
    public RelayCommand ExportDiagnosticsCommand { get; }
    public AsyncRelayCommand UploadDiagnosticsCommand { get; }
    public AsyncRelayCommand ResetDeviceCommand { get; }

    public MainViewModel()
    {
        _settingsRepo = new SettingsRepository();
        _settings = _settingsRepo.Load();
        _queue = new OfflineQueueStore(Path.Combine(_settingsRepo.DataDirectory, "offline_queue.db"));
        _backend = new SchoolBackendClient();
        _tally = new TallyXmlClient(_settings.TallyPort);
        _syncEngine = new SyncEngine(_settingsRepo, _queue, _backend, _tally);
        _updater = new AutoUpdateService(_backend, _settingsRepo.DataDirectory);

        _syncEngine.StatusChanged += OnSyncStatusChanged;
        _syncEngine.LogAdded += OnSyncLogAdded;

        ActivateDeviceCommand = new AsyncRelayCommand(ActivateDeviceAsync);
        ScanTallyCommand = new RelayCommand(ScanForTally);
        BrowseTallyExeCommand = new RelayCommand(BrowseTallyExecutable);
        OpenTallyCommand = new RelayCommand(OpenTallyPrime, () => IsDeviceActivated);
        TestTallyAccessCommand = new AsyncRelayCommand(TestTallyAccessAsync);
        StartSyncCommand = new RelayCommand(StartSync, () => IsDeviceActivated);
        StopSyncCommand = new AsyncRelayCommand(StopSyncAsync);
        SyncNowCommand = new AsyncRelayCommand(() => RunManualSyncAsync(false), () => IsDeviceActivated);
        FullHistoricalResyncCommand = new AsyncRelayCommand(() => RunManualSyncAsync(true), () => IsDeviceActivated);
        SaveSettingsCommand = new RelayCommand(SaveSettings);
        CheckUpdatesCommand = new AsyncRelayCommand(CheckUpdatesAsync);
        DownloadUpdateCommand = new AsyncRelayCommand(DownloadAndInstallUpdateAsync);
        ExportDiagnosticsCommand = new RelayCommand(ExportDiagnostics);
        UploadDiagnosticsCommand = new AsyncRelayCommand(UploadDiagnosticsAsync);
        ResetDeviceCommand = new AsyncRelayCommand(ResetDeviceAsync);

        // Load saved settings into ViewModel
        ServerUrl = _settings.ServerUrl;
        DeviceName = string.IsNullOrWhiteSpace(_settings.DeviceName) ? Environment.MachineName : _settings.DeviceName;
        TallyExecutablePath = _settings.TallyExecutablePath;
        TallyPort = _settings.TallyPort > 0 ? _settings.TallyPort : 9000;
        SyncIntervalSeconds = Math.Clamp(_settings.SyncIntervalSeconds, 10, 3600);
        SyncAllHistorical = _settings.SyncAllHistoricalFinancialYears;
        StartWithWindows = _settings.StartWithWindows;
        ActiveCompanyName = string.IsNullOrWhiteSpace(_settings.SelectedCompanyName) ? "—" : _settings.SelectedCompanyName;
        HistoricalFyRange = string.IsNullOrWhiteSpace(_settings.HistoricalFyRange) ? "—" : _settings.HistoricalFyRange;
        TotalSyncedRecords = _settings.TotalSyncedRecords;
        LastSyncLabel = _settings.LastSuccessfulSyncAt?.ToLocalTime().ToString("dd MMM yyyy, hh:mm tt") ?? "Never";
        IsDeviceActivated = !string.IsNullOrEmpty(_settingsRepo.GetAccessToken(_settings));

        if (IsDeviceActivated)
        {
            StatusBadge = "Activated — Ready";
            StatusDetail = "Click 'Open TallyPrime / ERP' and sign in inside TallyPrime, or press Start Sync.";
            SelectedTabIndex = 1;
        }

        ScanForTally();
        if (IsDeviceActivated && _settings.AutoStartSync)
        {
            _syncEngine.StartBackgroundSync();
            IsSyncRunning = true;
        }
    }

    public void ApplyProtocolRequest(ParsedProtocolRequest req)
    {
        if (!req.IsValid)
        {
            AddLog("WARN", $"Rejected custom URI launch: {req.Error}");
            StatusDetail = req.Error;
            return;
        }

        if (!string.IsNullOrWhiteSpace(req.ServerUrl))
        {
            ServerUrl = req.ServerUrl;
            _settings.ServerUrl = req.ServerUrl;
            _settingsRepo.Save(_settings);
            AddLog("INFO", $"Server URL pre-filled from browser launch: {req.ServerUrl}");
        }

        if (req.Action == "activate" || !IsDeviceActivated)
        {
            SelectedTabIndex = 0;
            StatusDetail = "Paste the 15-minute activation code shown on the school website, then click 'Verify & Activate Device'.";
        }
        else if (req.Action == "sync" && IsDeviceActivated)
        {
            SelectedTabIndex = 1;
            _ = RunManualSyncAsync(false);
        }
    }

    private async Task ActivateDeviceAsync()
    {
        if (!ProtocolUriParser.TryValidateServerUrl(ServerUrl, out var origin))
        {
            StatusDetail = "Server URL must start with https:// (or http://localhost for local testing).";
            return;
        }
        if (string.IsNullOrWhiteSpace(ActivationCode))
        {
            StatusDetail = "Enter the 15-minute activation code from the Accountant Dashboard.";
            return;
        }

        StatusBadge = "Activating...";
        StatusDetail = "Verifying activation code with school backend...";

        var resp = await _backend.ActivateDeviceAsync(
            origin,
            ActivationCode,
            DeviceName,
            SyncEngine.ConnectorVersion,
            TallyPort,
            SelectedInstallation?.DisplayName ?? "TallyPrime",
            SelectedInstallation?.Version ?? "",
            SelectedCompany?.TallyCompanyName ?? _settings.SelectedCompanyName,
            SelectedCompany?.TallyCompanyGuid ?? _settings.SelectedCompanyGuid,
            _settingsRepo.GetStagingBypassSecret(_settings));

        if (!resp.Success || string.IsNullOrWhiteSpace(resp.AccessToken))
        {
            StatusBadge = "Activation Failed";
            StatusDetail = string.IsNullOrWhiteSpace(resp.Error) ? "Activation code invalid, expired, or already used." : resp.Error;
            AddLog("ERROR", StatusDetail);
            return;
        }

        _settings.ServerUrl = origin;
        _settings.DeviceId = resp.DeviceId;
        _settings.DeviceName = DeviceName;
        _settings.TallyPort = TallyPort;
        _settings.TallyExecutablePath = TallyExecutablePath;
        _settings.SyncIntervalSeconds = Math.Clamp(resp.SyncIntervalSeconds, 10, 3600);
        _settingsRepo.SetAccessToken(_settings, resp.AccessToken, resp.TokenExpiresAt);

        ActivationCode = ""; // Clear single-use code from memory immediately
        IsDeviceActivated = true;
        StatusBadge = "Activated — Open TallyPrime";
        StatusDetail = "Device authorized! Now click 'Open TallyPrime / ERP' and sign in directly inside TallyPrime.";
        AddLog("INFO", $"Windows device activated (ID: {resp.DeviceId[..Math.Min(8, resp.DeviceId.Length)]}).");
    }

    private void ScanForTally()
    {
        DiscoveredInstallations.Clear();
        var found = TallyDiscoveryService.DiscoverInstallations();
        foreach (var inst in found) DiscoveredInstallations.Add(inst);

        if (string.IsNullOrWhiteSpace(TallyExecutablePath) && found.Count > 0)
        {
            SelectedInstallation = found[0];
            TallyExecutablePath = found[0].ExecutablePath;
        }
        AddLog("INFO", found.Count > 0
            ? $"Discovered {found.Count} Tally installation(s)."
            : "No Tally installation auto-detected. Use 'Browse...' to locate tally.exe.");
    }

    private void BrowseTallyExecutable()
    {
        var dialog = new Microsoft.Win32.OpenFileDialog
        {
            Title = "Select TallyPrime / Tally.ERP 9 Executable",
            Filter = "Tally Executable (tally*.exe)|tally*.exe|Executable Files (*.exe)|*.exe"
        };
        if (dialog.ShowDialog() == true)
        {
            TallyExecutablePath = dialog.FileName;
            _settings.TallyExecutablePath = dialog.FileName;
            _settingsRepo.Save(_settings);
        }
    }

    private void OpenTallyPrime()
    {
        var (ok, msg) = TallyLauncher.LaunchExistingTally(TallyExecutablePath, IsDeviceActivated);
        TallyCheckMessage = msg;
        AddLog(ok ? "INFO" : "WARN", msg);
    }

    private async Task TestTallyAccessAsync()
    {
        _tally.Port = TallyPort;
        TallyCheckMessage = $"Checking authorized access on 127.0.0.1:{TallyPort}...";
        var check = await _tally.CheckAuthorizedAccessAsync();
        TallyCheckMessage = string.IsNullOrWhiteSpace(check.LimitationNote)
            ? check.Message
            : $"{check.Message}\n{check.LimitationNote}";
        AuthVerified = check.Authorized;

        Companies.Clear();
        foreach (var c in check.Companies) Companies.Add(c);
        if (check.Companies.Count > 0)
        {
            SelectedCompany = check.Companies.FirstOrDefault(c => c.TallyCompanyGuid == _settings.SelectedCompanyGuid)
                              ?? check.Companies[0];
            var years = TallyXmlClient.DiscoverFinancialYears(SelectedCompany.BooksFrom);
            HistoricalFyRange = years.Count > 0 ? $"{years[0].Label} – {years[^1].Label}" : "—";
        }
        AddLog(check.Authorized ? "INFO" : "WARN", check.Message);
    }

    public void StartSync()
    {
        if (!IsDeviceActivated) return;
        SaveSettings();
        _syncEngine.StartBackgroundSync();
        IsSyncRunning = true;
        SelectedTabIndex = 1;
    }

    public async Task StopSyncAsync()
    {
        await _syncEngine.StopBackgroundSyncAsync();
        IsSyncRunning = false;
    }

    public async Task RunManualSyncAsync(bool fullHistorical)
    {
        if (!IsDeviceActivated) return;
        SelectedTabIndex = 1;
        await _syncEngine.RunSingleCycleAsync(forceFullHistorical: fullHistorical);
    }

    private void SaveSettings()
    {
        _settings.ServerUrl = ServerUrl.Trim().TrimEnd('/');
        _settings.DeviceName = DeviceName.Trim();
        _settings.TallyExecutablePath = TallyExecutablePath.Trim();
        _settings.TallyPort = Math.Clamp(TallyPort, 1, 65535);
        _settings.SyncIntervalSeconds = Math.Clamp(SyncIntervalSeconds, 10, 3600);
        _settings.SyncAllHistoricalFinancialYears = SyncAllHistorical;
        _settings.StartWithWindows = StartWithWindows;
        _settingsRepo.Save(_settings);

        ApplyWindowsStartupRegistry(StartWithWindows);
        AddLog("INFO", "Settings saved securely.");
    }

    private static void ApplyWindowsStartupRegistry(bool enable)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunRegistryKey, writable: true);
            if (key == null) return;
            if (enable)
            {
                var exePath = Environment.ProcessPath;
                if (!string.IsNullOrWhiteSpace(exePath))
                {
                    key.SetValue(RunValueName, $"\"{exePath}\" --tray");
                }
            }
            else
            {
                key.DeleteValue(RunValueName, throwOnMissingValue: false);
            }
        }
        catch { }
    }

    private async Task CheckUpdatesAsync()
    {
        UpdateMessage = "Checking release manifest over HTTPS...";
        var res = await _updater.CheckAsync(ServerUrl, SyncEngine.ConnectorVersion, _settingsRepo.GetStagingBypassSecret(_settings));
        _pendingUpdate = res.Manifest;
        UpdateMessage = res.Message;
        AddLog("INFO", res.Message);
    }

    private async Task DownloadAndInstallUpdateAsync()
    {
        if (_pendingUpdate == null)
        {
            await CheckUpdatesAsync();
            if (_pendingUpdate == null) return;
        }
        UpdateMessage = $"Downloading v{_pendingUpdate.LatestVersion} and verifying SHA-256 + Authenticode signature...";
        var dl = await _updater.DownloadAndVerifyAsync(ServerUrl, _pendingUpdate);
        UpdateMessage = dl.Message;
        AddLog(dl.Success ? "INFO" : "ERROR", dl.Message);

        if (!dl.Success) return;

        var proceed = dl.SignatureTrusted ||
            System.Windows.MessageBox.Show(
                $"{dl.Message}\n\nDo you still want to launch this installer manually?",
                "Connector Update Verification",
                MessageBoxButton.YesNo,
                MessageBoxImage.Warning) == MessageBoxResult.Yes;

        if (proceed && _updater.TryLaunchInstaller(dl.InstallerPath, silentUnattended: dl.SignatureTrusted, out var launchMsg))
        {
            AddLog("INFO", launchMsg);
            System.Windows.Application.Current.Shutdown();
        }
    }

    private void ExportDiagnostics()
    {
        var json = DiagnosticReportBuilder.BuildRedactedJson(_settings, _syncEngine.CurrentStatus, ActivityLogs);
        var dialog = new Microsoft.Win32.SaveFileDialog
        {
            FileName = $"depaul-tally-diagnostics-{DateTime.Now:yyyyMMdd-HHmm}.json",
            Filter = "JSON Report (*.json)|*.json"
        };
        if (dialog.ShowDialog() == true)
        {
            File.WriteAllText(dialog.FileName, json);
            AddLog("INFO", $"Exported redacted diagnostic report: {Path.GetFileName(dialog.FileName)}");
        }
    }

    private async Task UploadDiagnosticsAsync()
    {
        var token = _settingsRepo.GetAccessToken(_settings);
        if (string.IsNullOrEmpty(token))
        {
            AddLog("WARN", "Activate device before uploading diagnostics.");
            return;
        }
        var json = DiagnosticReportBuilder.BuildRedactedJson(_settings, _syncEngine.CurrentStatus, ActivityLogs);
        var wrapped = $"{{\"connectorVersion\":\"{SyncEngine.ConnectorVersion}\",\"tallyAppName\":\"{SelectedInstallation?.DisplayName ?? "TallyPrime"}\",\"osVersion\":\"{Environment.OSVersion.VersionString}\",\"report\":{json}}}";
        var res = await _backend.UploadDiagnosticsAsync(ServerUrl, token, wrapped, _settingsRepo.GetStagingBypassSecret(_settings));
        AddLog(res.Success ? "INFO" : "ERROR", res.Success ? "Uploaded redacted diagnostic report to admin portal." : res.Error);
    }

    private async Task ResetDeviceAsync()
    {
        if (System.Windows.MessageBox.Show(
                "Disconnect this computer from the school website? Your local SQLite offline queue will be preserved.",
                "Disconnect Device",
                MessageBoxButton.YesNo,
                MessageBoxImage.Question) != MessageBoxResult.Yes)
        {
            return;
        }
        await StopSyncAsync();
        _settings.DeviceId = "";
        _settingsRepo.SetAccessToken(_settings, "", null);
        IsDeviceActivated = false;
        AuthVerified = false;
        StatusBadge = "Activation Required";
        StatusDetail = "Device disconnected. Enter a new activation code to re-pair.";
        SelectedTabIndex = 0;
        AddLog("INFO", "Device token cleared locally.");
    }

    private void OnSyncStatusChanged(SyncStatusSnapshot snap)
    {
        System.Windows.Application.Current?.Dispatcher.Invoke(() =>
        {
            StatusBadge = snap.StatusLabel;
            StatusDetail = snap.DetailMessage;
            ActiveCompanyName = string.IsNullOrWhiteSpace(snap.ActiveCompanyName) ? ActiveCompanyName : snap.ActiveCompanyName;
            HistoricalFyRange = string.IsNullOrWhiteSpace(snap.HistoricalFyRange) ? HistoricalFyRange : snap.HistoricalFyRange;
            CurrentActivity = snap.CurrentActivity;
            TotalSyncedRecords = snap.TotalSyncedRecords;
            PendingQueueCount = snap.PendingQueueCount;
            FailedQueueCount = snap.FailedQueueCount;
            HistoricalProgress = snap.HistoricalProgressPercent;
            IsSyncRunning = snap.IsSyncRunning;
            AuthVerified = snap.AuthVerified;
            LastSyncLabel = snap.LastSuccessfulSyncAt?.ToLocalTime().ToString("dd MMM yyyy, hh:mm tt") ?? "Never";
        });
    }

    private void OnSyncLogAdded(ActivityLogEntry entry) => AddLog(entry.Level, entry.Message);

    private void AddLog(string level, string message)
    {
        void Append()
        {
            ActivityLogs.Insert(0, new ActivityLogEntry
            {
                Timestamp = DateTimeOffset.Now,
                Level = level,
                Message = LogRedactor.Redact(message)
            });
            while (ActivityLogs.Count > 200) ActivityLogs.RemoveAt(ActivityLogs.Count - 1);
        }

        if (System.Windows.Application.Current?.Dispatcher.CheckAccess() == true)
            Append();
        else
            System.Windows.Application.Current?.Dispatcher.BeginInvoke(Append);
    }

    public void Dispose()
    {
        _syncEngine.Dispose();
        _queue.Dispose();
        _backend.Dispose();
        _tally.Dispose();
    }
}
