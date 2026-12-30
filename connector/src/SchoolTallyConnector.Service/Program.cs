using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using SchoolTallyConnector.Core.Ipc;
using SchoolTallyConnector.Core.Security;
using SchoolTallyConnector.Core.Storage;
using SchoolTallyConnector.Core.Sync;

var createdNew = false;
using var singleInstanceMutex = new Mutex(true, @"Global\DePaulSchoolTallyConnector_ServiceMutex", out createdNew);
if (!createdNew)
{
    SecretStore.WriteLog("warning", "Another instance of DePaulSchoolTallyConnector.Service is already running. Exiting.");
    return;
}

var builder = Host.CreateApplicationBuilder(args);
builder.Services.AddWindowsService(options =>
{
    options.ServiceName = "DePaulSchoolTallyConnector";
});
builder.Services.AddHostedService<TallySyncWorker>();
await builder.Build().RunAsync();

public sealed class TallySyncWorker : BackgroundService
{
    private readonly OfflineQueueStore _queue = new();
    private readonly SyncEngine _engine;
    private readonly SemaphoreSlim _syncLock = new(1, 1);

    public TallySyncWorker()
    {
        _engine = new SyncEngine(_queue);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        SecretStore.WriteLog("info", "De-Paul School Tally Connector background service started (single-instance lock acquired).");
        var ipcTask = RunIpcLoopAsync(stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            var config = SecretStore.LoadConfig();
            var delaySeconds = Math.Clamp(config.SyncIntervalSeconds, 10, 3600);
            await TriggerSyncSafeAsync(stoppingToken);

            try
            {
                await Task.Delay(TimeSpan.FromSeconds(delaySeconds), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }

        await ipcTask;
        SecretStore.WriteLog("info", "De-Paul School Tally Connector background service stopped.");
    }

    private async Task TriggerSyncSafeAsync(CancellationToken ct)
    {
        if (!await _syncLock.WaitAsync(0, ct)) return;
        try
        {
            var config = SecretStore.LoadConfig();
            await _engine.RunSyncCycleAsync(config, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { }
        catch (Exception ex)
        {
            SecretStore.WriteLog("error", $"Sync cycle error: {ex.Message}");
        }
        finally
        {
            _syncLock.Release();
        }
    }

    private async Task RunIpcLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                using var server = ConnectorIpc.CreateSecureServer();
                await server.WaitForConnectionAsync(ct);

                using var reader = new StreamReader(server, Encoding.UTF8, leaveOpen: true);
                var line = await reader.ReadLineAsync(ct);
                IpcResponse response;

                var req = string.IsNullOrWhiteSpace(line) ? null : JsonSerializer.Deserialize<IpcRequest>(line);
                var config = SecretStore.LoadConfig();

                switch (req?.Command?.ToUpperInvariant())
                {
                    case "STATUS":
                        response = new IpcResponse(true, "Service running", config.IsPaused, _queue.GetPendingCount(), config.LastSuccessfulSyncAt?.ToString("O"));
                        break;
                    case "PAUSE":
                        config.IsPaused = true;
                        SecretStore.SaveConfig(config);
                        response = new IpcResponse(true, "Synchronization paused.", true, _queue.GetPendingCount(), config.LastSuccessfulSyncAt?.ToString("O"));
                        break;
                    case "RESUME":
                        config.IsPaused = false;
                        SecretStore.SaveConfig(config);
                        response = new IpcResponse(true, "Synchronization resumed.", false, _queue.GetPendingCount(), config.LastSuccessfulSyncAt?.ToString("O"));
                        break;
                    case "SYNC_NOW":
                        _ = Task.Run(() => TriggerSyncSafeAsync(ct), ct);
                        response = new IpcResponse(true, "Manual synchronization triggered.", config.IsPaused, _queue.GetPendingCount(), config.LastSuccessfulSyncAt?.ToString("O"));
                        break;
                    default:
                        response = new IpcResponse(false, "Unknown IPC command.");
                        break;
                }

                var outBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(response) + "\n");
                await server.WriteAsync(outBytes, ct);
                await server.FlushAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                SecretStore.WriteLog("warning", $"IPC loop warning: {ex.Message}");
                try { await Task.Delay(500, ct); } catch { }
            }
        }
    }
}
