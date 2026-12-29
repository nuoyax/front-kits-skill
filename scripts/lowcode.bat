@echo off
setlocal
set "ROOT=%~dp0.."
set "CMD=%~1"
if "%CMD%"=="" set "CMD=status"
set "PORTARG="
if not "%~2"=="" set "PORTARG=--port %~2"
node "%ROOT%\lowcode-studio\cli.js" %CMD% %PORTARG%
endlocal
