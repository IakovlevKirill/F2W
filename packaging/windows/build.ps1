$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\..\.."
$root = (Get-Location).Path
$out = "$root\.local\windows"
New-Item -ItemType Directory -Force "$out\engine" | Out-Null
$zip = "$root\.local\node.zip"
Invoke-WebRequest -UseBasicParsing https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip -OutFile $zip
if ((Get-FileHash $zip).Hash -ne '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc') { throw 'Node SHA-256' }
Expand-Archive $zip "$root\.local" -Force
$node = "$root\.local\node-v24.24.0-win-x64"
Copy-Item "$node\node.exe" $out
Copy-Item "$node\LICENSE" "$out\NODE-LICENSE.txt"
Copy-Item LICENSE "$out\LICENSE.txt"
Copy-Item lib,package.json,desktop.js,maintenance.js,freshclam.conf -Destination "$out\engine" -Recurse -Force
npm ci --ignore-scripts
if ($LASTEXITCODE) {throw 'Network dependencies failed'}
& "$node\node.exe" packaging/bundle.mjs "$out\engine"
if ($LASTEXITCODE) {throw 'Transport bundle failed'}
Get-Content native\Language.swift -Encoding utf8 | Where-Object { ($_ -split '\|').Count -eq 5 } | Set-Content "$out\locale.txt" -Encoding UTF8
$fw = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
& "$fw\csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ /win32icon:packaging\windows\F2W.ico /out:"$out\F2W.exe" /r:"$fw\WPF\PresentationCore.dll" /r:"$fw\WPF\PresentationFramework.dll" /r:"$fw\WPF\WindowsBase.dll" /r:System.Xaml.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Net.Http.dll /resource:packaging\windows\Theme.xaml,Theme.xaml packaging\windows\Player.cs packaging\windows\Design.cs packaging\windows\Library.cs packaging\windows\Catalog.cs packaging\windows\App.cs packaging\windows\Updates.cs
if ($LASTEXITCODE) {throw 'WPF compile failed'}
& "$fw\csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ /out:"$out\F2WUpdater.exe" /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll packaging\windows\Apply.cs
if ($LASTEXITCODE) {throw 'Update helper compile failed'}
$compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (!(Test-Path $compiler)) { choco install innosetup -y --no-progress }
& $compiler packaging\windows\installer.iss
if ($LASTEXITCODE) {throw 'Installer compile failed'}
$portable = "$root\.local\F2W"
New-Item -ItemType Directory -Force $portable | Out-Null
Copy-Item "$out\*" $portable -Recurse -Force
New-Item -ItemType File -Force "$portable\portable.flag" | Out-Null
Copy-Item packaging\windows\Uninstall.cmd $portable
Compress-Archive -Path $portable -DestinationPath "$root\.local\F2W-0.8.1-Windows-x64.zip" -Force
