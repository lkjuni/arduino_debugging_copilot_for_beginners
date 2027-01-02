@echo off
setlocal
cd /d "%~dp0trace-v2"
if exist "D:\ProgramEnv\Python\python.exe" (
  "D:\ProgramEnv\Python\python.exe" studio.py --open
) else (
  python studio.py --open
)
if errorlevel 1 pause
