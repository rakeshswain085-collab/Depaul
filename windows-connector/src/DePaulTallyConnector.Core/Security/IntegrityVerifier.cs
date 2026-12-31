using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace DePaulTallyConnector.Core.Security;

public sealed record SignatureCheckResult(bool IsTrustedSigned, string Status, string Subject);

public static class IntegrityVerifier
{
    public static string ComputeSha256(string filePath)
    {
        using var stream = File.OpenRead(filePath);
        var hash = SHA256.HashData(stream);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    public static bool VerifySha256(string filePath, string expectedHex)
    {
        if (string.IsNullOrWhiteSpace(expectedHex) || !File.Exists(filePath)) return false;
        var actual = ComputeSha256(filePath);
        return CryptographicOperations.FixedTimeEquals(
            System.Text.Encoding.ASCII.GetBytes(actual),
            System.Text.Encoding.ASCII.GetBytes(expectedHex.Trim().ToLowerInvariant()));
    }

    /// <summary>
    /// Verifies Authenticode signature presence & chain validity on Windows.
    /// Unattended auto-updates are strictly blocked whenever this returns IsTrustedSigned = false.
    /// </summary>
    public static SignatureCheckResult VerifyAuthenticodeSignature(string filePath)
    {
        if (!File.Exists(filePath))
        {
            return new SignatureCheckResult(false, "file_missing", "");
        }
        try
        {
            using var cert2 = X509CertificateLoader.LoadCertificateFromFile(filePath);
            using var chain = new X509Chain
            {
                ChainPolicy =
                {
                    RevocationMode = X509RevocationMode.Online,
                    VerificationFlags = X509VerificationFlags.NoFlag
                }
            };
            var valid = chain.Build(cert2);
            return new SignatureCheckResult(
                valid,
                valid ? "signed" : "invalid_signature_chain",
                cert2.Subject);
        }
        catch (CryptographicException)
        {
            return new SignatureCheckResult(false, "unsigned", "");
        }
        catch (Exception ex)
        {
            return new SignatureCheckResult(false, $"verification_error:{ex.GetType().Name}", "");
        }
    }
}
