using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Windows;
using DePaulTallyConnector.App.ViewModels;
using DePaulTallyConnector.Core.Security;
using WinForms = System.Windows.Forms;

namespace DePaulTallyConnector.App;

public partial class App : System.Windows.Application
{
    private const string MutexName = @"Local\DePaulSchoolTallyConnectorSingleInstance";
    private const string PipeName = "DePaulSchoolTallyConnectorPipe";

    private Mutex? _singleInstanceMutex;
    private WinForms.NotifyIcon? _trayIcon;
    private MainWindow? _mainWindow;
    private MainViewModel? _viewModel;
    private CancellationTokenSource? _pipeCts;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        var uriArg = e.Args.FirstOrDefault(a => a.StartsWith($"{ProtocolUriParser.Scheme}://", StringComparison.OrdinalIgnoreCase));
        var startInTray = e.Args.Any(a => string.Equals(a, "--tray", StringComparison.OrdinalIgnoreCase));

        _singleInstanceMutex = new Mutex(true, MutexName, out var isFirstInstance);
        if (!isFirstInstance)
        {
            // Forward custom URI request (validated on receiver side!) to running instance
            SendToRunningInstance(uriArg ?? $"{ProtocolUriParser.Scheme}://open");
            Shutdown();
            return;
        }

        _viewModel = new MainViewModel();
        _mainWindow = new MainWindow { DataContext = _viewModel };

        SetupSystemTray();
        StartPipeListener();

        if (!string.IsNullOrWhiteSpace(uriArg))
        {
            var parsed = ProtocolUriParser.Parse(uriArg);
            _viewModel.ApplyProtocolRequest(parsed);
        }

        if (!startInTray || !string.IsNullOrWhiteSpace(uriArg))
        {
            _mainWindow.Show();
        }
    }

    private void SetupSystemTray()
    {
        var menu = new WinForms.ContextMenuStrip();
        menu.Items.Add("Open Connector", null, (_, _) => Dispatcher.Invoke(ShowWindow));
        menu.Items.Add("Sync Now", null, (_, _) => Dispatcher.Invoke(() => _ = _viewModel?.RunManualSyncAsync(false)));
        menu.Items.Add("Start Auto Sync", null, (_, _) => Dispatcher.Invoke(() => _viewModel?.StartSync()));
        menu.Items.Add("Stop Sync", null, (_, _) => Dispatcher.Invoke(() => _ = _viewModel?.StopSyncAsync()));
        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add("Exit", null, (_, _) => Dispatcher.Invoke(ExitApplication));

        _trayIcon = new WinForms.NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = "De-Paul School TallyPrime Connector",
            Visible = true,
            ContextMenuStrip = menu
        };
        _trayIcon.DoubleClick += (_, _) => Dispatcher.Invoke(ShowWindow);
    }

    private void StartPipeListener()
    {
        _pipeCts = new CancellationTokenSource();
        var ct = _pipeCts.Token;
        Task.Run(async () =>
        {
            while (!ct.IsCancellationRequested)
            {
                try
                {
                    await using var server = new NamedPipeServerStream(
                        PipeName,
                        PipeDirection.In,
                        1,
                        PipeTransmissionMode.Byte,
                        PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
                    await server.WaitForConnectionAsync(ct);
                    using var reader = new StreamReader(server);
                    var raw = await reader.ReadLineAsync(ct);
                    if (!string.IsNullOrWhiteSpace(raw))
                    {
                        var parsed = ProtocolUriParser.Parse(raw);
                        Dispatcher.Invoke(() =>
                        {
                            _viewModel?.ApplyProtocolRequest(parsed);
                            ShowWindow();
                        });
                    }
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch
                {
                    await Task.Delay(250, ct);
                }
            }
        }, ct);
    }

    private static void SendToRunningInstance(string uri)
    {
        try
        {
            using var client = new NamedPipeClientStream(".", PipeName, PipeDirection.Out, PipeOptions.CurrentUserOnly);
            client.Connect(2000);
            using var writer = new StreamWriter(client) { AutoFlush = true };
            writer.WriteLine(uri);
        }
        catch { }
    }

    private void ShowWindow()
    {
        if (_mainWindow == null) return;
        _mainWindow.Show();
        if (_mainWindow.WindowState == WindowState.Minimized)
        {
            _mainWindow.WindowState = WindowState.Normal;
        }
        _mainWindow.Activate();
    }

    private void ExitApplication()
    {
        _pipeCts?.Cancel();
        if (_mainWindow != null) _mainWindow.AllowExit = true;
        _trayIcon?.Dispose();
        _viewModel?.Dispose();
        _singleInstanceMutex?.ReleaseMutex();
        _singleInstanceMutex?.Dispose();
        Shutdown();
    }
}
