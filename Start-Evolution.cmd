@echo off
cd /d "%~dp0"
title FlyCraft / FlyMind
if not exist cuda\development.generated.cjs node cuda\dev-host.cjs
node cuda\server.cjs --evolution %*
if errorlevel 1 pause
