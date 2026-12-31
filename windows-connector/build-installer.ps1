param(
  [string]$Version = "2.0.0",
  [string]$PfxPath = $env:PFX_PATH,
  [string]$PfxPassword = $env:PFX_PASSWORD
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppProj = Join-Path $Root "src\DePaulTallyConnector.App\DePaulTallyConnector.App.csproj"
$PublishDir = Join-Path $Root "publish\win-x64"
$IssFile = Join-Path $Root "installer\DePaulTallyConnector.iss"
$OutputExe = Join-Path $Root "installer\Output\School-Tally-Connector-Setup.exe"
$PublicDownloads = Join-Path (Split-Path -Parent $Root) "frontend\public\downloads"

Write-Host "==> 1. Publishing self-contained win-x64 WPF connector (no .NET SDK needed on target PC)..." -ForegroundColor Cyan
if (Test-Path $PublishDir) { Remove-Item -Recurse -Force $PublishDir }
dotnet publish $AppProj `
  -c Release `
  -r win-x64 `
  --self-contained true `
  -p:PublishSingleFile=false `
  -p:Version=$Version `
  -o $PublishDir

if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

Write-Host "==> 2. Locating Inno Setup 6 (ISCC.exe)..." -ForegroundColor Cyan
$IsccCandidates = @(
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
  "C:\Program Files\Inno Setup 6\ISCC.exe"
)
$Iscc = $IsccCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Iscc) { throw "Inno Setup 6 ISCC.exe not found." }

Write-Host "==> 3. Compiling School-Tally-Connector-Setup.exe with $Iscc ..." -ForegroundColor Cyan
& $Iscc "/DPublishDir=$PublishDir" $IssFile
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $OutputExe)) { throw "Inno Setup compilation failed." }

$SigStatus = "unsigned"
if ($PfxPath -and (Test-Path $PfxPath)) {
  Write-Host "==> 4. Signing installer with Authenticode certificate..." -ForegroundColor Cyan
  $SignTool = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin" -Recurse -Filter "signtool.exe" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -like "*\x64\signtool.exe" } | Select-Object -First 1 -ExpandProperty FullName
  if ($SignTool) {
    & $SignTool sign /f $PfxPath /p $PfxPassword /tr "http://timestamp.digicert.com" /td sha256 /fd sha256 $OutputExe
    if ($LASTEXITCODE -eq 0) { $SigStatus = "signed" }
  }
} else {
  Write-Host "==> 4. No PFX_PATH provided - installer remains honestly marked as 'unsigned' (unattended auto-updates disabled)." -ForegroundColor Yellow
}

$FileInfo = Get-Item $OutputExe
$Sha256 = (Get-FileHash -Algorithm SHA256 $OutputExe).Hash.ToLowerInvariant()
Set-Content -Path "$OutputExe.sha256" -Value "$Sha256  School-Tally-Connector-Setup.exe" -Encoding UTF8

# Copy into frontend/public/downloads for direct website delivery (gitignored)
New-Item -ItemType Directory -Force -Path $PublicDownloads | Out-Null
Copy-Item -Force $OutputExe (Join-Path $PublicDownloads "School-Tally-Connector-Setup.exe")
Copy-Item -Force "$OutputExe.sha256" (Join-Path $PublicDownloads "School-Tally-Connector-Setup.exe.sha256")

$Manifest = [ordered]@{
  connectorVersion = $Version
  releaseDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  fileName = "School-Tally-Connector-Setup.exe"
  fileSizeBytes = $FileInfo.Length
  sha256 = $Sha256
  minSupportedVersion = "2.0.0"
  supportedWindowsVersions = @("Windows 10 (64-bit)", "Windows 11 (64-bit)")
  supportedTallyVersions = @("Tally.ERP 9", "TallyPrime", "TallyPrime Edit Log")
  digitalSignatureStatus = $SigStatus
  autoInstallAllowed = ($SigStatus -eq "signed")
  releaseNotes = "De-Paul School TallyPrime Connector v$Version (WPF MVVM, depaul-tally:// custom URI launch, dynamic multi-FY historical sync, 30s incremental sync, DPAPI-encrypted SQLite offline queue, SHA-256 update verification)."
}
$ManifestJson = $Manifest | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $Root "release-manifest.json") -Value $ManifestJson -Encoding UTF8

Write-Host "==> DONE!" -ForegroundColor Green
Write-Host "    Installer: $OutputExe"
Write-Host "    Size:      $($FileInfo.Length) bytes"
Write-Host "    SHA-256:   $Sha256"
Write-Host "    Signature: $SigStatus"
