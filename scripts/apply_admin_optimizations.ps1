<#
.SYNOPSIS
    Optimasi Service Background (Paket C2) & Pembersihan Cache NVIDIA/Windows Temp (Memerlukan Hak Administrator).
.DESCRIPTION
    Mengubah service background berat/bloatware dari Automatic menjadi Manual agar tidak
    menyedot RAM otomatis setiap menyalakan laptop (bisa dinyalakan lagi kapan saja),
    serta membersihkan cache installer NVIDIA lama & C:\Windows\Temp.
    Kontrol kipas & performa ASUS (ArmouryCrateService, ASUSOptimization) TIDAK dimatikan.
#>

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[INFO] Skrip ini memerlukan hak Administrator (UAC) untuk mengubah service & folder sistem." -ForegroundColor Yellow
    Write-Host "       Silakan klik 'Yes' pada jendela konfirmasi Windows (UAC) jika muncul." -ForegroundColor Yellow
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Wait
    exit 0
}

$logFile = Join-Path $PSScriptRoot "admin_optimization_result.log"
Start-Transcript -Path $logFile -Force | Out-Null

Write-Host "==========================================================================" -ForegroundColor Cyan
Write-Host " CLEAN UR DRIVE - OPTIMASI SERVICE (PAKET C2) & CACHE SISTEM (ADMIN)" -ForegroundColor Cyan
Write-Host "==========================================================================" -ForegroundColor Cyan

# 1. Change approved heavy/bloatware services from Auto -> Manual and stop them safely
$servicesToManual = @(
    @{ Name = "NativePushService";       Desc = "Wondershare Native Push Service (bloatware)" },
    @{ Name = "CloudflareWARP";          Desc = "Cloudflare WARP (startup app sudah disabled)" },
    @{ Name = "GlideXNearService";       Desc = "ASUS GlideX Near Service" },
    @{ Name = "GlideXRemoteService";     Desc = "ASUS GlideX Remote Service" },
    @{ Name = "GlideXService";           Desc = "ASUS GlideX Service" },
    @{ Name = "GlideXServiceExt";        Desc = "ASUS GlideX Service Extension" },
    @{ Name = "postgresql-x64-16";       Desc = "PostgreSQL 16 (ubah ke Manual; nyalakan saat coding saja)" },
    @{ Name = "Aura Wallpaper Service";  Desc = "ASUS Aura Wallpaper (efek wallpaper saja)" },
    @{ Name = "ROG Live Service";        Desc = "ASUS ROG Live Service (sinkronisasi efek visual)" },
    @{ Name = "McAfee WebAdvisor";       Desc = "McAfee WebAdvisor (bloatware - disarankan uninstall juga)" }
)

Write-Host ""
Write-Host "--- 1. Mengubah Service Non-Esensial ke Manual & Menghentikan Proses ---" -ForegroundColor Yellow
foreach ($s in $servicesToManual) {
    $svc = Get-Service -Name $s.Name -ErrorAction SilentlyContinue
    if ($null -eq $svc) {
        Write-Host ("  [SKIP-NA] {0,-26} | Tidak ditemukan" -f $s.Name) -ForegroundColor DarkGray
        continue
    }
    try {
        Set-Service -Name $s.Name -StartupType Manual -ErrorAction Stop
        if ($svc.Status -eq 'Running') {
            Stop-Service -Name $s.Name -Force -ErrorAction SilentlyContinue
        }
        $afterSvc = Get-Service -Name $s.Name -ErrorAction SilentlyContinue
        Write-Host ("  [OK     ] {0,-26} | StartMode -> Manual | Status: {1}" -f $s.Name, $afterSvc.Status) -ForegroundColor Green
    } catch {
        Write-Host ("  [WARN   ] {0,-26} | Gagal ubah: {1}" -f $s.Name, $_.Exception.Message) -ForegroundColor Red
    }
}

# 2. Clean system-level NVIDIA installer caches & Windows Temp (part of approved Package A)
Write-Host ""
Write-Host "--- 2. Membersihkan Cache Installer NVIDIA & Windows Temp ---" -ForegroundColor Yellow
$sysCaches = @(
    @{ Label = "NVIDIA Downloader (ProgramData)"; Path = "C:\ProgramData\NVIDIA Corporation\Downloader" },
    @{ Label = "NVIDIA Installer2 (Program Files)"; Path = "C:\Program Files\NVIDIA Corporation\Installer2" },
    @{ Label = "Windows Temp (C:\Windows\Temp)"; Path = "C:\Windows\Temp" }
)

foreach ($c in $sysCaches) {
    if (-not (Test-Path -LiteralPath $c.Path)) {
        Write-Host ("  [SKIP-NA] {0}" -f $c.Label) -ForegroundColor DarkGray
        continue
    }
    $before = (Get-ChildItem -LiteralPath $c.Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
    if ($null -eq $before) { $before = 0 }
    Get-ChildItem -LiteralPath $c.Path -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem -LiteralPath $c.Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
    if ($null -eq $after) { $after = 0 }
    $freedMB = [math]::Round([math]::Max(0, $before - $after) / 1MB, 1)
    Write-Host ("  [CLEANED] {0,-38} | Bebas: {1,7:N1} MB" -f $c.Label, $freedMB) -ForegroundColor Green
}

Write-Host ""
Write-Host "--- 3. Mengosongkan DNS Cache ---" -ForegroundColor Yellow
ipconfig /flushdns | Out-Null
Write-Host "  [OK     ] DNS Cache dibersihkan." -ForegroundColor Green

Write-Host ""
Write-Host "Selesai! Log tersimpan di: $logFile" -ForegroundColor Cyan
Stop-Transcript | Out-Null
