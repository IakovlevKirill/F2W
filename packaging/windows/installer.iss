[Setup]
AppId=F2W.LocalCinema
AppName=F2W
AppVersion=0.7.0
DefaultDirName={localappdata}\Programs\F2W
DefaultGroupName=F2W
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
DisableProgramGroupPage=yes
OutputDir=..\..\.local
OutputBaseFilename=F2W-Windows-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
SetupIconFile=F2W.ico
UninstallDisplayIcon={app}\F2W.exe
LicenseFile=..\..\LICENSE
AppMutex=F2WDesktop
[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"
[Files]
Source: "..\..\.local\windows\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{group}\F2W"; Filename: "{app}\F2W.exe"
Name: "{group}\Uninstall F2W"; Filename: "{uninstallexe}"
[Run]
Filename: "{app}\F2W.exe"; Description: "F2W"; Flags: nowait postinstall skipifsilent
[Code]
var Full: Boolean;
function InitializeUninstall(): Boolean;
var reply: Integer; question: String;
begin
  Full := False;
  Result := True;
  if UninstallSilent then exit;
  question := 'Permanently erase the F2W library, tools and settings as well? No keeps your data. Original imports are untouched.';
  if ActiveLanguage='ru' then question := 'Удалить также видео F2W, инструменты и настройки безвозвратно? «Нет» сохранит данные. Оригиналы импорта останутся на месте.';
  reply := MsgBox(question, mbConfirmation, MB_YESNOCANCEL or MB_DEFBUTTON2);
  Result := reply <> IDCANCEL;
  Full := reply = IDYES;
end;
procedure CurUninstallStepChanged(Step: TUninstallStep);
var code: Integer; root: String;
begin
  if Full and (Step=usUninstall) then begin
    root := ExpandConstant('{localappdata}\F2W');
    if DirExists(root) then begin
      if not Exec(ExpandConstant('{app}\node.exe'), ExpandConstant('"{app}\engine\maintenance.js" --purge-confirmed'),root,SW_HIDE,ewWaitUntilTerminated,code) or (code<>0)
      then MsgBox('Data cleanup incomplete. Check your F2W library.',mbError,MB_OK)
      else begin
        DeleteFile(root+'\preferences.json');
        RemoveDir(root);
      end;
    end;
  end;
end;
