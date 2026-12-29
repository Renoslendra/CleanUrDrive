@echo off
setlocal
title Clean Ur Drive - Desktop GUI Launcher
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js tidak ditemukan di laptop ini.
    echo Silakan pasang Node.js LTS v20 ke atas dari https://nodejs.org lalu jalankan ulang CleanUrDrive.bat.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/2] Memasang dependensi pertama kali...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Gagal memasang dependensi npm.
        pause
        exit /b 1
    )
)

if not exist "dist\client\index.html" (
    echo [2/2] Membangun aplikasi GUI Clean Ur Drive...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Gagal membangun aplikasi.
        pause
        exit /b 1
    )
)

if not exist "dist\server\index.js" (
    echo [2/2] Membangun server lokal Clean Ur Drive...
    call npm run build:server
    if errorlevel 1 (
        echo [ERROR] Gagal membangun server.
        pause
        exit /b 1
    )
)

echo Membuka Clean Ur Drive dalam jendela aplikasi...
node dist\server\index.js --open
pause
