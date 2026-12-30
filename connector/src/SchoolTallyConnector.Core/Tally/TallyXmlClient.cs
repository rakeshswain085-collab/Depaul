using System.Net.Http;
using System.Text;
using System.Xml;
using System.Xml.Linq;
using SchoolTallyConnector.Core.Models;

namespace SchoolTallyConnector.Core.Tally;

/// <summary>
/// Secure XML-over-HTTP client for local Tally ERP 9 / TallyPrime / TallyPrime Edit Log.
/// Strictly binds to loopback (127.0.0.1) and disables DTD/XXE processing.
/// </summary>
public sealed class TallyXmlClient
{
    private readonly HttpClient _http;
    private readonly int _port;

    public TallyXmlClient(int port = 9000, HttpClient? httpClient = null)
    {
        _port = Math.Clamp(port, 1, 65535);
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
    }

    private string Endpoint => $"http://127.0.0.1:{_port}";

    public static XDocument ParseXmlSafely(string xml)
    {
        var settings = new XmlReaderSettings
        {
            DtdProcessing = DtdProcessing.Prohibit,
            XmlResolver = null,
            MaxCharactersInDocument = 20 * 1024 * 1024,
            IgnoreComments = true
        };
        using var sr = new StringReader(xml);
        using var reader = XmlReader.Create(sr, settings);
        return XDocument.Load(reader);
    }

    public async Task<bool> IsRunningAsync(CancellationToken ct = default)
    {
        try
        {
            using var req = new StringContent(
                "<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>List of Companies</REPORTNAME></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>",
                Encoding.UTF8,
                "text/xml");
            using var resp = await _http.PostAsync(Endpoint, req, ct);
            return resp.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    public async Task<List<CompanyInfo>> GetCompaniesAsync(CancellationToken ct = default)
    {
        const string envelope = """
            <ENVELOPE>
              <HEADER>
                <VERSION>1</VERSION>
                <TALLYREQUEST>Export</TALLYREQUEST>
                <TYPE>Collection</TYPE>
                <ID>SchoolCompanies</ID>
              </HEADER>
              <BODY>
                <DESC>
                  <TDL>
                    <TDLMESSAGE>
                      <COLLECTION NAME="SchoolCompanies">
                        <TYPE>Company</TYPE>
                        <FETCH>NAME,GUID,BOOKSFROM,STARTINGFROM,ADDRESS,STATENAME,COUNTRYNAME</FETCH>
                      </COLLECTION>
                    </TDLMESSAGE>
                  </TDL>
                </DESC>
              </BODY>
            </ENVELOPE>
            """;

        var xml = await SendXmlAsync(envelope, ct);
        return ParseCompanies(xml);
    }

    public static List<CompanyInfo> ParseCompanies(string xml)
    {
        var doc = ParseXmlSafely(xml);
        var result = new List<CompanyInfo>();
        foreach (var el in doc.Descendants("COMPANY"))
        {
            var name = el.Element("NAME")?.Value?.Trim() ?? el.Attribute("NAME")?.Value?.Trim() ?? "";
            var guid = el.Element("GUID")?.Value?.Trim() ?? "";
            if (string.IsNullOrEmpty(name)) continue;
            if (string.IsNullOrEmpty(guid)) guid = name.ToLowerInvariant().Replace(' ', '-');

            result.Add(new CompanyInfo(
                TallyCompanyGuid: guid,
                TallyCompanyName: name,
                Address: el.Element("ADDRESS")?.Value?.Trim() ?? "",
                State: el.Element("STATENAME")?.Value?.Trim() ?? "Odisha",
                Country: el.Element("COUNTRYNAME")?.Value?.Trim() ?? "India",
                BooksFrom: NormalizeTallyDate(el.Element("BOOKSFROM")?.Value),
                FinancialYearStart: NormalizeTallyDate(el.Element("STARTINGFROM")?.Value)
            ));
        }
        return result;
    }

    public async Task<List<LedgerDto>> GetLedgersAsync(string companyName, CancellationToken ct = default)
    {
        var safeCompany = System.Security.SecurityElement.Escape(companyName);
        var envelope = $"""
            <ENVELOPE>
              <HEADER>
                <VERSION>1</VERSION>
                <TALLYREQUEST>Export</TALLYREQUEST>
                <TYPE>Collection</TYPE>
                <ID>SchoolLedgers</ID>
              </HEADER>
              <BODY>
                <DESC>
                  <STATICVARIABLES>
                    <SVCURRENTCOMPANY>{safeCompany}</SVCURRENTCOMPANY>
                  </STATICVARIABLES>
                  <TDL>
                    <TDLMESSAGE>
                      <COLLECTION NAME="SchoolLedgers">
                        <TYPE>Ledger</TYPE>
                        <FETCH>NAME,GUID,MASTERID,ALTERID,PARENT,OPENINGBALANCE,CLOSINGBALANCE</FETCH>
                      </COLLECTION>
                    </TDLMESSAGE>
                  </TDL>
                </DESC>
              </BODY>
            </ENVELOPE>
            """;

        var xml = await SendXmlAsync(envelope, ct);
        return ParseLedgers(xml);
    }

    public static List<LedgerDto> ParseLedgers(string xml)
    {
        var doc = ParseXmlSafely(xml);
        var result = new List<LedgerDto>();
        foreach (var el in doc.Descendants("LEDGER"))
        {
            var name = el.Attribute("NAME")?.Value?.Trim() ?? el.Element("NAME")?.Value?.Trim() ?? "";
            var guid = el.Element("GUID")?.Value?.Trim() ?? "";
            if (string.IsNullOrEmpty(name)) continue;
            if (string.IsNullOrEmpty(guid)) guid = name.ToLowerInvariant().Replace(' ', '-');

            decimal.TryParse(el.Element("OPENINGBALANCE")?.Value?.Trim(), out var openBal);
            decimal.TryParse(el.Element("CLOSINGBALANCE")?.Value?.Trim(), out var closeBal);
            long.TryParse(el.Element("ALTERID")?.Value?.Trim(), out var alterId);

            result.Add(new LedgerDto(
                TallyGuid: guid,
                TallyMasterId: el.Element("MASTERID")?.Value?.Trim() ?? "",
                TallyAlterId: alterId,
                Name: name,
                Alias: "",
                ParentGroupName: el.Element("PARENT")?.Value?.Trim() ?? "",
                OpeningBalance: Math.Abs(openBal),
                ClosingBalance: Math.Abs(closeBal)
            ));
        }
        return result;
    }

    public async Task<List<VoucherDto>> GetVouchersAsync(
        string companyName,
        long fromAlterId,
        string sourceSystem,
        string sourceVersion,
        CancellationToken ct = default)
    {
        var safeCompany = System.Security.SecurityElement.Escape(companyName);
        var envelope = $"""
            <ENVELOPE>
              <HEADER>
                <VERSION>1</VERSION>
                <TALLYREQUEST>Export</TALLYREQUEST>
                <TYPE>Collection</TYPE>
                <ID>SchoolVouchers</ID>
              </HEADER>
              <BODY>
                <DESC>
                  <STATICVARIABLES>
                    <SVCURRENTCOMPANY>{safeCompany}</SVCURRENTCOMPANY>
                    <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
                  </STATICVARIABLES>
                  <TDL>
                    <TDLMESSAGE>
                      <COLLECTION NAME="SchoolVouchers">
                        <TYPE>Voucher</TYPE>
                        <FETCH>GUID,MASTERID,ALTERID,DATE,VOUCHERNUMBER,VOUCHERTYPENAME,NARRATION,PARTYLEDGERNAME,ISCANCELLED,ISOPTIONAL,ALLLEDGERENTRIES.LIST</FETCH>
                        <FILTER>AlterFilter</FILTER>
                      </COLLECTION>
                      <SYSTEM TYPE="Formulae" NAME="AlterFilter">$AlterID &gt; {fromAlterId}</SYSTEM>
                    </TDLMESSAGE>
                  </TDL>
                </DESC>
              </BODY>
            </ENVELOPE>
            """;

        var xml = await SendXmlAsync(envelope, ct);
        return ParseVouchers(xml, sourceSystem, sourceVersion);
    }

    public static List<VoucherDto> ParseVouchers(string xml, string sourceSystem, string sourceVersion)
    {
        var doc = ParseXmlSafely(xml);
        var result = new List<VoucherDto>();
        foreach (var el in doc.Descendants("VOUCHER"))
        {
            var guid = el.Element("GUID")?.Value?.Trim() ?? "";
            var vType = el.Element("VOUCHERTYPENAME")?.Value?.Trim() ?? el.Attribute("VCHTYPE")?.Value?.Trim() ?? "Receipt";
            var date = NormalizeTallyDate(el.Element("DATE")?.Value) ?? DateTime.UtcNow.ToString("yyyy-MM-dd");
            if (string.IsNullOrEmpty(guid)) continue;

            long.TryParse(el.Element("ALTERID")?.Value?.Trim(), out var alterId);
            var isCancelled = string.Equals(el.Element("ISCANCELLED")?.Value?.Trim(), "Yes", StringComparison.OrdinalIgnoreCase);
            var isOptional = string.Equals(el.Element("ISOPTIONAL")?.Value?.Trim(), "Yes", StringComparison.OrdinalIgnoreCase);

            var entries = new List<VoucherEntryDto>();
            foreach (var entryEl in el.Elements("ALLLEDGERENTRIES.LIST"))
            {
                var lName = entryEl.Element("LEDGERNAME")?.Value?.Trim() ?? "";
                if (string.IsNullOrEmpty(lName)) continue;
                decimal.TryParse(entryEl.Element("AMOUNT")?.Value?.Trim(), out var amt);
                var isDeemedPos = string.Equals(entryEl.Element("ISDEEMEDPOSITIVE")?.Value?.Trim(), "Yes", StringComparison.OrdinalIgnoreCase);
                entries.Add(new VoucherEntryDto(
                    LedgerName: lName,
                    EntryType: isDeemedPos ? "debit" : "credit",
                    Amount: Math.Abs(amt)
                ));
            }

            result.Add(new VoucherDto(
                TallyGuid: guid,
                TallyMasterId: el.Element("MASTERID")?.Value?.Trim() ?? "",
                TallyAlterId: alterId,
                VoucherNumber: el.Element("VOUCHERNUMBER")?.Value?.Trim() ?? "",
                VoucherType: vType,
                VoucherDate: date,
                Narration: el.Element("NARRATION")?.Value?.Trim() ?? "",
                PartyLedgerName: el.Element("PARTYLEDGERNAME")?.Value?.Trim() ?? "",
                PaymentMethod: "Unknown",
                IsCancelled: isCancelled,
                IsOptional: isOptional,
                IsDeleted: false,
                SourceSystem: sourceSystem,
                SourceVersion: sourceVersion,
                Entries: entries
            ));
        }
        return result;
    }

    private async Task<string> SendXmlAsync(string envelope, CancellationToken ct)
    {
        using var content = new StringContent(envelope, Encoding.UTF8, "text/xml");
        using var resp = await _http.PostAsync(Endpoint, content, ct);
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadAsStringAsync(ct);
    }

    private static string? NormalizeTallyDate(string? raw)
    {
        var s = raw?.Trim() ?? "";
        if (s.Length == 8 && s.All(char.IsDigit))
            return $"{s[..4]}-{s.Substring(4, 2)}-{s.Substring(6, 2)}";
        if (DateTime.TryParse(s, out var dt))
            return dt.ToString("yyyy-MM-dd");
        return null;
    }
}
