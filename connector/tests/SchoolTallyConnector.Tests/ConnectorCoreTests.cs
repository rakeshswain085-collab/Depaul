using System.Xml;
using SchoolTallyConnector.Core.Security;
using SchoolTallyConnector.Core.Storage;
using SchoolTallyConnector.Core.Tally;
using Xunit;

namespace SchoolTallyConnector.Tests;

public class ConnectorCoreTests
{
    [Fact]
    public void ParseXmlSafely_RejectsXxeDtd()
    {
        const string xxe = """<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><ENVELOPE>&xxe;</ENVELOPE>""";
        Assert.Throws<XmlException>(() => TallyXmlClient.ParseXmlSafely(xxe));
    }

    [Fact]
    public void ParseCompanies_ReadsValidTallyXml()
    {
        const string xml = """
            <ENVELOPE><BODY><DATA><COLLECTION>
              <COMPANY>
                <NAME>De-Paul School Aska</NAME>
                <GUID>abc-123-guid</GUID>
                <BOOKSFROM>20260401</BOOKSFROM>
                <STARTINGFROM>20260401</STARTINGFROM>
              </COMPANY>
            </COLLECTION></DATA></BODY></ENVELOPE>
            """;
        var companies = TallyXmlClient.ParseCompanies(xml);
        Assert.Single(companies);
        Assert.Equal("De-Paul School Aska", companies[0].TallyCompanyName);
        Assert.Equal("abc-123-guid", companies[0].TallyCompanyGuid);
        Assert.Equal("2026-04-01", companies[0].BooksFrom);
    }

    [Fact]
    public void ParseVouchers_ParsesEntriesAndFlags()
    {
        const string xml = """
            <ENVELOPE><BODY><DATA><COLLECTION>
              <VOUCHER>
                <GUID>v-guid-1</GUID>
                <ALTERID>42</ALTERID>
                <VOUCHERNUMBER>REC-001</VOUCHERNUMBER>
                <VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>
                <DATE>20261230</DATE>
                <ISCANCELLED>No</ISCANCELLED>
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
            </COLLECTION></DATA></BODY></ENVELOPE>
            """;
        var vouchers = TallyXmlClient.ParseVouchers(xml, "tally_prime", "Prime 5.0");
        Assert.Single(vouchers);
        Assert.Equal(42, vouchers[0].TallyAlterId);
        Assert.Equal("2026-12-30", vouchers[0].VoucherDate);
        Assert.Equal(2, vouchers[0].Entries.Count);
        Assert.Equal(5000.00m, vouchers[0].Entries[0].Amount);
    }

    [Fact]
    public void SecretRedactor_StripsBearerAndConnectorTokens()
    {
        var raw = "Authorization: Bearer my.secret.jwt token=stc_abcdef123456 password=hunter2";
        var redacted = SecretStore.Redact(raw);
        Assert.DoesNotContain("my.secret.jwt", redacted);
        Assert.DoesNotContain("stc_abcdef123456", redacted);
        Assert.DoesNotContain("hunter2", redacted);
    }

    [Fact]
    public void OfflineQueue_EnqueuesPeeksFifoAndCompletes()
    {
        var tempDb = Path.Combine(Path.GetTempPath(), $"depaul-queue-{Guid.NewGuid():N}.db");
        try
        {
            var store = new OfflineQueueStore(tempDb);
            store.Enqueue("key-1", "{\"n\":1}");
            store.Enqueue("key-1", "{\"n\":1}"); // duplicate ignored
            store.Enqueue("key-2", "{\"n\":2}");
            Assert.Equal(2, store.GetPendingCount());

            var batch = store.PeekBatch(10);
            Assert.Equal("key-1", batch[0].IdempotencyKey);
            Assert.Equal("key-2", batch[1].IdempotencyKey);

            store.MarkCompleted(batch[0].Id);
            Assert.Equal(1, store.GetPendingCount());
        }
        finally
        {
            Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
            if (File.Exists(tempDb)) File.Delete(tempDb);
        }
    }

    [Fact]
    public void AdapterSelector_SelectsExpectedCompatibilityAdapter()
    {
        Assert.Equal("tally_prime_edit_log", TallyAdapterSelector.Select("TallyPrime Edit Log 4.1").SourceSystemCode);
        Assert.Equal("tally_prime", TallyAdapterSelector.Select("TallyPrime 5.0").SourceSystemCode);
        Assert.Equal("tally_erp9", TallyAdapterSelector.Select("Tally.ERP 9 Release 6.6").SourceSystemCode);
    }
}
