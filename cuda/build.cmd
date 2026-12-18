@echo off
cd /d "%~dp0"
where cl >nul 2>&1
if errorlevel 1 call "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
cl /nologo /O2 /MT /EHsc /std:c++17 /Fe:worker.exe worker.cpp
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /EHsc /std:c++17 /Fe:colony.exe evolve.cpp
if errorlevel 1 exit /b 1
cl /nologo /O2 /MT /EHsc /std:c++17 /DACTIVE_EDGES /Fe:fast.exe evolve.cpp
if errorlevel 1 exit /b 1
call build-dev.cmd
if errorlevel 1 exit /b 1
call build-pulse.cmd
