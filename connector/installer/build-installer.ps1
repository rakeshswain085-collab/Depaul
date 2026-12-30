param(
  [string]$Configuration = "Release",
  [string]$Runtime = "win-x64",
  [bool]$SelfContained = $true
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$OutService = Join-Path $PSScriptRoot "publish\service"
$OutTray = Join-Path $PSScriptRoot "publish\tray"
$WebDownloadDir = Join-Path (Split-Path -Parent $Root) "frontend\public\downloads"

$scFlag = if ($SelfContained) { "true" } else { "false" }

Write-Host "Publishing Windows Service (SelfContained=$scFlag)..." -ForegroundColor Cyan
dotnet publish (Join-Path $Root "src\SchoolTallyConnector.Service\SchoolTallyConnector.Service.csproj") -c $Configuration -r $Runtime --self-contained $scFlag -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o $OutService

Write-Host "Publishing System Tray App (SelfContained=$scFlag)..." -ForegroundColor Cyan
dotnet publish (Join-Path $Root "src\SchoolTallyConnector.Tray\SchoolTallyConnector.Tray.csproj") -c $Configuration -r $Runtime --self-contained $scFlag -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o $OutTray

$Iscc = @(
  (Get-Command iscc -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
  "C:\Program Files\Inno Setup 6\ISCC.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $Iscc) {
  Write-Warning "Inno Setup 6 (ISCC.exe) is not installed."
  exit 2
}

Write-Host "Compiling School-Tally-Connector-Setup.exe using $Iscc ..." -ForegroundColor Cyan
& $Iscc (Join-Path $PSScriptRoot "School-Tally-Connector-Setup.iss")

$Exe = Join-Path $PSScriptRoot "Output\School-Tally-Connector-Setup.exe"
if (Test-Path $Exe) {
  $hash = (Get-FileHash -Path $Exe -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -Path "$Exe.sha256" -Value "$hash  School-Tally-Connector-Setup.exe" -Encoding ascii
  New-Item -ItemType Directory -Force -Path $WebDownloadDir | Out-Null
  Copy-Item $Exe (Join-Path $WebDownloadDir "School-Tally-Connector-Setup.exe") -Force
  Copy-Item "$Exe.sha256" (Join-Path $WebDownloadDir "School-Tally-Connector-Setup.exe.sha256") -Force
  $sizeMb = [math]::Round((Get-Item $Exe).Length / 1MB, 2)
  Write-Host "Installer ready: $Exe ($sizeMb MB)" -ForegroundColor Green
  Write-Host "SHA-256: $hash" -ForegroundColor Green
  Write-Host "Unsigned binary (set code-signing certificate with signtool.exe before public distribution)." -ForegroundColor Yellow
}
