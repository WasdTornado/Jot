@echo off
setlocal
pushd "%~dp0.."
pwsh.exe -NoLogo -NoProfile -File "%~dp0windows-release.ps1"
set "result=%ERRORLEVEL%"
popd
if not "%result%"=="0" echo Jot build failed. See the error above.
pause
exit /b %result%
