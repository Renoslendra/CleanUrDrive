@echo off
title Clean Ur Drive - Optimasi Service (Paket C2) & Cache Sistem
echo Meminta izin Administrator Windows (UAC) untuk menjalankan optimasi Paket C2...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply_admin_optimizations.ps1"
echo.
pause
