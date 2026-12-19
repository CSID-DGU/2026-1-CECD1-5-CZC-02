@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0backup.ps1" %*
set CODE=%ERRORLEVEL%
echo %CMDCMDLINE% | find /i "/c" >nul && pause
exit /b %CODE%
