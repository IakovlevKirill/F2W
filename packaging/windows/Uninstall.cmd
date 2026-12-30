@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "portable.flag" exit /b 1
echo F2W Portable - permanently delete this copy, settings and F2W videos?
echo Original imports are kept. Close F2W before continuing.
choice /C NY /N /M "N = cancel, Y = delete: "
if not errorlevel 2 exit /b 0
tasklist /FI "IMAGENAME eq F2W.exe" | find /I "F2W.exe" >nul && (echo Close F2W first. & pause & exit /b 1)
if exist "F2W Data" (
  cd "F2W Data" || exit /b 1
  "..\node.exe" "..\engine\maintenance.js" --purge-confirmed || (pause & exit /b 1)
  if exist preferences.json del preferences.json
  cd ..
  rmdir "F2W Data" 2>nul
)
del /Q "F2WUpdater.exe" "F2W.exe" "node.exe" "locale.txt" "LICENSE.txt" "NODE-LICENSE.txt"
del /Q "engine\desktop.js" "engine\package.json" "engine\maintenance.js" "engine\freshclam.conf"
del /Q "engine\lib\agents.js"
del /Q "engine\lib\network.js"
del /Q "engine\lib\boom.js"
del /Q "engine\lib\catalog.js"
del /Q "engine\lib\download.js"
del /Q "engine\lib\library.js"
del /Q "engine\lib\location.js"
del /Q "engine\lib\names.js"
del /Q "engine\lib\net.js"
del /Q "engine\lib\playback.js"
del /Q "engine\lib\providers.js"
del /Q "engine\lib\saved.js"
del /Q "engine\lib\search.js"
del /Q "engine\lib\storage.js"
del /Q "engine\lib\update.js"
del /Q "engine\lib\tools.js"
del /Q "engine\lib\verify.js"
rmdir engine\lib 2>nul
rmdir engine 2>nul
del portable.flag
(goto) 2>nul & del "%~f0"
