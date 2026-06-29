@echo off
title ECC Secure File Transfer System Launcher
color 0A

echo ===================================================
echo    ECC SECURE FILE TRANSFER SYSTEM - LAUNCHER
echo ===================================================
echo.

:: Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed! Please install Node.js to run this project.
    pause
    exit
)

echo [1/3] Starting Backend Server (Port 3000)...
start "ECC Backend Server" cmd /k "npm start"

echo [2/3] Starting Frontend Dashboard (Port 5173)...
cd src/admin/dashboard
start "ECC Frontend Dashboard" cmd /k "npm run dev"

echo [3/3] Opening Dashboard in Browser...
timeout /t 5 >nul
start http://localhost:5173

echo.
echo ===================================================
echo    SYSTEM IS RUNNING!
echo ===================================================
echo    - Backend: http://localhost:3000
echo    - Frontend: http://localhost:5173
echo.
echo    Don't close the popup windows!
echo    Press any key to exit this launcher (servers will keep running)...
pause >nul
