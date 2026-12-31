using System.Globalization;
using System.Net.Sockets;
using System.Text;
using System.Xml;
using System.Xml.Linq;
using DePaulTallyConnector.Core.Models;

namespace DePaulTallyConnector.Core.Tally;

/// <summary>
/// Strictly READ-ONLY Tally ERP 9 / TallyPrime / TallyPrime Edit Log XML-over-HTTP client.
/// - Disables XML External Entities (XXE) completely.
/// - Sends only Export requests (never Import / Create / Alter / Delete).
/// - Never assumes an open TCP port proves authorized company access; verifies actual company & license XML response.
/// - Never captures or transmits TallyPrime usernames or passwords.
/// </summary>
public sealed class TallyXmlClient : IDisposable
{
    private readonly HttpClient _http;
    private readonly bool _ownsHttp;
    public int Port { get; set; }

    public TallyXmlClient(int port = 9000, HttpClient? httpClient = null)
    {
        Port = Math.Clamp(port, 1, 65535);
        _ownsHttp = httpClient == null;
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(45) };
    }

    private string BaseUrl => $"http://127.0.0.1:{Port}";

    public async Task<bool> IsPortOpenAsync(CancellationToken ct = default)
    {
        try
        {
            using var tcp = new TcpClient();
            using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct);
            linked.CancelAfter(TimeSpan.FromSeconds(2));
            await tcp.ConnectAsync("127.0.0.1", Port, linked.Token);
            return tcp.Connected;
        }
        catch
        {
            return false;
        }
    }

    public async Task<TallyAccessCheckResult> CheckAuthorizedAccessAsync(CancellationToken ct = default)
    {
        var result = new TallyAccessCheckResult
        {
            TallyRunning = TallyDiscoveryService.IsAnyTallyProcessRunning()
        };

        result.PortReachable = await IsPortOpenAsync(ct);
        if (!result.PortReachable)
        {
            result.Authorized = false;
            result.Message = result.TallyRunning
                ? $"Tally is running, but the local XML/HTTP server is not reachable on port {Port}. Enable it in F1 -> Settings -> Connectivity -> Client/Server Configuration."
                : $"Tally is not running or port {Port} is closed.";
            return result;
        }

        // Open TCP port alone does NOT prove authorized access — query the active/loaded company list
        var companiesXml = BuildCompanyListRequestXml();
        try
        {
            var raw = await PostXmlAsync(companiesXml, ct);
            if (LooksLikeUnauthorizedOrBlocked(raw, out var authError))
            {
                result.Authorized = false;
                result.Message = authError;
                result.LimitationNote = "Sign in to your authorized company directly inside TallyPrime. The connector never captures Tally passwords.";
                return result;
            }

            var companies = ParseCompaniesXml(raw);
            if (companies.Count == 0)
            {
                result.Authorized = false;
                result.Message = "Tally port is open, but no authorized company is currently loaded (please sign in and open the school company inside TallyPrime).";
                result.LimitationNote = "Note: Tally XML/HTTP exposes only companies currently opened and authorized in the running Tally session.";
                return result;
            }

            result.TallyRunning = true;
            result.Authorized = true;
            result.Companies = companies;
            result.TallyVersion = companies[0].TallyVersion;
            result.SourceSystem = companies[0].SourceSystem;
            result.TallyAppName = result.SourceSystem switch
            {
                "tally_prime_edit_log" => "TallyPrime Edit Log",
                "tally_erp9" => "Tally.ERP 9",
                _ => "TallyPrime"
            };
            result.Message = $"Authorized read-only access verified for {companies.Count} open company(ies).";
            result.LimitationNote = "Tally XML/HTTP interface relies on the active Tally session's own security context. Company Vault / Security Control passwords remain entirely inside TallyPrime.";
            return result;
        }
        catch (Exception ex)
        {
            result.Authorized = false;
            result.Message = $"Connected to port {Port}, but XML query failed: {ex.Message}";
            return result;
        }
    }

    public static List<TallyFinancialYearInfo> DiscoverFinancialYears(string? booksFromIso, DateOnly? todayOverride = null)
    {
        var today = todayOverride ?? DateOnly.FromDateTime(DateTime.Now);
        var currentFyStartYear = today.Month >= 4 ? today.Year : today.Year - 1;

        var startYear = currentFyStartYear;
        if (!string.IsNullOrWhiteSpace(booksFromIso) &&
            DateOnly.TryParseExact(booksFromIso, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var booksFrom))
        {
            startYear = booksFrom.Month >= 4 ? booksFrom.Year : booksFrom.Year - 1;
            // Safety clamp: prevent malformed dates like year 0001 from generating thousands of empty FYs
            startYear = Math.Max(startYear, 1990);
            if (startYear > currentFyStartYear) startYear = currentFyStartYear;
        }

        var years = new List<TallyFinancialYearInfo>();
        for (var y = startYear; y <= currentFyStartYear; y++)
        {
            var endY = y + 1;
            years.Add(new TallyFinancialYearInfo
            {
                Label = $"FY {y}-{endY.ToString()[2..]}",
                StartDate = $"{y:D4}-04-01",
                EndDate = $"{endY:D4}-03-31",
                IsCurrent = y == currentFyStartYear,
                IsHistorical = y < currentFyStartYear
            });
        }
        return years;
    }

    public async Task<List<TallyGroupDto>> FetchGroupsAsync(string companyName, CancellationToken ct = default)
    {
        var xml = BuildCollectionExportXml("List of Groups", "Group", companyName,
            ["GUID", "MASTERID", "ALTERID", "NAME", "PARENT", "ISREVENUE"]);
        var raw = await PostXmlAsync(xml, ct);
        if (LooksLikeUnauthorizedOrBlocked(raw, out var err)) throw new UnauthorizedAccessException(err);
        return ParseGroupsXml(raw);
    }

    public async Task<List<TallyLedgerDto>> FetchLedgersAsync(string companyName, CancellationToken ct = default)
    {
        var xml = BuildCollectionExportXml("List of Ledgers", "Ledger", companyName,
            ["GUID", "MASTERID", "ALTERID", "NAME", "ALIAS", "PARENT", "OPENINGBALANCE", "CLOSINGBALANCE", "BANKDETAILS", "IFSCODE"]);
        var raw = await PostXmlAsync(xml, ct);
        if (LooksLikeUnauthorizedOrBlocked(raw, out var err)) throw new UnauthorizedAccessException(err);
        return ParseLedgersXml(raw);
    }

    public async Task<List<TallyVoucherDto>> FetchVouchersAsync(
        string companyName,
        string fromDateIso,
        string toDateIso,
        long minAlterId = 0,
        string sourceSystem = "tally_prime",
        CancellationToken ct = default)
    {
        var fromTally = ToTallyDate(fromDateIso);
        var toTally = ToTallyDate(toDateIso);
        var xml = BuildVoucherExportXml(companyName, fromTally, toTally);
        var raw = await PostXmlAsync(xml, ct);
        if (LooksLikeUnauthorizedOrBlocked(raw, out var err)) throw new UnauthorizedAccessException(err);
        var vouchers = ParseVouchersXml(raw, sourceSystem);
        return minAlterId > 0
            ? vouchers.Where(v => v.TallyAlterId > minAlterId || v.IsCancelled || v.IsDeleted).ToList()
            : vouchers;
    }

    private async Task<string> PostXmlAsync(string xmlPayload, CancellationToken ct)
    {
        using var content = new StringContent(xmlPayload, Encoding.UTF8, "text/xml");
        using var response = await _http.PostAsync(BaseUrl, content, ct);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadAsStringAsync(ct);
    }

    public static XDocument LoadSafeXml(string xml)
    {
        var settings = new XmlReaderSettings
        {
            DtdProcessing = DtdProcessing.Prohibit,
            XmlResolver = null,
            IgnoreComments = true,
            MaxCharactersFromEntities = 1024,
            MaxCharactersInDocument = 64 * 1024 * 1024
        };
        var sanitized = SanitizeXmlControlChars(xml);
        using var sr = new StringReader(sanitized);
        using var reader = XmlReader.Create(sr, settings);
        return XDocument.Load(reader, LoadOptions.None);
    }

    private static string SanitizeXmlControlChars(string input)
    {
        if (string.IsNullOrEmpty(input)) return "";
        var sb = new StringBuilder(input.Length);
        foreach (var ch in input)
        {
            if (ch == 0x9 || ch == 0xA || ch == 0xD || (ch >= 0x20 && ch <= 0xD7FF) || (ch >= 0xE000 && ch <= 0xFFFD))
            {
                sb.Append(ch);
            }
        }
        return sb.ToString();
    }

    public static bool LooksLikeUnauthorizedOrBlocked(string rawXml, out string message)
    {
        message = "";
        if (string.IsNullOrWhiteSpace(rawXml))
        {
            message = "Tally returned an empty response.";
            return true;
        }
        var lower = rawXml.ToLowerInvariant();
        if (lower.Contains("permission denied") || lower.Contains("access denied") || lower.Contains("not authorized"))
        {
            message = "Tally denied access to this company or report. Ensure your signed-in Tally user has export/read permissions.";
            return true;
        }
        if (lower.Contains("could not find") && lower.Contains("company"))
        {
            message = "Selected company is not currently open inside TallyPrime.";
            return true;
        }
        if (lower.Contains("no company loaded"))
        {
            message = "No company is currently loaded in TallyPrime.";
            return true;
        }
        if (lower.Contains("lineerror"))
        {
            var errText = rawXml.Length > 200 ? rawXml[..200] : rawXml;
            if (lower.Contains("security") || lower.Contains("password") || lower.Contains("login"))
            {
                message = "TallyPrime requires user sign-in inside TallyPrime before data access is permitted.";
                return true;
            }
            if (lower.Contains("educational mode"))
            {
                // Educational mode still allows read-only testing on 1st, 2nd, 31st — don't falsely block!
                return false;
            }
            _ = errText;
        }
        return false;
    }

    public static List<TallyCompanyInfo> ParseCompaniesXml(string rawXml)
    {
        var doc = LoadSafeXml(rawXml);
        var list = new List<TallyCompanyInfo>();
        foreach (var el in doc.Descendants().Where(e => string.Equals(e.Name.LocalName, "COMPANY", StringComparison.OrdinalIgnoreCase)))
        {
            var name = GetElementValue(el, "NAME") ?? el.Attribute("NAME")?.Value ?? "";
            if (string.IsNullOrWhiteSpace(name)) continue;

            var guid = GetElementValue(el, "GUID") ?? "";
            if (string.IsNullOrWhiteSpace(guid))
            {
                guid = $"name:{name.Trim().ToLowerInvariant()}";
            }

            var booksFrom = ParseTallyDateToIso(GetElementValue(el, "BOOKSFROM"));
            var startFrom = ParseTallyDateToIso(GetElementValue(el, "STARTINGFROM")) ?? booksFrom;
            var version = GetElementValue(el, "VERSION") ?? "";
            var sourceSystem = TallyDiscoveryService.DetectEdition(version);

            string? fyEnd = null;
            string fyLabel = "";
            if (!string.IsNullOrEmpty(startFrom) &&
                DateOnly.TryParseExact(startFrom, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var sd))
            {
                var fyStartYear = sd.Month >= 4 ? sd.Year : sd.Year - 1;
                fyEnd = $"{fyStartYear + 1:D4}-03-31";
                fyLabel = $"FY {fyStartYear}-{(fyStartYear + 1).ToString()[2..]}";
            }

            list.Add(new TallyCompanyInfo
            {
                TallyCompanyGuid = guid.Trim(),
                TallyCompanyName = name.Trim(),
                Address = GetElementValue(el, "ADDRESS") ?? "",
                State = GetElementValue(el, "STATENAME") ?? "",
                Country = GetElementValue(el, "COUNTRYNAME") ?? "India",
                CurrencyCode = NormalizeCurrency(GetElementValue(el, "CURRENCYNAME")),
                TallyVersion = version.Trim(),
                SourceSystem = sourceSystem,
                BooksFrom = booksFrom,
                FinancialYearStart = startFrom,
                FinancialYearEnd = fyEnd,
                FinancialYearLabel = fyLabel
            });
        }
        return list;
    }

    public static List<TallyGroupDto> ParseGroupsXml(string rawXml)
    {
        var doc = LoadSafeXml(rawXml);
        var list = new List<TallyGroupDto>();
        foreach (var el in doc.Descendants().Where(e => string.Equals(e.Name.LocalName, "GROUP", StringComparison.OrdinalIgnoreCase)))
        {
            var name = GetElementValue(el, "NAME") ?? el.Attribute("NAME")?.Value ?? "";
            if (string.IsNullOrWhiteSpace(name)) continue;
            var guid = GetElementValue(el, "GUID") ?? $"grp:{name.Trim().ToLowerInvariant()}";
            list.Add(new TallyGroupDto
            {
                TallyGuid = guid.Trim(),
                TallyMasterId = GetElementValue(el, "MASTERID") ?? "",
                TallyAlterId = ParseLong(GetElementValue(el, "ALTERID")),
                Name = name.Trim(),
                ParentGroupName = (GetElementValue(el, "PARENT") ?? "").Trim(),
                IsRevenue = string.Equals(GetElementValue(el, "ISREVENUE"), "Yes", StringComparison.OrdinalIgnoreCase)
            });
        }
        return list;
    }

    public static List<TallyLedgerDto> ParseLedgersXml(string rawXml)
    {
        var doc = LoadSafeXml(rawXml);
        var list = new List<TallyLedgerDto>();
        foreach (var el in doc.Descendants().Where(e => string.Equals(e.Name.LocalName, "LEDGER", StringComparison.OrdinalIgnoreCase)))
        {
            var name = GetElementValue(el, "NAME") ?? el.Attribute("NAME")?.Value ?? "";
            if (string.IsNullOrWhiteSpace(name)) continue;
            var guid = GetElementValue(el, "GUID") ?? $"led:{name.Trim().ToLowerInvariant()}";
            var bankNo = GetElementValue(el, "BANKDETAILS") ?? "";
            list.Add(new TallyLedgerDto
            {
                TallyGuid = guid.Trim(),
                TallyMasterId = GetElementValue(el, "MASTERID") ?? "",
                TallyAlterId = ParseLong(GetElementValue(el, "ALTERID")),
                Name = name.Trim(),
                Alias = (GetElementValue(el, "ALIAS") ?? "").Trim(),
                ParentGroupName = (GetElementValue(el, "PARENT") ?? "").Trim(),
                OpeningBalance = ParseDecimal(GetElementValue(el, "OPENINGBALANCE")),
                ClosingBalance = ParseDecimal(GetElementValue(el, "CLOSINGBALANCE")),
                BankAccountNoMasked = MaskAccountNumber(bankNo),
                IfscCode = (GetElementValue(el, "IFSCODE") ?? "").Trim()
            });
        }
        return list;
    }

    public static List<TallyVoucherDto> ParseVouchersXml(string rawXml, string sourceSystem = "tally_prime")
    {
        var doc = LoadSafeXml(rawXml);
        var list = new List<TallyVoucherDto>();

        foreach (var el in doc.Descendants().Where(e => string.Equals(e.Name.LocalName, "VOUCHER", StringComparison.OrdinalIgnoreCase)))
        {
            var guid = GetElementValue(el, "GUID") ?? "";
            var voucherDate = ParseTallyDateToIso(GetElementValue(el, "DATE"));
            if (string.IsNullOrWhiteSpace(voucherDate)) continue;

            var voucherType = GetElementValue(el, "VOUCHERTYPENAME") ?? el.Attribute("VCHTYPE")?.Value ?? "Receipt";
            var voucherNumber = GetElementValue(el, "VOUCHERNUMBER") ?? "";
            var masterId = GetElementValue(el, "MASTERID") ?? "";

            if (string.IsNullOrWhiteSpace(guid))
            {
                guid = !string.IsNullOrWhiteSpace(masterId)
                    ? $"mid:{masterId}"
                    : $"vch:{voucherType}:{voucherNumber}:{voucherDate}";
            }

            var isCancelled = string.Equals(GetElementValue(el, "ISCANCELLED"), "Yes", StringComparison.OrdinalIgnoreCase);
            var isOptional = string.Equals(GetElementValue(el, "ISOPTIONAL"), "Yes", StringComparison.OrdinalIgnoreCase);
            var isDeleted = string.Equals(GetElementValue(el, "ISDELETED"), "Yes", StringComparison.OrdinalIgnoreCase);

            var entries = new List<TallyVoucherEntryDto>();
            foreach (var le in el.Elements().Where(c =>
                c.Name.LocalName.Equals("ALLLEDGERENTRIES.LIST", StringComparison.OrdinalIgnoreCase) ||
                c.Name.LocalName.Equals("LEDGERENTRIES.LIST", StringComparison.OrdinalIgnoreCase)))
            {
                var ledgerName = GetElementValue(le, "LEDGERNAME") ?? "";
                if (string.IsNullOrWhiteSpace(ledgerName)) continue;
                var rawAmt = ParseDecimal(GetElementValue(le, "AMOUNT"));
                var isDeemedPos = string.Equals(GetElementValue(le, "ISDEEMEDPOSITIVE"), "Yes", StringComparison.OrdinalIgnoreCase);
                // In Tally XML, ISDEEMEDPOSITIVE=Yes denotes Debit (typically negative amount).
                var entryType = isDeemedPos || rawAmt < 0 ? "debit" : "credit";

                entries.Add(new TallyVoucherEntryDto
                {
                    LedgerName = ledgerName.Trim(),
                    EntryType = entryType,
                    Amount = Math.Abs(rawAmt),
                    BillReference = GetElementValue(le, "NAME") ?? "",
                    PaymentInstrumentNo = GetElementValue(le, "INSTRUMENTNUMBER") ?? "",
                    PaymentInstrumentDate = ParseTallyDateToIso(GetElementValue(le, "INSTRUMENTDATE")),
                    BankName = GetElementValue(le, "BANKNAME") ?? ""
                });
            }

            list.Add(new TallyVoucherDto
            {
                TallyGuid = guid.Trim(),
                TallyMasterId = masterId.Trim(),
                TallyAlterId = ParseLong(GetElementValue(el, "ALTERID")),
                VoucherNumber = voucherNumber.Trim(),
                VoucherType = voucherType.Trim(),
                VoucherDate = voucherDate,
                EffectiveDate = ParseTallyDateToIso(GetElementValue(el, "EFFECTIVEDATE")),
                Narration = (GetElementValue(el, "NARRATION") ?? "").Trim(),
                PartyLedgerName = (GetElementValue(el, "PARTYLEDGERNAME") ?? "").Trim(),
                ReferenceNumber = (GetElementValue(el, "REFERENCE") ?? "").Trim(),
                IsCancelled = isCancelled,
                IsOptional = isOptional,
                IsDeleted = isDeleted,
                CreatedByTally = (GetElementValue(el, "ENTEREDBY") ?? "").Trim(),
                SourceSystem = sourceSystem,
                Entries = entries
            });
        }

        return list;
    }

    private static string BuildCompanyListRequestXml() => """
        <ENVELOPE>
          <HEADER>
            <VERSION>1</VERSION>
            <TALLYREQUEST>Export</TALLYREQUEST>
            <TYPE>Collection</TYPE>
            <ID>DePaulCompanies</ID>
          </HEADER>
          <BODY>
            <DESC>
              <STATICVARIABLES>
                <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
              </STATICVARIABLES>
              <TDL>
                <TDLMESSAGE>
                  <COLLECTION NAME="DePaulCompanies">
                    <TYPE>Company</TYPE>
                    <FETCH>NAME,GUID,BOOKSFROM,STARTINGFROM,ADDRESS,STATENAME,COUNTRYNAME,CURRENCYNAME,VERSION</FETCH>
                  </COLLECTION>
                </TDLMESSAGE>
              </TDL>
            </DESC>
          </BODY>
        </ENVELOPE>
        """;

    private static string BuildCollectionExportXml(string id, string type, string companyName, string[] fetchFields)
    {
        var escapedCompany = System.Security.SecurityElement.Escape(companyName) ?? "";
        var fields = string.Join(",", fetchFields);
        return $"""
            <ENVELOPE>
              <HEADER>
                <VERSION>1</VERSION>
                <TALLYREQUEST>Export</TALLYREQUEST>
                <TYPE>Collection</TYPE>
                <ID>{id}</ID>
              </HEADER>
              <BODY>
                <DESC>
                  <STATICVARIABLES>
                    <SVCURRENTCOMPANY>{escapedCompany}</SVCURRENTCOMPANY>
                    <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
                  </STATICVARIABLES>
                  <TDL>
                    <TDLMESSAGE>
                      <COLLECTION NAME="{id}">
                        <TYPE>{type}</TYPE>
                        <FETCH>{fields}</FETCH>
                      </COLLECTION>
                    </TDLMESSAGE>
                  </TDL>
                </DESC>
              </BODY>
            </ENVELOPE>
            """;
    }

    private static string BuildVoucherExportXml(string companyName, string fromTallyDate, string toTallyDate)
    {
        var escapedCompany = System.Security.SecurityElement.Escape(companyName) ?? "";
        return $"""
            <ENVELOPE>
              <HEADER>
                <VERSION>1</VERSION>
                <TALLYREQUEST>Export</TALLYREQUEST>
                <TYPE>Collection</TYPE>
                <ID>DePaulVouchers</ID>
              </HEADER>
              <BODY>
                <DESC>
                  <STATICVARIABLES>
                    <SVCURRENTCOMPANY>{escapedCompany}</SVCURRENTCOMPANY>
                    <SVFROMDATE>{fromTallyDate}</SVFROMDATE>
                    <SVTODATE>{toTallyDate}</SVTODATE>
                    <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
                  </STATICVARIABLES>
                  <TDL>
                    <TDLMESSAGE>
                      <COLLECTION NAME="DePaulVouchers">
                        <TYPE>Voucher</TYPE>
                        <FETCH>GUID,MASTERID,ALTERID,DATE,EFFECTIVEDATE,VOUCHERTYPENAME,VOUCHERNUMBER,PARTYLEDGERNAME,REFERENCE,NARRATION,ISCANCELLED,ISOPTIONAL,ISDELETED,ENTEREDBY,ALLLEDGERENTRIES.LIST</FETCH>
                      </COLLECTION>
                    </TDLMESSAGE>
                  </TDL>
                </DESC>
              </BODY>
            </ENVELOPE>
            """;
    }

    private static string? GetElementValue(XElement parent, string name) =>
        parent.Elements().FirstOrDefault(e => string.Equals(e.Name.LocalName, name, StringComparison.OrdinalIgnoreCase))?.Value;

    public static string? ParseTallyDateToIso(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var clean = raw.Trim();
        if (clean.Length == 8 && int.TryParse(clean, out _))
        {
            return $"{clean[..4]}-{clean.Substring(4, 2)}-{clean.Substring(6, 2)}";
        }
        if (DateOnly.TryParse(clean, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
        {
            return d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        }
        return null;
    }

    private static string ToTallyDate(string iso) => iso.Replace("-", "");

    private static long ParseLong(string? raw) =>
        long.TryParse((raw ?? "").Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out var v) ? v : 0;

    private static decimal ParseDecimal(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return 0m;
        var cleaned = raw.Replace(",", "").Replace("₹", "").Replace("Dr", "").Replace("Cr", "").Trim();
        return decimal.TryParse(cleaned, NumberStyles.Any, CultureInfo.InvariantCulture, out var v) ? v : 0m;
    }

    private static string NormalizeCurrency(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "INR";
        var s = raw.Trim().ToUpperInvariant();
        if (s is "₹" or "RS" or "RS." or "INR") return "INR";
        return s.Length >= 3 ? s[..3] : "INR";
    }

    private static string MaskAccountNumber(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "";
        var digits = new string(raw.Where(char.IsDigit).ToArray());
        if (digits.Length < 4) return "";
        return $"XXXX{digits[^4..]}";
    }

    public void Dispose()
    {
        if (_ownsHttp) _http.Dispose();
    }
}
