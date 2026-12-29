import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  ServiceBackupRecord,
  ServiceCatalogItem,
  StartupEntry,
} from '../shared/types.js';
import { runPowerShellJson } from './systemMetrics.js';

const execFileAsync = promisify(execFile);

export interface CuratedServiceMeta {
  name: string;
  displayName: string;
  category: ServiceCatalogItem['category'];
  descriptionId: string;
  descriptionEn: string;
  impactId: string;
  impactEn: string;
}

export const CURATED_SAFE_SERVICES: readonly CuratedServiceMeta[] = [
  {
    name: 'McAfee WebAdvisor',
    displayName: 'McAfee WebAdvisor',
    category: 'bloatware',
    descriptionId: 'Layanan ekstensi keamanan bawaan pabrik yang sering berjalan terus-menerus di latar belakang.',
    descriptionEn: 'Pre-installed browser add-on background service often bundled with OEM laptops.',
    impactId: 'Aman diubah ke Manual. Windows Defender bawaan tetap melindungi laptop Anda.',
    impactEn: 'Safe to set to Manual. Built-in Windows Defender continues protecting your PC.',
  },
  {
    name: 'NativePushService',
    displayName: 'Wondershare Native Push Service',
    category: 'bloatware',
    descriptionId: 'Layanan notifikasi promosi & update dari aplikasi Wondershare (Filmora/PDFelement).',
    descriptionEn: 'Promotional push and background updater service from Wondershare apps.',
    impactId: 'Aman diubah ke Manual. Aplikasi Wondershare tetap bisa dibuka normal.',
    impactEn: 'Safe to set to Manual. Wondershare apps still open normally when needed.',
  },
  {
    name: 'CloudflareWARP',
    displayName: 'Cloudflare WARP Client Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan VPN/DNS Cloudflare WARP yang menyala otomatis sejak boot.',
    descriptionEn: 'Cloudflare WARP VPN/DNS tunnel service running automatically at boot.',
    impactId: 'Aman diubah ke Manual jika WARP tidak dipakai terus-menerus.',
    impactEn: 'Safe to set to Manual if you do not keep WARP connected all the time.',
  },
  {
    name: 'GlideXNearService',
    displayName: 'ASUS GlideX Near Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan deteksi perangkat sekitar untuk ASUS GlideX (screen sharing HP-laptop).',
    descriptionEn: 'Nearby device discovery service for ASUS GlideX cross-device screen sharing.',
    impactId: 'Aman ke Manual jika jarang memakai GlideX. Kontrol kipas/performa ASUS tidak terganggu.',
    impactEn: 'Safe to set to Manual if you rarely use GlideX. ASUS fan/power control stays intact.',
  },
  {
    name: 'GlideXRemoteService',
    displayName: 'ASUS GlideX Remote Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan akses jarak jauh ASUS GlideX.',
    descriptionEn: 'Remote access background service for ASUS GlideX.',
    impactId: 'Aman ke Manual jika tidak memakai fitur remote GlideX.',
    impactEn: 'Safe to set to Manual if you do not use GlideX remote control.',
  },
  {
    name: 'GlideXService',
    displayName: 'ASUS GlideX Core Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan utama ASUS GlideX yang berjalan di latar belakang.',
    descriptionEn: 'Main background service for ASUS GlideX.',
    impactId: 'Aman ke Manual; aktifkan kembali kapan saja bila ingin memakai GlideX.',
    impactEn: 'Safe to set to Manual; restore anytime if you want to use GlideX.',
  },
  {
    name: 'GlideXServiceExt',
    displayName: 'ASUS GlideX Extension Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan ekstensi tambahan untuk ASUS GlideX.',
    descriptionEn: 'Extension helper service for ASUS GlideX.',
    impactId: 'Aman ke Manual jika tidak menggunakan GlideX.',
    impactEn: 'Safe to set to Manual if you do not use GlideX.',
  },
  {
    name: 'Aura Wallpaper Service',
    displayName: 'ASUS Aura Wallpaper Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan wallpaper animasi RGB ASUS Aura yang memakan RAM & GPU latar belakang.',
    descriptionEn: 'Animated RGB wallpaper service from ASUS Aura.',
    impactId: 'Aman ke Manual. Wallpaper biasa Windows & kontrol kipas tetap normal.',
    impactEn: 'Safe to set to Manual. Standard Windows wallpaper and fan controls remain unaffected.',
  },
  {
    name: 'ROG Live Service',
    displayName: 'ASUS ROG Live Service',
    category: 'vendor-extra',
    descriptionId: 'Layanan sinkronisasi efek lampu & perangkat ROG di latar belakang.',
    descriptionEn: 'Lighting and peripheral synchronization background service for ASUS ROG.',
    impactId: 'Aman ke Manual jika tidak memakai sinkronisasi lampu RGB Aura.',
    impactEn: 'Safe to set to Manual if you do not rely on Aura RGB lighting sync.',
  },
  {
    name: 'postgresql-x64-16',
    displayName: 'PostgreSQL 16 Database Server',
    category: 'developer',
    descriptionId: 'Server database PostgreSQL 16 lokal yang berjalan terus sejak laptop dinyalakan.',
    descriptionEn: 'Local PostgreSQL 16 database engine starting automatically at every boot.',
    impactId: 'Cocok diubah ke Manual agar hemat RAM saat tidak coding; nyalakan kembali saat butuh DB.',
    impactEn: 'Great to set to Manual to save RAM when not coding; start manually when needed.',
  },
  {
    name: 'postgresql-x64-17',
    displayName: 'PostgreSQL 17 Database Server',
    category: 'developer',
    descriptionId: 'Server database PostgreSQL 17 lokal yang berjalan otomatis sejak boot.',
    descriptionEn: 'Local PostgreSQL 17 database engine starting automatically at boot.',
    impactId: 'Cocok diubah ke Manual agar hemat RAM saat tidak coding.',
    impactEn: 'Great to set to Manual to save RAM when not developing.',
  },
  {
    name: 'MySQL80',
    displayName: 'MySQL 8.0 Database Server',
    category: 'developer',
    descriptionId: 'Server database MySQL 8.0 lokal yang berjalan terus-menerus.',
    descriptionEn: 'Local MySQL 8.0 database service running continuously.',
    impactId: 'Aman diubah ke Manual; jalankan hanya saat proyek database aktif.',
    impactEn: 'Safe to set to Manual; start only when working on database projects.',
  },
  {
    name: 'AdobeARMservice',
    displayName: 'Adobe Acrobat Update Service',
    category: 'updater',
    descriptionId: 'Layanan pengecek pembaruan otomatis Adobe Reader/Acrobat.',
    descriptionEn: 'Automatic background update checker for Adobe Reader/Acrobat.',
    impactId: 'Aman ke Manual. PDF tetap terbuka normal di Adobe Reader.',
    impactEn: 'Safe to set to Manual. PDFs still open normally in Adobe Reader.',
  },
  {
    name: 'gupdate',
    displayName: 'Google Update Service',
    category: 'updater',
    descriptionId: 'Layanan pembaruan latar belakang Google Chrome.',
    descriptionEn: 'Background update service for Google Chrome.',
    impactId: 'Aman ke Manual. Chrome tetap dapat memeriksa update saat Anda buka menu About.',
    impactEn: 'Safe to set to Manual. Chrome can still update manually from About Chrome.',
  },
  {
    name: 'edgeupdate',
    displayName: 'Microsoft Edge Update Service',
    category: 'updater',
    descriptionId: 'Layanan pembaruan latar belakang Microsoft Edge.',
    descriptionEn: 'Background update service for Microsoft Edge.',
    impactId: 'Aman ke Manual. Edge tetap dapat diperbarui dari pengaturan browser.',
    impactEn: 'Safe to set to Manual. Edge still updates from browser settings.',
  },
] as const;

export const CURATED_SERVICE_MAP = new Map<string, CuratedServiceMeta>(
  CURATED_SAFE_SERVICES.map((s) => [s.name, s])
);

export const SAFE_STARTUP_NAME_REGEX = /^[a-zA-Z0-9 ._()-]{1,120}$/;

const LIST_STARTUP_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$providerMeta = @('PSPath','PSParentPath','PSChildName','PSDrive','PSProvider')
function Get-ApprovedState($path, $name) {
  if (-not (Test-Path -LiteralPath $path)) { return $true }
  $item = Get-ItemProperty -LiteralPath $path -ErrorAction SilentlyContinue
  if ($null -eq $item) { return $true }
  $prop = $item.PSObject.Properties[$name]
  if ($null -eq $prop) { return $true }
  $bytes = $prop.Value
  if ($bytes -is [byte[]] -and $bytes.Length -ge 1) {
    return (($bytes[0] -band 1) -eq 0)
  }
  return $true
}
$defs = @(
  @{ scope = 'HKCU'; run = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; app = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'; admin = $false },
  @{ scope = 'HKLM'; run = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; app = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'; admin = $true },
  @{ scope = 'HKLM_WOW64'; run = 'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'; app = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32'; admin = $true }
)
$out = @()
foreach ($d in $defs) {
  if (Test-Path -LiteralPath $d.run) {
    $props = Get-ItemProperty -LiteralPath $d.run
    foreach ($p in ($props.PSObject.Properties | Where-Object { $providerMeta -notcontains $_.Name })) {
      $enabled = Get-ApprovedState $d.app $p.Name
      $out += [PSCustomObject]@{
        id = "$($d.scope):$($p.Name)"
        name = $p.Name
        command = "$($p.Value)"
        scope = $d.scope
        enabled = [bool]$enabled
        requiresAdmin = [bool]$d.admin
      }
    }
  }
}
ConvertTo-Json -InputObject @($out) -Depth 3 -Compress
`;

export async function listStartupApps(): Promise<StartupEntry[]> {
  try {
    const raw = await runPowerShellJson<StartupEntry[] | StartupEntry>(LIST_STARTUP_PS, 10000);
    return Array.isArray(raw) ? raw : raw ? [raw] : [];
  } catch {
    return [];
  }
}

export async function toggleHkcuStartup(name: string, enabled: boolean): Promise<StartupEntry> {
  if (!SAFE_STARTUP_NAME_REGEX.test(name)) {
    throw new Error(`INVALID_STARTUP_NAME: ${name}`);
  }

  const ps = [
    "$ErrorActionPreference = 'Stop';",
    "$n = $env:CUD_STARTUP_NAME;",
    "$en = $env:CUD_STARTUP_ENABLED -eq '1';",
    "$runPath = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';",
    "$appPath = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';",
    "$runItem = Get-ItemProperty -LiteralPath $runPath -ErrorAction SilentlyContinue;",
    "$runProp = if ($null -ne $runItem) { $runItem.PSObject.Properties[$n] } else { $null };",
    "if ($null -eq $runProp) { throw 'STARTUP_NOT_FOUND' }",
    "if (-not (Test-Path -LiteralPath $appPath)) { New-Item -Path $appPath -Force | Out-Null }",
    "$b = if ($en) { [byte[]](2,0,0,0,0,0,0,0,0,0,0,0) } else { [byte[]](3,0,0,0,0,0,0,0,0,0,0,0) };",
    "Set-ItemProperty -LiteralPath $appPath -Name $n -Value $b -Type Binary;",
    "@{ id = \"HKCU:$n\"; name = $n; command = \"$($runProp.Value)\"; scope = 'HKCU'; enabled = $en; requiresAdmin = $false } | ConvertTo-Json -Compress",
  ].join(' ');

  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', ps],
    {
      env: {
        ...process.env,
        CUD_STARTUP_NAME: name,
        CUD_STARTUP_ENABLED: enabled ? '1' : '0',
      },
      timeout: 10000,
    }
  );
  return JSON.parse(stdout.trim()) as StartupEntry;
}

const LIST_SERVICES_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$svcs = @(Get-CimInstance Win32_Service | Select-Object Name, DisplayName, State, StartMode)
ConvertTo-Json -InputObject $svcs -Depth 2 -Compress
`;

interface RawServiceRow {
  Name: string;
  DisplayName: string;
  State: string;
  StartMode: string;
}

export async function listCuratedServices(
  backups: Record<string, ServiceBackupRecord>
): Promise<ServiceCatalogItem[]> {
  let installedMap = new Map<string, RawServiceRow>();
  try {
    const raw = await runPowerShellJson<RawServiceRow[]>(LIST_SERVICES_PS, 10000);
    for (const row of Array.isArray(raw) ? raw : []) {
      if (row?.Name) {
        installedMap.set(row.Name.toLowerCase(), row);
      }
    }
  } catch {
    installedMap = new Map();
  }

  const items: ServiceCatalogItem[] = [];
  for (const meta of CURATED_SAFE_SERVICES) {
    const live = installedMap.get(meta.name.toLowerCase());
    if (!live) continue;

    const backup = backups[meta.name];
    const normalizedStatus: ServiceCatalogItem['status'] =
      live.State === 'Running' ? 'Running' : live.State === 'Stopped' ? 'Stopped' : 'Unknown';

    items.push({
      name: meta.name,
      displayName: live.DisplayName || meta.displayName,
      category: meta.category,
      descriptionId: meta.descriptionId,
      descriptionEn: meta.descriptionEn,
      impactId: meta.impactId,
      impactEn: meta.impactEn,
      installed: true,
      status: normalizedStatus,
      startMode: live.StartMode || 'Unknown',
      originalStartMode: backup?.originalStartMode,
      canRestore: Boolean(backup && live.StartMode === 'Manual'),
    });
  }

  return items;
}
