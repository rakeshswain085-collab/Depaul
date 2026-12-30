; Inno Setup 6 Script for De-Paul School Tally Connector
#define MyAppName "De-Paul School Tally Connector"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "De-Paul Senior Secondary School"
#define ServiceName "DePaulSchoolTallyConnector"

[Setup]
AppId={{D93F6D22-A3E4-478B-9F72-20261230DEPA}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\DePaulSchool\TallyConnector
DefaultGroupName={#MyAppName}
OutputDir=Output
OutputBaseFilename=School-Tally-Connector-Setup
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
UninstallDisplayIcon={app}\SchoolTallyConnector.Tray.exe

[Dirs]
Name: "{commonappdata}\DePaulSchool\TallyConnector"; Permissions: admins-full system-full authusers-modify
Name: "{commonappdata}\DePaulSchool\TallyConnector\logs"; Permissions: admins-full system-full authusers-modify

[Files]
Source: "publish\service\*"; DestDir: "{app}\service"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "publish\tray\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\SchoolTallyConnector.Tray.exe"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\SchoolTallyConnector.Tray.exe"
Name: "{commonstartup}\{#MyAppName}"; Filename: "{app}\SchoolTallyConnector.Tray.exe"

[Run]
Filename: "sc.exe"; Parameters: "stop {#ServiceName}"; Flags: runhidden waituntilterminated; Check: ServiceExists
Filename: "sc.exe"; Parameters: "delete {#ServiceName}"; Flags: runhidden waituntilterminated; Check: ServiceExists
Filename: "sc.exe"; Parameters: "create {#ServiceName} binPath= ""{app}\service\SchoolTallyConnector.Service.exe"" start= auto DisplayName= ""{#MyAppName} Service"""; Flags: runhidden waituntilterminated
Filename: "sc.exe"; Parameters: "failure {#ServiceName} reset= 86400 actions= restart/5000/restart/15000/restart/30000"; Flags: runhidden waituntilterminated
Filename: "sc.exe"; Parameters: "start {#ServiceName}"; Flags: runhidden waituntilterminated
Filename: "{app}\SchoolTallyConnector.Tray.exe"; Description: "Launch {#MyAppName} Setup Wizard"; Flags: nowait postinstall skipifsilent runasoriginaluser

[UninstallRun]
Filename: "sc.exe"; Parameters: "stop {#ServiceName}"; Flags: runhidden waituntilterminated
Filename: "sc.exe"; Parameters: "delete {#ServiceName}"; Flags: runhidden waituntilterminated

[Code]
function ServiceExists(): Boolean;
var ResultCode: Integer;
begin
  Result := Exec('sc.exe', 'query {#ServiceName}', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) and (ResultCode = 0);
end;
