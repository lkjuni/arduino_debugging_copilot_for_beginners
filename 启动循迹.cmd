@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo [1] V1 - Guided lab
echo [2] V2 - Circuit studio
echo [Q] Quit
choice /c 12Q /n /m "Select version [1/2/Q]: "
if errorlevel 3 exit /b 0
if errorlevel 2 (
  set "entry=trace-v2\studio.py"
) else (
  set "entry=server.py"
)
if exist "D:\ProgramEnv\Python\python.exe" (
  "D:\ProgramEnv\Python\python.exe" "%entry%" --open
) else (
  python "%entry%" --open
)
if errorlevel 1 pause
