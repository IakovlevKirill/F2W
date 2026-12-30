$ErrorActionPreference = 'Stop'
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
foreach ($kind in @('setup','portable')) {
  $stage = New-Item -ItemType Directory -Path "$env:TEMP\F2W-ci-$kind"
  if ($kind -eq 'setup') {
    $location = "$env:LOCALAPPDATA\Programs\F2W"
    $state = "$env:LOCALAPPDATA\F2W"
    $file = "$stage\F2W-$version-Windows-x64-Setup.exe"
    Copy-Item '.local\F2W-Windows-x64.exe' $file
  } else {
    $location = (Resolve-Path .local\F2W).Path
    $state = "$location\F2W Data"
    $file = "$stage\F2W-$version-Windows-x64.zip"
    Copy-Item ".local\F2W-$version-Windows-x64.zip" $file
  }
  # Start from the last published updater, including its portable ZIP allowlist.
  $old = if ($kind -eq 'setup') {'F2W-0.8.1-Windows-x64-Setup.exe'} else {'F2W-0.8.1-Windows-x64.zip'}
  $hash = if ($kind -eq 'setup') {'171576dfe85e544455650343fd1a66200afeda98a721391673e10ef8a8b22bb6'} else {'425ecaaf955250befb3cd39d13dd3bbfe2b45e8de8a4087fcd2dd719ebc4e97e'}
  Invoke-WebRequest "https://github.com/IakovlevKirill/F2W/releases/download/v0.8.1/$old" -OutFile "$stage\$old" -MaximumRetryCount 2
  if ((Get-FileHash "$stage\$old").Hash -ne $hash) { throw 'Incorrect baseline digest' }
  if ($kind -eq 'setup') {
    $base = Start-Process "$stage\$old" -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -PassThru
    if (!$base.WaitForExit(60000) -or $base.ExitCode) { throw 'Baseline install failed' }
  } else {
    Expand-Archive "$stage\$old" "$stage\prior"
    $location = "$stage\prior\F2W"
    $state = "$location\F2W Data"
  }
  if ([Reflection.AssemblyName]::GetAssemblyName("$location\F2W.exe").Version.ToString(3) -ne '0.8.1') { throw 'Incorrect baseline version' }
  New-Item -ItemType Directory -Force $state | Out-Null
  Set-Content "$state\keep.txt" 'fixture'
  Copy-Item "$location\F2WUpdater.exe" $stage
  $digest = 'sha256:'+(Get-FileHash $file).Hash.ToLowerInvariant()
  $arguments = '"' + $location + '" 2147483645 ' + $version + ' ' + $kind + ' ' + $digest + ' --smoke'
  $runner = Start-Process "$stage\F2WUpdater.exe" -ArgumentList $arguments -PassThru
  if (!$runner.WaitForExit(90000) -or $runner.ExitCode) { throw "Update failed $kind" }
  if ((Get-Content "$state\keep.txt") -ne 'fixture') { throw 'Profile changed' }
  if (Test-Path $file) { throw 'Package was not consumed' }
  Write-Host "Verified update and relaunch: $kind"
}
