@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
set CODE=%ERRORLEVEL%
echo %CMDCMDLINE% | find /i "/c" >nul && pause
exit /b %CODE%
