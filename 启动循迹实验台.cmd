@echo off
setlocal
cd /d "%~dp0"
if exist "D:\ProgramEnv\Python\python.exe" (
  "D:\ProgramEnv\Python\python.exe" server.py --open
) else (
  python server.py --open
)
if errorlevel 1 pause
