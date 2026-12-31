using System.Text;
using DePaulTallyConnector.Core.Diagnostics;
using DePaulTallyConnector.Core.Models;
using DePaulTallyConnector.Core.Security;
using DePaulTallyConnector.Core.Storage;
using DePaulTallyConnector.Core.Tally;
using DePaulTallyConnector.Core.Updates;
using Microsoft.Data.Sqlite;
using Xunit;

namespace DePaulTallyConnector.Tests;

public sealed class ConnectorTests
{
    private sealed class TestProtector : ISecretProtector
    {
        public string Protect(string plaintext) => Convert.ToBase64String(Encoding.UTF8.GetBytes("ENC:" + plaintext));
        public string Unprotect(string protectedBase64)
        {
            var raw = Encoding.UTF8.GetString(Convert.FromBase64String(protectedBase64));
            return raw.StartsWith("ENC:") ? raw[4..] : raw;
        }
    }

    [Theory]
    [InlineData("depaul-tally://activate?server=https%3A%2F%2Fdepaul.school", true, "activate", "https://depaul.school")]
    [InlineData("depaul-tally://activate?server=http%3A%2F%2Flocalhost%3A3000", true, "activate", "http://localhost:3000")]
    [InlineData("depaul-tally://activate?server=http%3A%2F%2Fevil.example.com", false, "activate", null)]
    [InlineData("depaul-tally://activate?server=https%3A%2F%2Fdepaul.school&code=ABCD-EFGH-IJKL-MNOP", false, "activate", null)]
    [InlineData("depaul-tally://activate?token=secret123", false, "activate", null)]
    [InlineData("javascript://alert(1)", false, "", null)]
    public void ProtocolUriParser_ValidatesStrictly(string uri, bool expectedValid, string expectedAction, string? expectedServer)
    {
        var parsed = ProtocolUriParser.Parse(uri);
        Assert.Equal(expectedValid, parsed.IsValid);
        if (expectedValid)
        {
            Assert.Equal(expectedAction, parsed.Action);
            Assert.Equal(expectedServer, parsed.ServerUrl);
        }
    }

    [Fact]
    public void TallyXmlClient_DiscoversHistoricalFinancialYearsFrom2010To2026()
    {
        var years = TallyXmlClient.DiscoverFinancialYears("2010-04-01", new DateOnly(2026, 12, 31));
        Assert.Equal(17, years.Count); // FY 2010-11 .. FY 2026-27
        Assert.Equal("FY 2010-11", years[0].Label);
        Assert.True(years[0].IsHistorical);
        Assert.Equal("FY 2026-27", years[^1].Label);
        Assert.True(years[^1].IsCurrent);
    }

    [Fact]
    public void TallyXmlClient_BlocksXxeInjection()
    {
        const string xxe = """
            <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
            <ENVELOPE><BODY>&xxe;</BODY></ENVELOPE>
            """;
        Assert.ThrowsAny<System.Xml.XmlException>(() => TallyXmlClient.LoadSafeXml(xxe));
    }

    [Fact]
    public void TallyXmlClient_ParsesCompaniesLedgersAndCancelledVouchers()
    {
        const string companyXml = """
            <ENVELOPE>
              <COMPANY>
                <NAME>De-Paul Senior Secondary School</NAME>
                <GUID>comp-guid-101</GUID>
                <BOOKSFROM>20180401</BOOKSFROM>
                <STARTINGFROM>20260401</STARTINGFROM>
                <VERSION>TallyPrime Edit Log Release 4.1</VERSION>
                <CURRENCYNAME>₹</CURRENCYNAME>
              </COMPANY>
            </ENVELOPE>
            """;
        var companies = TallyXmlClient.ParseCompaniesXml(companyXml);
        Assert.Single(companies);
        Assert.Equal("comp-guid-101", companies[0].TallyCompanyGuid);
        Assert.Equal("2018-04-01", companies[0].BooksFrom);
        Assert.Equal("INR", companies[0].CurrencyCode);
        Assert.Equal("tally_prime_edit_log", companies[0].SourceSystem);

        const string voucherXml = """
            <ENVELOPE>
              <VOUCHER VCHTYPE="Receipt">
                <GUID>vch-1</GUID>
                <ALTERID>42</ALTERID>
                <DATE>20261231</DATE>
                <VOUCHERNUMBER>RCPT-001</VOUCHERNUMBER>
                <ISCANCELLED>Yes</ISCANCELLED>
                <ALLLEDGERENTRIES.LIST>
                  <LEDGERNAME>Cash</LEDGERNAME>
                  <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
                  <AMOUNT>-5000.00</AMOUNT>
                </ALLLEDGERENTRIES.LIST>
                <ALLLEDGERENTRIES.LIST>
                  <LEDGERNAME>Tuition Fee</LEDGERNAME>
                  <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
                  <AMOUNT>5000.00</AMOUNT>
                </ALLLEDGERENTRIES.LIST>
              </VOUCHER>
            </ENVELOPE>
            """;
        var vouchers = TallyXmlClient.ParseVouchersXml(voucherXml);
        Assert.Single(vouchers);
        Assert.True(vouchers[0].IsCancelled);
        Assert.Equal(42, vouchers[0].TallyAlterId);
        Assert.Equal(2, vouchers[0].Entries.Count);
        Assert.Equal(5000.00m, vouchers[0].Entries[0].Amount);
        Assert.Equal("debit", vouchers[0].Entries[0].EntryType);
        Assert.Equal("credit", vouchers[0].Entries[1].EntryType);
    }

    [Fact]
    public void TallyXmlClient_DetectsUnauthorizedResponse()
    {
        var blocked = TallyXmlClient.LooksLikeUnauthorizedOrBlocked("<RESPONSE>Permission Denied for Company</RESPONSE>", out var msg);
        Assert.True(blocked);
        Assert.Contains("denied", msg, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void TallyLauncher_BlocksLaunchWhenDeviceNotActivated()
    {
        var (ok, msg) = TallyLauncher.LaunchExistingTally(@"C:\Program Files\TallyPrime\tally.exe", deviceActivated: false);
        Assert.False(ok);
        Assert.Contains("Activate", msg, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task OfflineQueueStore_PersistsDeduplicatesAndTracksCheckpoints()
    {
        var tempDir = Path.Combine(Path.GetTempPath(), $"depaul_qtest_{Guid.NewGuid():N}");
        var dbPath = Path.Combine(tempDir, "queue.db");
        try
        {
            using (var store = new OfflineQueueStore(dbPath, new TestProtector()))
            {
                var payload = new SyncBatchPayload { JobType = "incremental_sync" };
                Assert.True(await store.EnqueueAsync("key-1", payload));
                Assert.False(await store.EnqueueAsync("key-1", payload)); // Idempotent dedupe
                await store.SaveCheckpointAsync("vouchers:c1", 105, "2026-12-31");
            }

            // Re-open to verify restart durability
            using (var store2 = new OfflineQueueStore(dbPath, new TestProtector()))
            {
                var (pending, failed) = await store2.GetCountsAsync();
                Assert.Equal(1, pending);
                Assert.Equal(0, failed);

                var (alterId, vchDate) = await store2.GetCheckpointAsync("vouchers:c1");
                Assert.Equal(105, alterId);
                Assert.Equal("2026-12-31", vchDate);

                var due = await store2.GetDueItemsAsync(5);
                Assert.Single(due);
                await store2.MarkFailedWithBackoffAsync(due[0].Id, 1, "Bearer secret_token_1234567890");
                var (_, failedAfter) = await store2.GetCountsAsync();
                Assert.Equal(1, failedAfter);

                await store2.MarkSucceededAsync(due[0].Id);
                var (pendingEnd, _) = await store2.GetCountsAsync();
                Assert.Equal(0, pendingEnd);
            }
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            if (Directory.Exists(tempDir)) Directory.Delete(tempDir, true);
        }
    }

    [Fact]
    public void LogRedactor_And_DiagnosticBuilder_StripAllSecrets()
    {
        var settings = new ConnectorSettings
        {
            ServerUrl = "https://depaul.school",
            ProtectedAccessToken = "opaque-protected-token"
        };
        var logs = new[]
        {
            new ActivityLogEntry { Level = "INFO", Message = "Used code ABCD-EFGH-IJKL-MNOP with Bearer superSecretTokenValue12345" }
        };
        var report = DiagnosticReportBuilder.BuildRedactedJson(settings, new SyncStatusSnapshot(), logs);
        Assert.DoesNotContain("ABCD-EFGH-IJKL-MNOP", report);
        Assert.DoesNotContain("superSecretTokenValue12345", report);
        Assert.DoesNotContain("opaque-protected-token", report);
        Assert.Contains("REDACTED", report);
    }

    [Fact]
    public void AutoUpdateService_ComparesSemanticVersionsCorrectly()
    {
        Assert.True(AutoUpdateService.IsNewerVersion("2.1.0", "2.0.0"));
        Assert.True(AutoUpdateService.IsNewerVersion("v2.0.1-beta.1", "2.0.0"));
        Assert.False(AutoUpdateService.IsNewerVersion("2.0.0", "2.0.0"));
        Assert.False(AutoUpdateService.IsNewerVersion("1.9.9", "2.0.0"));
    }

    [Fact]
    public void IntegrityVerifier_VerifiesSha256()
    {
        var tmp = Path.GetTempFileName();
        try
        {
            File.WriteAllText(tmp, "depaul-tally-connector-test");
            var hash = IntegrityVerifier.ComputeSha256(tmp);
            Assert.True(IntegrityVerifier.VerifySha256(tmp, hash));
            Assert.False(IntegrityVerifier.VerifySha256(tmp, new string('0', 64)));
        }
        finally
        {
            if (File.Exists(tmp)) File.Delete(tmp);
        }
    }
}
