@echo off
title Clean Ur Drive - Monitor Task Manager Otomatis
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0monitor-taskmanager.ps1"
