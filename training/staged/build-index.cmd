@echo off
setlocal
cd /d "%~dp0"
where cl >nul 2>&1
if errorlevel 1 call "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
cl /nologo /O2 /MT /EHsc /std:c++17 /DINDEXED /Fe:indexed.exe full.cpp || exit /b 1
set "PATH=%~dp1;%PATH%"
indexed.exe --compile "%~1"
