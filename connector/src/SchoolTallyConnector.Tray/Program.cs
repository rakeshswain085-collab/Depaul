using SchoolTallyConnector.Core.Ipc;
using SchoolTallyConnector.Core.Models;
using SchoolTallyConnector.Core.Security;
using SchoolTallyConnector.Core.Sync;
using SchoolTallyConnector.Core.Tally;

namespace SchoolTallyConnector.Tray;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new TrayAppContext());
    }
}

public sealed class TrayAppContext : ApplicationContext
{
    private readonly NotifyIcon _trayIcon;
    private readonly SyncEngine _engine = new();
    private ConnectorConfig _config = SecretStore.LoadConfig();

    public TrayAppContext()
    {
        var menu = new ContextMenuStrip();
        menu.Items.Add($"De-Paul Tally Connector v{ConnectorVersionInfo.CurrentVersion}").Enabled = false;
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Setup & Activation Wizard", null, (_, _) => ShowSetupForm());
        menu.Items.Add("Service Status", null, async (_, _) => await ShowStatusAsync());
        menu.Items.Add("Sync Now", null, async (_, _) => await ManualSyncAsync());
        menu.Items.Add("Pause Synchronization", null, async (_, _) => await SetPauseAsync(true));
        menu.Items.Add("Resume Synchronization", null, async (_, _) => await SetPauseAsync(false));
        menu.Items.Add("Open Diagnostic Logs", null, (_, _) => OpenLogs());
        menu.Items.Add("Deregister Device", null, (_, _) => Deregister());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Exit Tray App", null, (_, _) => ExitThread());

        _trayIcon = new NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = "De-Paul School Tally Connector",
            ContextMenuStrip = menu,
            Visible = true
        };
        _trayIcon.DoubleClick += (_, _) => ShowSetupForm();

        if (string.IsNullOrEmpty(_config.ProtectedAccessToken))
        {
            ShowSetupForm();
        }
    }

    private void ShowSetupForm()
    {
        using var form = new SetupWizardForm(_config, _engine);
        form.ShowDialog();
        _config = SecretStore.LoadConfig();
    }

    private async Task ShowStatusAsync()
    {
        var ipc = await ConnectorIpc.SendCommandAsync("STATUS");
        var tally = ConnectorIpc.DetectLocalTallyProcess();
        var msg = ipc.Ok
            ? $"Service: Running\nPaused: {ipc.Paused}\nPending Offline Queue: {ipc.PendingCount}\nLast Sync: {ipc.LastSyncAt ?? "Never"}\nTally Process: {tally.Summary}"
            : $"Service: {ipc.Message}\nTally Process: {tally.Summary}";
        MessageBox.Show(msg, "De-Paul Tally Connector Status", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    private async Task ManualSyncAsync()
    {
        var ipc = await ConnectorIpc.SendCommandAsync("SYNC_NOW");
        if (ipc.Ok)
        {
            _trayIcon.ShowBalloonTip(2500, "Tally Connector", "Sync cycle triggered on Windows Service.", ToolTipIcon.Info);
            return;
        }
        _config = SecretStore.LoadConfig();
        await _engine.RunSyncCycleAsync(_config);
        _trayIcon.ShowBalloonTip(2500, "Tally Connector", "Manual sync completed directly (service unavailable).", ToolTipIcon.Info);
    }

    private async Task SetPauseAsync(bool pause)
    {
        var ipc = await ConnectorIpc.SendCommandAsync(pause ? "PAUSE" : "RESUME");
        if (!ipc.Ok)
        {
            _config.IsPaused = pause;
            SecretStore.SaveConfig(_config);
        }
        _trayIcon.ShowBalloonTip(2000, "Tally Connector", pause ? "Synchronization paused." : "Synchronization resumed.", ToolTipIcon.Info);
    }

    private static void OpenLogs()
    {
        SecretStore.EnsureDirectories();
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo
        {
            FileName = SecretStore.LogDir,
            UseShellExecute = true
        });
    }

    private void Deregister()
    {
        if (MessageBox.Show("Disconnect and clear local connector credentials?", "Confirm Deregister", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes)
            return;
        _config.ProtectedAccessToken = "";
        _config.DeviceId = "";
        SecretStore.SaveConfig(_config);
        _trayIcon.ShowBalloonTip(2500, "Tally Connector", "Device credentials cleared locally.", ToolTipIcon.Warning);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _trayIcon.Dispose();
        base.Dispose(disposing);
    }
}

public sealed class SetupWizardForm : Form
{
    private readonly TextBox _serverBox = new() { Dock = DockStyle.Fill };
    private readonly NumericUpDown _portBox = new() { Minimum = 1, Maximum = 65535, Value = 9000, Width = 110 };
    private readonly ComboBox _companyBox = new() { Dock = DockStyle.Fill, DropDownStyle = ComboBoxStyle.DropDownList };
    private readonly ComboBox _fyBox = new() { Dock = DockStyle.Fill, DropDownStyle = ComboBoxStyle.DropDownList };
    private readonly TextBox _codeBox = new() { Dock = DockStyle.Fill, PlaceholderText = "XXXX-XXXX-XXXX-XXXX" };
    private readonly Label _tallyDetectLabel = new() { Dock = DockStyle.Fill, AutoSize = true, ForeColor = Color.FromArgb(30, 64, 175) };
    private readonly Label _statusLabel = new() { Dock = DockStyle.Fill, AutoSize = true };
    private readonly List<CompanyInfo> _companies = [];

    public SetupWizardForm(ConnectorConfig config, SyncEngine engine)
    {
        Text = $"De-Paul Senior Secondary School — Tally Connector Setup v{ConnectorVersionInfo.CurrentVersion}";
        Width = 600;
        Height = 460;
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        BackColor = Color.White;

        _serverBox.Text = config.ServerBaseUrl;
        _portBox.Value = Math.Clamp(config.TallyPort, 1, 65535);

        var curYear = DateTime.Now.Month >= 4 ? DateTime.Now.Year : DateTime.Now.Year - 1;
        _fyBox.Items.AddRange([$"FY {curYear}-{(curYear + 1) % 100:00}", $"FY {curYear - 1}-{curYear % 100:00}"]);
        _fyBox.SelectedIndex = 0;

        var detect = ConnectorIpc.DetectLocalTallyProcess();
        _tallyDetectLabel.Text = detect.Summary;

        var header = new Panel { Dock = DockStyle.Top, Height = 64, BackColor = Color.FromArgb(15, 23, 42), Padding = new Padding(16, 12, 16, 12) };
        header.Controls.Add(new Label
        {
            Text = "De-Paul School Tally ERP 9 / TallyPrime Connector",
            ForeColor = Color.FromArgb(251, 191, 36),
            Font = new Font("Segoe UI", 12, FontStyle.Bold),
            AutoSize = true,
            Location = new Point(16, 10)
        });
        header.Controls.Add(new Label
        {
            Text = "Secure outbound HTTPS sync • Port 9000 stays strictly local • DPAPI encrypted credentials",
            ForeColor = Color.FromArgb(203, 213, 225),
            Font = new Font("Segoe UI", 8.5f),
            AutoSize = true,
            Location = new Point(16, 36)
        });

        var grid = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(18), ColumnCount = 2, RowCount = 9 };
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 165));
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));

        grid.Controls.Add(new Label { Text = "1. Tally Detection:", TextAlign = ContentAlignment.MiddleLeft }, 0, 0);
        grid.Controls.Add(_tallyDetectLabel, 1, 0);

        grid.Controls.Add(new Label { Text = "2. School Server URL:", TextAlign = ContentAlignment.MiddleLeft }, 0, 1);
        grid.Controls.Add(_serverBox, 1, 1);

        grid.Controls.Add(new Label { Text = "3. Tally Port (default 9000):", TextAlign = ContentAlignment.MiddleLeft }, 0, 2);
        grid.Controls.Add(_portBox, 1, 2);

        var testBtn = new Button { Text = "Test Connection & Load Companies", AutoSize = true };
        testBtn.Click += async (_, _) =>
        {
            _statusLabel.Text = "Checking local Tally HTTP interface on 127.0.0.1...";
            var client = new TallyXmlClient((int)_portBox.Value);
            var running = await client.IsRunningAsync();
            if (!running)
            {
                _statusLabel.Text = $"Unable to reach Tally on port {_portBox.Value}. Open Tally and enable XML/ODBC Client/Server on port {_portBox.Value}.";
                return;
            }
            _companies.Clear();
            _companies.AddRange(await client.GetCompaniesAsync());
            _companyBox.Items.Clear();
            foreach (var c in _companies) _companyBox.Items.Add(c.TallyCompanyName);
            if (_companyBox.Items.Count > 0) _companyBox.SelectedIndex = 0;
            _statusLabel.Text = _companies.Count > 0
                ? $"Connected! Loaded {_companies.Count} company(ies)."
                : "Tally responded, but no company is currently open in Tally.";
        };
        grid.Controls.Add(testBtn, 1, 3);

        grid.Controls.Add(new Label { Text = "4. Select School Company:", TextAlign = ContentAlignment.MiddleLeft }, 0, 4);
        grid.Controls.Add(_companyBox, 1, 4);

        grid.Controls.Add(new Label { Text = "5. Financial Year:", TextAlign = ContentAlignment.MiddleLeft }, 0, 5);
        grid.Controls.Add(_fyBox, 1, 5);

        grid.Controls.Add(new Label { Text = "6. Activation Code:", TextAlign = ContentAlignment.MiddleLeft }, 0, 6);
        grid.Controls.Add(_codeBox, 1, 6);

        var activateBtn = new Button
        {
            Text = "Activate & Run Initial Sync",
            AutoSize = true,
            BackColor = Color.FromArgb(245, 158, 11),
            FlatStyle = FlatStyle.Flat,
            Font = new Font("Segoe UI", 9, FontStyle.Bold)
        };
        activateBtn.Click += async (_, _) =>
        {
            if (string.IsNullOrWhiteSpace(_codeBox.Text))
            {
                _statusLabel.Text = "Please enter the 15-minute activation code generated from the website.";
                return;
            }
            config.ServerBaseUrl = _serverBox.Text.Trim();
            config.TallyPort = (int)_portBox.Value;
            if (_companyBox.SelectedIndex >= 0 && _companyBox.SelectedIndex < _companies.Count)
            {
                config.SelectedCompanyName = _companies[_companyBox.SelectedIndex].TallyCompanyName;
                config.SelectedCompanyGuid = _companies[_companyBox.SelectedIndex].TallyCompanyGuid;
            }
            _statusLabel.Text = "Activating device with school server...";
            var res = await engine.ActivateAsync(config, _codeBox.Text);
            if (!res.Success)
            {
                _statusLabel.Text = res.Error ?? "Activation failed. Check internet connection and activation code.";
                return;
            }
            _statusLabel.Text = "Activated! Running initial synchronization...";
            await engine.RunSyncCycleAsync(config);
            _statusLabel.Text = "Setup complete! Background synchronization is active.";
        };
        grid.Controls.Add(activateBtn, 1, 7);
        grid.Controls.Add(_statusLabel, 1, 8);

        Controls.Add(grid);
        Controls.Add(header);
    }
}
