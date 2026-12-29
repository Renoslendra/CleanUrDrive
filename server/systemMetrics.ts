import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  DiskDriveMetric,
  HealthAlert,
  ProcessGroupMetric,
  SystemSnapshot,
  TrimRamResult,
} from '../shared/types.js';

const execFileAsync = promisify(execFile);

function encodePowerShell(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64');
}

export async function runPowerShellJson<T>(script: string, timeoutMs = 12000): Promise<T> {
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowerShell(script)],
    { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }
  );
  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new Error('Empty PowerShell output');
  }
  return JSON.parse(trimmed) as T;
}

export function computeHealthAlerts(
  ramUsedPct: number,
  cpuLoadPct: number,
  drives: DiskDriveMetric[],
  pagefileAllocatedMB = 0
): HealthAlert[] {
  const alerts: HealthAlert[] = [];

  if (ramUsedPct >= 80) {
    alerts.push({
      code: 'HIGH_RAM',
      severity: ramUsedPct >= 90 ? 'critical' : 'warning',
      messageId: `Pemakaian RAM tinggi (${ramUsedPct.toFixed(1)}%). Tutup tab browser tak terpakai atau klik "Legakan RAM".`,
      messageEn: `High RAM usage (${ramUsedPct.toFixed(1)}%). Close unused browser tabs or click "Free RAM".`,
    });
  }

  if (cpuLoadPct >= 80) {
    alerts.push({
      code: 'HIGH_CPU',
      severity: cpuLoadPct >= 92 ? 'critical' : 'warning',
      messageId: `Beban CPU tinggi (${cpuLoadPct.toFixed(0)}%). Periksa aplikasi teratas di tabel proses.`,
      messageEn: `High CPU load (${cpuLoadPct.toFixed(0)}%). Check the top apps in the process table.`,
    });
  }

  for (const drive of drives) {
    if (drive.usedPct >= 85) {
      alerts.push({
        code: 'HIGH_DISK',
        severity: drive.usedPct >= 92 ? 'critical' : 'warning',
        messageId: `Penyimpanan ${drive.id} hampir penuh (${drive.usedPct.toFixed(1)}%). Jalankan Pembersih Disk untuk membebaskan cache aman.`,
        messageEn: `Drive ${drive.id} is nearly full (${drive.usedPct.toFixed(1)}%). Run Disk Cleaner to reclaim safe caches.`,
      });
    }
  }

  if (pagefileAllocatedMB >= 12288) {
    const gb = (pagefileAllocatedMB / 1024).toFixed(1);
    alerts.push({
      code: 'HIGH_PAGEFILE',
      severity: 'warning',
      messageId: `File pagefile.sys cukup besar (${gb} GB) akibat beban memori. Restart setelah optimasi startup akan menyusutkannya.`,
      messageEn: `Windows pagefile.sys is large (${gb} GB) due to memory pressure. Restarting after startup optimization helps shrink it.`,
    });
  }

  return alerts;
}

export function computeHealthScore(
  ramUsedPct: number,
  cpuLoadPct: number,
  drives: DiskDriveMetric[]
): number {
  let score = 100;

  if (ramUsedPct > 65) {
    score -= Math.min(35, Math.round((ramUsedPct - 65) * 1.1));
  }
  if (cpuLoadPct > 50) {
    score -= Math.min(25, Math.round((cpuLoadPct - 50) * 0.6));
  }
  const worstDisk = drives.reduce((max, d) => Math.max(max, d.usedPct), 0);
  if (worstDisk > 70) {
    score -= Math.min(30, Math.round((worstDisk - 70) * 1.2));
  }

  return Math.max(10, Math.min(100, score));
}

interface RawMetricsPayload {
  osCaption: string;
  osBuild: string;
  cpuName: string;
  cpuLoadPct: number;
  ramTotalKB: number;
  ramFreeKB: number;
  commitTotalKB: number;
  commitFreeKB: number;
  pagefileAllocatedMB: number;
  pagefileCurrentMB: number;
  uptimeSeconds: number;
  drives: Array<{ id: string; label: string; totalBytes: number; freeBytes: number }>;
  topProcesses: ProcessGroupMetric[];
}

const COLLECT_METRICS_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$pf = Get-CimInstance Win32_PageFileUsage | Select-Object -First 1
$disks = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
  @{
    id = $_.DeviceID
    label = if ($_.VolumeName) { $_.VolumeName } else { 'Local Disk' }
    totalBytes = [int64]$_.Size
    freeBytes = [int64]$_.FreeSpace
  }
})
$procs = @(Get-Process | Group-Object ProcessName | ForEach-Object {
  [PSCustomObject]@{
    name = $_.Name
    instances = $_.Count
    workingSetMB = [math]::Round((($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB), 1)
    commitMB = [math]::Round((($_.Group | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB), 1)
    cpuSeconds = [math]::Round((($_.Group | Measure-Object CPU -Sum).Sum), 1)
  }
} | Sort-Object workingSetMB -Descending | Select-Object -First 15)
$uptimeSec = if ($os.LastBootUpTime) { [int64]((Get-Date) - $os.LastBootUpTime).TotalSeconds } else { 0 }
@{
  osCaption = if ($os.Caption) { $os.Caption.Trim() } else { 'Windows' }
  osBuild = if ($os.BuildNumber) { "$($os.BuildNumber)" } else { '' }
  cpuName = if ($cpu.Name) { $cpu.Name.Trim() } else { 'CPU' }
  cpuLoadPct = if ($null -ne $cpu.LoadPercentage) { [double]$cpu.LoadPercentage } else { 0 }
  ramTotalKB = [int64]$os.TotalVisibleMemorySize
  ramFreeKB = [int64]$os.FreePhysicalMemory
  commitTotalKB = [int64]$os.TotalVirtualMemorySize
  commitFreeKB = [int64]$os.FreeVirtualMemory
  pagefileAllocatedMB = if ($pf) { [int]$pf.AllocatedBaseSize } else { 0 }
  pagefileCurrentMB = if ($pf) { [int]$pf.CurrentUsage } else { 0 }
  uptimeSeconds = $uptimeSec
  drives = $disks
  topProcesses = $procs
} | ConvertTo-Json -Depth 4 -Compress
`;

let cachedSnapshot: { data: SystemSnapshot; fetchedAt: number } | null = null;
let inflightSnapshot: Promise<SystemSnapshot> | null = null;
const CACHE_TTL_MS = 2000;

export async function collectSystemSnapshot(forceFresh = false): Promise<SystemSnapshot> {
  const now = Date.now();
  if (!forceFresh && cachedSnapshot && now - cachedSnapshot.fetchedAt < CACHE_TTL_MS) {
    return cachedSnapshot.data;
  }
  if (inflightSnapshot) {
    return inflightSnapshot;
  }

  inflightSnapshot = (async () => {
    try {
      const raw = await runPowerShellJson<RawMetricsPayload>(COLLECT_METRICS_PS, 10000);
      const ramTotalBytes = raw.ramTotalKB > 0 ? raw.ramTotalKB * 1024 : os.totalmem();
      const ramFreeBytes = raw.ramTotalKB > 0 ? raw.ramFreeKB * 1024 : os.freemem();
      const ramUsedBytes = Math.max(0, ramTotalBytes - ramFreeBytes);
      const ramUsedPct = ramTotalBytes > 0 ? Number(((ramUsedBytes / ramTotalBytes) * 100).toFixed(1)) : 0;

      const commitTotalBytes = raw.commitTotalKB * 1024;
      const commitFreeBytes = raw.commitFreeKB * 1024;
      const commitUsedBytes = Math.max(0, commitTotalBytes - commitFreeBytes);

      const drives: DiskDriveMetric[] = (raw.drives ?? []).map((d) => {
        const usedBytes = Math.max(0, d.totalBytes - d.freeBytes);
        const usedPct = d.totalBytes > 0 ? Number(((usedBytes / d.totalBytes) * 100).toFixed(1)) : 0;
        return {
          id: d.id,
          label: d.label,
          totalBytes: d.totalBytes,
          usedBytes,
          freeBytes: d.freeBytes,
          usedPct,
        };
      });

      const alerts = computeHealthAlerts(ramUsedPct, raw.cpuLoadPct, drives, raw.pagefileAllocatedMB);
      const healthScore = computeHealthScore(ramUsedPct, raw.cpuLoadPct, drives);

      const snapshot: SystemSnapshot = {
        timestamp: new Date().toISOString(),
        osCaption: raw.osCaption,
        osBuild: raw.osBuild,
        cpuName: raw.cpuName,
        cpuLoadPct: Number(raw.cpuLoadPct.toFixed(1)),
        ramTotalBytes,
        ramUsedBytes,
        ramFreeBytes,
        ramUsedPct,
        commitUsedBytes,
        commitTotalBytes,
        pagefileAllocatedMB: raw.pagefileAllocatedMB,
        pagefileCurrentMB: raw.pagefileCurrentMB,
        uptimeSeconds: raw.uptimeSeconds,
        drives,
        topProcesses: Array.isArray(raw.topProcesses) ? raw.topProcesses : [],
        alerts,
        healthScore,
      };

      cachedSnapshot = { data: snapshot, fetchedAt: Date.now() };
      return snapshot;
    } catch {
      const total = os.totalmem();
      const free = os.freemem();
      const used = Math.max(0, total - free);
      const ramUsedPct = total > 0 ? Number(((used / total) * 100).toFixed(1)) : 0;
      const fallback: SystemSnapshot = {
        timestamp: new Date().toISOString(),
        osCaption: `Windows (${os.release()})`,
        osBuild: os.release(),
        cpuName: os.cpus()[0]?.model?.trim() || 'CPU',
        cpuLoadPct: 0,
        ramTotalBytes: total,
        ramUsedBytes: used,
        ramFreeBytes: free,
        ramUsedPct,
        commitUsedBytes: used,
        commitTotalBytes: total,
        pagefileAllocatedMB: 0,
        pagefileCurrentMB: 0,
        uptimeSeconds: Math.floor(os.uptime()),
        drives: [],
        topProcesses: [],
        alerts: computeHealthAlerts(ramUsedPct, 0, [], 0),
        healthScore: computeHealthScore(ramUsedPct, 0, []),
      };
      cachedSnapshot = { data: fallback, fetchedAt: Date.now() };
      return fallback;
    } finally {
      inflightSnapshot = null;
    }
  })();

  return inflightSnapshot;
}

const TRIM_RAM_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$osBefore = Get-CimInstance Win32_OperatingSystem
$beforeFreeMB = [math]::Round($osBefore.FreePhysicalMemory / 1024, 1)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CudRamTrim {
  [DllImport("psapi.dll", SetLastError = true)]
  public static extern bool EmptyWorkingSet(IntPtr hProcess);
}
"@
$trimmed = 0
foreach ($p in (Get-Process | Where-Object { $_.Id -gt 4 -and $_.WorkingSet64 -gt 5MB })) {
  try {
    if ($p.Handle -ne [IntPtr]::Zero -and [CudRamTrim]::EmptyWorkingSet($p.Handle)) {
      $trimmed++
    }
  } catch {}
}
Start-Sleep -Milliseconds 900
$osAfter = Get-CimInstance Win32_OperatingSystem
$afterFreeMB = [math]::Round($osAfter.FreePhysicalMemory / 1024, 1)
@{
  beforeFreeMB = $beforeFreeMB
  afterFreeMB = $afterFreeMB
  freedMB = [math]::Round(($afterFreeMB - $beforeFreeMB), 1)
  trimmedProcesses = $trimmed
} | ConvertTo-Json -Compress
`;

export async function trimUserWorkingSets(): Promise<TrimRamResult> {
  cachedSnapshot = null;
  return runPowerShellJson<TrimRamResult>(TRIM_RAM_PS, 15000);
}

export async function checkIsAdmin(): Promise<boolean> {
  try {
    const res = await runPowerShellJson<{ isAdmin: boolean }>(
      "@{ isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) } | ConvertTo-Json -Compress",
      5000
    );
    return Boolean(res.isAdmin);
  } catch {
    return false;
  }
}
