<#
.SYNOPSIS
    Clean Ur Drive - Monitor Performa Task Manager Otomatis (CPU, RAM, Pagefile, Disk, Top Proses).
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\monitor-taskmanager.ps1 -Once
    Menampilkan satu laporan snapshot lengkap performa sistem saat ini.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\monitor-taskmanager.ps1
    Menjalankan pemantauan otomatis live setiap 3 detik (tekan Ctrl+C untuk berhenti).
#>
param(
    [switch]$Once,
    [ValidateRange(1, 3600)]
    [int]$IntervalSeconds = 3,
    [ValidateRange(1, 100)]
    [int]$TopProcesses = 12
)

$ErrorActionPreference = 'SilentlyContinue'

function Show-Bar {
    param([double]$Percent, [int]$Width = 24)
    if ([double]::IsNaN($Percent) -or [double]::IsInfinity($Percent)) { $Percent = 0 }
    $clamped = [math]::Max(0, [math]::Min(100, $Percent))
    $filled = [math]::Round(($clamped / 100) * $Width)
    $empty = $Width - $filled
    return "[" + ("#" * $filled) + ("-" * $empty) + "]"
}

function Get-StatusColor {
    param([double]$Percent)
    if ($Percent -ge 85) { return "Red" }
    if ($Percent -ge 70) { return "Yellow" }
    return "Green"
}

function Render-Dashboard {
    $os = Get-CimInstance Win32_OperatingSystem
    $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
    $disks = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"
    $pf = Get-CimInstance Win32_PageFileUsage | Select-Object -First 1

    if ($null -eq $os) {
        Write-Host "Tidak dapat membaca metrik sistem (pastikan dijalankan di PowerShell Windows biasa)." -ForegroundColor Red
        return
    }

    $totRamKB = [double]$os.TotalVisibleMemorySize
    $freeRamKB = [double]$os.FreePhysicalMemory
    $usedRamKB = [math]::Max(0, $totRamKB - $freeRamKB)
    $totRamGB = [math]::Round($totRamKB / 1MB, 2)
    $freeRamGB = [math]::Round($freeRamKB / 1MB, 2)
    $usedRamGB = [math]::Round($usedRamKB / 1MB, 2)
    $ramPct = if ($totRamKB -gt 0) { [math]::Round(($usedRamKB / $totRamKB) * 100, 1) } else { 0 }

    $totVirtGB = [math]::Round($os.TotalVirtualMemorySize / 1MB, 2)
    $freeVirtGB = [math]::Round($os.FreeVirtualMemory / 1MB, 2)
    $usedVirtGB = [math]::Round($totVirtGB - $freeVirtGB, 2)
    $cpuLoad = if ($null -ne $cpu -and $null -ne $cpu.LoadPercentage) { [double]$cpu.LoadPercentage } else { 0 }
    $cpuName = if ($null -ne $cpu -and $cpu.Name) { $cpu.Name.Trim() } else { "CPU" }
    $uptime = if ($null -ne $os.LastBootUpTime) { (Get-Date) - $os.LastBootUpTime } else { [TimeSpan]::Zero }

    if (-not $Once) { Clear-Host }
    $nowStr = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

    Write-Host "============================================================================" -ForegroundColor Cyan
    Write-Host "  CLEAN UR DRIVE - MONITOR TASK MANAGER OTOMATIS   |   $nowStr" -ForegroundColor Cyan
    Write-Host "============================================================================" -ForegroundColor Cyan
    Write-Host ("  OS     : {0} (Build {1}) | Uptime: {2}d {3}h {4}m" -f $os.Caption, $os.BuildNumber, $uptime.Days, $uptime.Hours, $uptime.Minutes)
    Write-Host ("  CPU    : {0}" -f $cpuName)

    $cpuColor = Get-StatusColor $cpuLoad
    Write-Host -NoNewline "  CPU    : "
    Write-Host ("{0} {1,5:N1}%" -f (Show-Bar $cpuLoad), $cpuLoad) -ForegroundColor $cpuColor

    $ramColor = Get-StatusColor $ramPct
    Write-Host -NoNewline "  RAM    : "
    Write-Host ("{0} {1,5:N1}%  ({2:N2} GB / {3:N2} GB terpakai | {4:N2} GB bebas)" -f (Show-Bar $ramPct), $ramPct, $usedRamGB, $totRamGB, $freeRamGB) -ForegroundColor $ramColor

    if ($pf) {
        Write-Host ("  Commit : {0:N2} GB / {1:N2} GB  |  Pagefile: {2:N1} GB dialokasikan (pakai: {3} MB)" -f $usedVirtGB, $totVirtGB, ($pf.AllocatedBaseSize/1024), $pf.CurrentUsage) -ForegroundColor Gray
    }

    Write-Host ""
    Write-Host "  PENYIMPANAN (DISK)" -ForegroundColor Cyan
    foreach ($d in $disks) {
        $sizeGB = [math]::Round($d.Size / 1GB, 2)
        $freeGB = [math]::Round($d.FreeSpace / 1GB, 2)
        $usedGB = [math]::Round(($d.Size - $d.FreeSpace) / 1GB, 2)
        $dPct = if ($d.Size -gt 0) { [math]::Round((($d.Size - $d.FreeSpace) / $d.Size) * 100, 1) } else { 0 }
        $dColor = Get-StatusColor $dPct
        Write-Host -NoNewline ("  {0,-6} : " -f "$($d.DeviceID) ($($d.VolumeName))")
        Write-Host ("{0} {1,5:N1}%  ({2:N2} GB / {3:N2} GB | {4:N2} GB bebas)" -f (Show-Bar $dPct), $dPct, $usedGB, $sizeGB, $freeGB) -ForegroundColor $dColor
    }

    # Automated Health Alerts
    $alerts = @()
    if ($ramPct -ge 80) { $alerts += "RAM tinggi ($ramPct%) - tutup tab browser / aplikasi background tak terpakai." }
    if ($cpuLoad -ge 80) { $alerts += "CPU tinggi ($cpuLoad%) - periksa proses paling atas di bawah." }
    foreach ($d in $disks) {
        $dPct = if ($d.Size -gt 0) { [math]::Round((($d.Size - $d.FreeSpace) / $d.Size) * 100, 1) } else { 0 }
        if ($dPct -ge 85) { $alerts += "Disk $($d.DeviceID) hampir penuh ($dPct%) - disarankan bersihkan cache." }
    }
    if ($alerts.Count -gt 0) {
        Write-Host ""
        Write-Host "  PERINGATAN OTOMATIS:" -ForegroundColor Red
        foreach ($a in $alerts) { Write-Host "  ! $a" -ForegroundColor Yellow }
    } else {
        Write-Host ""
        Write-Host "  STATUS : Kondisi CPU, RAM, dan Disk dalam batas sehat." -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "  TOP $TopProcesses APLIKASI PEMAKAN RAM (DIKELOMPOKKAN SEPERTI TASK MANAGER)" -ForegroundColor Cyan
    Write-Host ("  {0,-28} {1,6} {2,11} {3,12} {4,10}" -f "Aplikasi", "Proses", "RAM (MB)", "Commit (MB)", "CPU (dtk)") -ForegroundColor DarkGray
    Write-Host ("  " + ("-" * 71)) -ForegroundColor DarkGray

    $grouped = Get-Process | Group-Object ProcessName | ForEach-Object {
        [PSCustomObject]@{
            App       = $_.Name
            Count     = $_.Count
            RAM_MB    = [math]::Round((($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB), 1)
            Commit_MB = [math]::Round((($_.Group | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB), 1)
            CPU_s     = [math]::Round((($_.Group | Measure-Object CPU -Sum).Sum), 1)
        }
    } | Sort-Object RAM_MB -Descending | Select-Object -First $TopProcesses

    foreach ($g in $grouped) {
        $rowColor = if ($g.RAM_MB -ge 500) { "Yellow" } else { "White" }
        Write-Host ("  {0,-28} {1,6} {2,11:N1} {3,12:N1} {4,10:N1}" -f $g.App, $g.Count, $g.RAM_MB, $g.Commit_MB, $g.CPU_s) -ForegroundColor $rowColor
    }

    Write-Host "============================================================================" -ForegroundColor Cyan
    if (-not $Once) {
        Write-Host "  Auto-refresh setiap $IntervalSeconds detik | Tekan Ctrl+C untuk keluar." -ForegroundColor DarkGray
    }
}

if ($Once) {
    Render-Dashboard
} else {
    while ($true) {
        Render-Dashboard
        Start-Sleep -Seconds $IntervalSeconds
    }
}
