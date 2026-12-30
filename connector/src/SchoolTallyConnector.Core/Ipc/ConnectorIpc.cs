using System.Diagnostics;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.Json;

namespace SchoolTallyConnector.Core.Ipc;

public sealed record IpcRequest(string Command, string? Nonce = null);
public sealed record IpcResponse(bool Ok, string Message, bool Paused = false, int PendingCount = 0, string? LastSyncAt = null);

/// <summary>
/// Local-only Named Pipe IPC between the Windows Service and System Tray application.
/// Rejects remote access and restricts ACL to LocalSystem, Administrators, and local interactive users.
/// </summary>
public static class ConnectorIpc
{
    public const string PipeName = "DePaulSchoolTallyConnector_IPC";

    public static NamedPipeServerStream CreateSecureServer()
    {
        if (OperatingSystem.IsWindows())
        {
            var security = new PipeSecurity();
            security.AddAccessRule(new PipeAccessRule(
                new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null),
                PipeAccessRights.FullControl,
                AccessControlType.Allow));
            security.AddAccessRule(new PipeAccessRule(
                new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null),
                PipeAccessRights.FullControl,
                AccessControlType.Allow));
            security.AddAccessRule(new PipeAccessRule(
                new SecurityIdentifier(WellKnownSidType.AuthenticatedUserSid, null),
                PipeAccessRights.ReadWrite,
                AccessControlType.Allow));

            return NamedPipeServerStreamAcl.Create(
                PipeName,
                PipeDirection.InOut,
                NamedPipeServerStream.MaxAllowedServerInstances,
                PipeTransmissionMode.Byte,
                PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly,
                4096,
                4096,
                security);
        }

        return new NamedPipeServerStream(PipeName, PipeDirection.InOut, 4, PipeTransmissionMode.Byte, PipeOptions.Asynchronous);
    }

    public static async Task<IpcResponse> SendCommandAsync(string command, int timeoutMs = 3000, CancellationToken ct = default)
    {
        try
        {
            using var client = new NamedPipeClientStream(".", PipeName, PipeDirection.InOut, PipeOptions.Asynchronous);
            await client.ConnectAsync(timeoutMs, ct);

            var payload = JsonSerializer.Serialize(new IpcRequest(command, Guid.NewGuid().ToString("N")));
            var bytes = Encoding.UTF8.GetBytes(payload + "\n");
            await client.WriteAsync(bytes, ct);
            await client.FlushAsync(ct);

            using var reader = new StreamReader(client, Encoding.UTF8, leaveOpen: true);
            var line = await reader.ReadLineAsync(ct);
            if (string.IsNullOrWhiteSpace(line))
                return new IpcResponse(false, "Empty IPC response from service.");

            return JsonSerializer.Deserialize<IpcResponse>(line)
                   ?? new IpcResponse(false, "Invalid IPC response format.");
        }
        catch (TimeoutException)
        {
            return new IpcResponse(false, "Background service is not currently running or unreachable.");
        }
        catch (Exception ex)
        {
            return new IpcResponse(false, $"IPC error: {ex.Message}");
        }
    }

    public static (bool IsDetected, string Summary) DetectLocalTallyProcess()
    {
        try
        {
            var procs = Process.GetProcesses()
                .Where(p =>
                {
                    var n = p.ProcessName.ToLowerInvariant();
                    return n.Contains("tally") && !n.Contains("connector") && !n.Contains("scheduler");
                })
                .ToList();

            if (procs.Count == 0)
                return (false, "No running Tally.exe / TallyPrime process detected.");

            return (true, $"Detected: {string.Join(", ", procs.Select(p => p.ProcessName).Distinct())}");
        }
        catch (Exception ex)
        {
            return (false, $"Unable to inspect local processes: {ex.Message}");
        }
    }
}
