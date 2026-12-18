@echo off
cd /d "%~dp0"
title FlyCraft / FlyMind
node cuda\server.cjs
if errorlevel 1 pause
