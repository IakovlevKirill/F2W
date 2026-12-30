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
