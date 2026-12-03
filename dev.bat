@echo off
setlocal
title Garvi Screen Printing - PrintFlow ERP Dev Mode
echo ========================================================
echo   Garvi Screen Printing - PrintFlow ERP (Live Dev Mode)
echo ========================================================
echo.
echo [1/2] Starting local UI server on http://127.0.0.1:3000...
start "PrintFlow Dev Server" /MIN node "%~dp0dev_server.js"
timeout /t 1 /nobreak >nul
echo Local server started!
echo.
echo [2/2] Launching Garvi Screen Printing (PrintFlow ERP) in debug mode...
echo.
echo  - Edit any HTML, CSS, or JS in ui/
echo  - Press Ctrl+R or F5 inside the app to reload instantly!
echo  - Press F12 to inspect elements or view console logs!
echo.
echo ========================================================
cargo run --manifest-path "%~dp0src-tauri\Cargo.toml"

echo.
echo Cleaning up dev server...
taskkill /FI "WINDOWTITLE eq PrintFlow Dev Server*" /T /F >nul 2>&1
