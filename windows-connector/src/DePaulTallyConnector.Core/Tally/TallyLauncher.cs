using System.Diagnostics;

namespace DePaulTallyConnector.Core.Tally;

/// <summary>
/// Launches the school's existing TallyPrime / Tally.ERP 9 executable cleanly.
/// Never passes, captures, injects, or stores Tally usernames or passwords.
/// </summary>
public static class TallyLauncher
{
    public static (bool Success, string Message) LaunchExistingTally(string executablePath, bool deviceActivated)
    {
        if (!deviceActivated)
        {
            return (false, "Activate this computer with the school website activation code before launching TallyPrime.");
        }

        if (string.IsNullOrWhiteSpace(executablePath) || !File.Exists(executablePath))
        {
            return (false, "TallyPrime executable not found. Use 'Browse...' or 'Scan PC' to locate tally.exe.");
        }

        var fileName = Path.GetFileName(executablePath);
        if (!fileName.Contains("tally", StringComparison.OrdinalIgnoreCase) ||
            !fileName.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            return (false, "Selected file does not appear to be a valid Tally executable.");
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = executablePath,
                WorkingDirectory = Path.GetDirectoryName(executablePath) ?? "",
                UseShellExecute = true
            };
            Process.Start(psi);
            return (true, "Launched TallyPrime. Please enter your TallyPrime username and password directly inside TallyPrime.");
        }
        catch (Exception ex)
        {
            return (false, $"Unable to launch TallyPrime: {ex.Message}");
        }
    }
}
