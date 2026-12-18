@echo off
cd /d "%~dp0"
where cl >nul 2>&1
if errorlevel 1 call "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
node dev-host.cjs
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /EHsc /std:c++17 /Fe:development.exe development.generated.cpp
