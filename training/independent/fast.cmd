@echo off
setlocal
cd /d "%~dp0"
call "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
set "PATH=%~dp1;%PATH%"
node optimize.cjs %2 general || exit /b 1
cl /nologo /O2 /MT /EHsc /std:c++20 /DINDEXED /Fe:%2.exe %2.cpp || exit /b 1
%2.exe --compile "%~1" || exit /b 1
copy /Y out.ptx %2-general.ptx >nul || exit /b 1
node optimize.cjs %2 staged || exit /b 1
%2.exe --compile "%~1" || exit /b 1
copy /Y out.ptx %2-staged.ptx >nul || exit /b 1
