<#
.SYNOPSIS
    Optimasi Service Background (Paket C2) & Pembersihan Cache NVIDIA/Windows Temp (Memerlukan Hak Administrator).
.DESCRIPTION
    Mengubah service background berat/bloatware dari Automatic menjadi Manual agar tidak
    menyedot RAM otomatis setiap menyalakan laptop (bisa dinyalakan lagi kapan saja),
    serta membersihkan cache installer NVIDIA lama & Windows Temp dengan traversal anti-reparse-point.
    Kontrol kipas & performa ASUS (ArmouryCrateService, ASUSOptimization) TIDAK dimatikan.
#>

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[INFO] Skrip ini memerlukan hak Administrator (UAC) untuk mengubah service & folder sistem." -ForegroundColor Yellow
    Write-Host "       Silakan klik 'Yes' pada jendela konfirmasi Windows (UAC) jika muncul." -ForegroundColor Yellow
    $escapedSelf = $PSCommandPath.Replace('`', '``').Replace('$', '`$').Replace('"', '`"')
    try {
        $proc = Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$escapedSelf`"" -Wait -PassThru -ErrorAction Stop
        exit $proc.ExitCode
    } catch {
        Write-Host "[INFO] Elevasi Administrator dibatalkan atau gagal: $($_.Exception.Message)" -ForegroundColor Red
        exit 1
    }
}

function Test-PathHasReparseAncestor {
    param([string]$DirPath)
    $cur = New-Object System.IO.DirectoryInfo($DirPath)
    while ($null -ne $cur) {
        if ($cur.Exists -and (($cur.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0)) {
            return $true
        }
        $cur = $cur.Parent
    }
    return $false
}

function Clear-DirNoReparse {
    param(
        [string]$Root,
        [bool]$SkipReadOnlyMutation = $false
    )
    if (-not (Test-Path -LiteralPath $Root)) { return 0L }
    if (Test-PathHasReparseAncestor -DirPath $Root) { return 0L }
    $rootInfo = New-Object System.IO.DirectoryInfo($Root)
    $freed = 0L
    $subdirs = New-Object System.Collections.Generic.List[string]
    $stack = New-Object System.Collections.Generic.Stack[System.IO.DirectoryInfo]
    $stack.Push($rootInfo)
    while ($stack.Count -gt 0) {
        $cur = $stack.Pop()
        try {
            foreach ($fi in $cur.EnumerateFiles()) {
                if (($fi.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
                try {
                    $len = $fi.Length
                    if (-not $SkipReadOnlyMutation -and (($fi.Attributes -band [System.IO.FileAttributes]::ReadOnly) -ne 0)) {
                        $fi.Attributes = $fi.Attributes -band (-bnot [System.IO.FileAttributes]::ReadOnly)
                    }
                    $fi.Delete()
                    $freed += $len
                } catch {}
            }
            foreach ($sub in $cur.EnumerateDirectories()) {
                if (($sub.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
                $subdirs.Add($sub.FullName)
                $stack.Push($sub)
            }
        } catch {}
    }
    $subdirs.Sort([Comparison[string]]{ param($a, $b) $b.Length.CompareTo($a.Length) })
    foreach ($d in $subdirs) {
        try { [System.IO.Directory]::Delete($d, $false) } catch {}
    }
    return $freed
}

$logFile = Join-Path $PSScriptRoot "admin_optimization_result.log"
$backupFile = Join-Path $PSScriptRoot "admin_service_backups.json"
$transcriptStarted = $false

try {
    try {
        Start-Transcript -Path $logFile -Force | Out-Null
        $transcriptStarted = $true
    } catch {
        $logFile = Join-Path $env:TEMP "cud_admin_optimization_result.log"
        Start-Transcript -Path $logFile -Force | Out-Null
        $transcriptStarted = $true
    }

    Write-Host "==========================================================================" -ForegroundColor Cyan
    Write-Host " CLEAN UR DRIVE - OPTIMASI SERVICE (PAKET C2) & CACHE SISTEM (ADMIN)" -ForegroundColor Cyan
    Write-Host "==========================================================================" -ForegroundColor Cyan

    # 1. Change approved heavy/bloatware services from Auto -> Manual (never upgrade Disabled -> Manual)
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

    $backups = @{}
    if (Test-Path -LiteralPath $backupFile) {
        try {
            $existing = Get-Content -LiteralPath $backupFile -Raw -Encoding UTF8 | ConvertFrom-Json
            foreach ($prop in $existing.PSObject.Properties) {
                $backups[$prop.Name] = $prop.Value
            }
        } catch {}
    }

    Write-Host ""
    Write-Host "--- 1. Mengubah Service Non-Esensial ke Manual & Menghentikan Proses ---" -ForegroundColor Yellow
    foreach ($s in $servicesToManual) {
        $escapedName = $s.Name.Replace("'", "''")
        $cim = Get-CimInstance Win32_Service -Filter "Name='$escapedName'" -ErrorAction SilentlyContinue
        if ($null -eq $cim) {
            Write-Host ("  [SKIP-NA] {0,-26} | Tidak ditemukan" -f $s.Name) -ForegroundColor DarkGray
            continue
        }
        if ($cim.StartMode -eq 'Disabled' -or $cim.StartMode -eq 'Manual') {
            Write-Host ("  [SKIP   ] {0,-26} | Sudah {1}" -f $s.Name, $cim.StartMode) -ForegroundColor DarkGray
            continue
        }
        try {
            if (-not $backups.ContainsKey($s.Name)) {
                $backups[$s.Name] = @{
                    serviceName = $s.Name
                    originalStartMode = "$($cim.StartMode)"
                    savedAt = (Get-Date).ToString("o")
                }
            }
            Set-Service -Name $s.Name -StartupType Manual -ErrorAction Stop
            if ($cim.State -eq 'Running') {
                Stop-Service -Name $s.Name -Force -ErrorAction SilentlyContinue
            }
            $afterSvc = Get-Service -Name $s.Name -ErrorAction SilentlyContinue
            $statusText = if ($null -ne $afterSvc) { "$($afterSvc.Status)" } else { "Unknown" }
            Write-Host ("  [OK     ] {0,-26} | StartMode -> Manual | Status: {1}" -f $s.Name, $statusText) -ForegroundColor Green
        } catch {
            Write-Host ("  [WARN   ] {0,-26} | Gagal ubah: {1}" -f $s.Name, $_.Exception.Message) -ForegroundColor Red
        }
    }

    if ($backups.Count -gt 0) {
        try {
            $backups | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $backupFile -Encoding UTF8
        } catch {}
    }

    # 2. Clean system-level NVIDIA installer caches & Windows Temp with anti-reparse-point traversal
    Write-Host ""
    Write-Host "--- 2. Membersihkan Cache Installer NVIDIA & Windows Temp ---" -ForegroundColor Yellow
    $sysCaches = @(
        @{ Label = "NVIDIA Downloader (ProgramData)"; Path = (Join-Path $env:ProgramData "NVIDIA Corporation\Downloader"); SkipRO = $false },
        @{ Label = "NVIDIA Installer2 (Program Files)"; Path = (Join-Path $env:ProgramFiles "NVIDIA Corporation\Installer2"); SkipRO = $false },
        @{ Label = "Windows Temp (SystemRoot\Temp)"; Path = (Join-Path $env:SystemRoot "Temp"); SkipRO = $true }
    )

    foreach ($c in $sysCaches) {
        if (-not (Test-Path -LiteralPath $c.Path)) {
            Write-Host ("  [SKIP-NA] {0}" -f $c.Label) -ForegroundColor DarkGray
            continue
        }
        if (Test-PathHasReparseAncestor -DirPath $c.Path) {
            Write-Host ("  [GUARD  ] {0} | Dilewati (ReparsePoint terdeteksi)" -f $c.Label) -ForegroundColor Red
            continue
        }
        $freedBytes = Clear-DirNoReparse -Root $c.Path -SkipReadOnlyMutation $c.SkipRO
        $freedMB = [math]::Round($freedBytes / 1MB, 1)
        Write-Host ("  [CLEANED] {0,-38} | Bebas: {1,7:N1} MB" -f $c.Label, $freedMB) -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "--- 3. Mengosongkan DNS Cache ---" -ForegroundColor Yellow
    ipconfig /flushdns | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  [OK     ] DNS Cache dibersihkan." -ForegroundColor Green
    } else {
        Write-Host "  [WARN   ] ipconfig /flushdns gagal (exit $LASTEXITCODE)." -ForegroundColor Red
    }

    Write-Host ""
    Write-Host "Selesai! Log tersimpan di: $logFile" -ForegroundColor Cyan
} finally {
    if ($transcriptStarted) {
        Stop-Transcript | Out-Null
    }
}
