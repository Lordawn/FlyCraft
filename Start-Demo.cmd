@echo off
cd /d "%~dp0"
node cuda/server.cjs --evolution --demo
if errorlevel 1 pause
