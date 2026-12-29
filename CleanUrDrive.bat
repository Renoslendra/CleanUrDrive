@echo off
setlocal
title Clean Ur Drive v2.0 - Desktop GUI Launcher
pushd "%~dp0" || (
    echo [ERROR] Gagal berpindah ke direktori proyek.
    pause
    exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js tidak ditemukan di laptop ini.
    echo Silakan pasang Node.js LTS v20 ke atas dari https://nodejs.org lalu jalankan ulang CleanUrDrive.bat.
    popd
    pause
    exit /b 1
)

for /f "tokens=1 delims=v." %%v in ('node -v') do set "NODE_MAJOR=%%v"
if %NODE_MAJOR% LSS 20 (
    echo [ERROR] Node.js v20 atau lebih baru diperlukan. Versi terpasang terlalu lama.
    echo Silakan perbarui dari https://nodejs.org lalu jalankan ulang CleanUrDrive.bat.
    popd
    pause
    exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm tidak ditemukan pada PATH. Pastikan instalasi Node.js lengkap.
    popd
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/2] Memasang dependensi pertama kali...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Gagal memasang dependensi npm.
        popd
        pause
        exit /b 1
    )
)

if not exist "dist\client\index.html" (
    echo [2/2] Membangun aplikasi GUI Clean Ur Drive...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Gagal membangun aplikasi.
        popd
        pause
        exit /b 1
    )
)

if not exist "dist\server\app.js" (
    echo [2/2] Membangun server lokal Clean Ur Drive...
    call npm run build:server
    if errorlevel 1 (
        echo [ERROR] Gagal membangun server.
        popd
        pause
        exit /b 1
    )
)

echo Membuka Clean Ur Drive v2.0 dalam jendela aplikasi...
node dist\server\index.js --open
set "EXIT_CODE=%errorlevel%"
popd
pause
exit /b %EXIT_CODE%
