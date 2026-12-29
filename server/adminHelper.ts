import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  AdminAction,
  AdminActionResult,
  AdminApplyResponse,
  ServiceBackupRecord,
} from '../shared/types.js';
import type { HistoryStore } from './historyStore.js';
import { CURATED_SERVICE_MAP, SAFE_STARTUP_NAME_REGEX } from './startupServices.js';

const execFileAsync = promisify(execFile);

const ADMIN_CACHE_PATHS: Record<string, string[]> = {
  'admin-windows-temp': ['C:\\Windows\\Temp'],
  'admin-nvidia-installers': [
    'C:\\ProgramData\\NVIDIA Corporation\\Downloader',
    'C:\\Program Files\\NVIDIA Corporation\\Installer2',
  ],
};

function escapePsSingle(value: string): string {
  return value.replace(/'/g, "''");
}

function mapStartModeToPs(startMode: string | undefined): 'Automatic' | 'Manual' | 'Disabled' {
  const norm = (startMode || '').toLowerCase();
  if (norm.startsWith('auto')) return 'Automatic';
  if (norm === 'disabled') return 'Disabled';
  return 'Automatic';
}

export function buildAdminBatchScript(
  actions: AdminAction[],
  resultPath: string,
  backupMap: Record<string, ServiceBackupRecord>
): string {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new Error('EMPTY_ADMIN_ACTIONS');
  }

  const lines: string[] = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$results = @()",
  ];

  for (const action of actions) {
    if (action.type === 'service-manual') {
      if (!CURATED_SERVICE_MAP.has(action.serviceName)) {
        throw new Error(`DISALLOWED_SERVICE: ${action.serviceName}`);
      }
      const svc = escapePsSingle(action.serviceName);
      lines.push(`
try {
  $cim = Get-CimInstance Win32_Service -Filter "Name='${svc}'" -ErrorAction SilentlyContinue
  if ($null -eq $cim) {
    $results += @{ type = 'service-manual'; serviceName = '${svc}'; status = 'skipped'; message = 'Service tidak ditemukan' }
  } else {
    $origMode = "$($cim.StartMode)"
    Set-Service -Name '${svc}' -StartupType Manual -ErrorAction Stop
    if ($cim.State -eq 'Running') { Stop-Service -Name '${svc}' -Force -ErrorAction SilentlyContinue }
    $results += @{ type = 'service-manual'; serviceName = '${svc}'; status = 'ok'; originalStartMode = $origMode; message = 'Berhasil diubah ke Manual' }
  }
} catch {
  $results += @{ type = 'service-manual'; serviceName = '${svc}'; status = 'error'; message = $_.Exception.Message }
}
`);
    } else if (action.type === 'service-restore') {
      if (!CURATED_SERVICE_MAP.has(action.serviceName)) {
        throw new Error(`DISALLOWED_SERVICE: ${action.serviceName}`);
      }
      const svc = escapePsSingle(action.serviceName);
      const restoreMode = mapStartModeToPs(backupMap[action.serviceName]?.originalStartMode);
      lines.push(`
try {
  $svcObj = Get-Service -Name '${svc}' -ErrorAction SilentlyContinue
  if ($null -eq $svcObj) {
    $results += @{ type = 'service-restore'; serviceName = '${svc}'; status = 'skipped'; message = 'Service tidak ditemukan' }
  } else {
    Set-Service -Name '${svc}' -StartupType ${restoreMode} -ErrorAction Stop
    Start-Service -Name '${svc}' -ErrorAction SilentlyContinue
    $results += @{ type = 'service-restore'; serviceName = '${svc}'; status = 'ok'; message = 'Dipulihkan ke ${restoreMode}' }
  }
} catch {
  $results += @{ type = 'service-restore'; serviceName = '${svc}'; status = 'error'; message = $_.Exception.Message }
}
`);
    } else if (action.type === 'hklm-startup') {
      if (!SAFE_STARTUP_NAME_REGEX.test(action.name)) {
        throw new Error(`INVALID_STARTUP_NAME: ${action.name}`);
      }
      if (action.scope !== 'HKLM' && action.scope !== 'HKLM_WOW64') {
        throw new Error(`INVALID_STARTUP_SCOPE: ${action.scope}`);
      }
      const keyName = escapePsSingle(action.name);
      const appPath =
        action.scope === 'HKLM'
          ? 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'
          : 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32';
      const byteVal = action.enabled ? '2' : '3';
      lines.push(`
try {
  if (-not (Test-Path '${appPath}')) { New-Item -Path '${appPath}' -Force | Out-Null }
  $b = [byte[]](${byteVal},0,0,0,0,0,0,0,0,0,0,0)
  Set-ItemProperty -Path '${appPath}' -Name '${keyName}' -Value $b -Type Binary -ErrorAction Stop
  $results += @{ type = 'hklm-startup'; name = '${keyName}'; scope = '${action.scope}'; enabled = $${action.enabled}; status = 'ok'; message = 'Startup HKLM diperbarui' }
} catch {
  $results += @{ type = 'hklm-startup'; name = '${keyName}'; scope = '${action.scope}'; enabled = $${action.enabled}; status = 'error'; message = $_.Exception.Message }
}
`);
    } else if (action.type === 'admin-cache') {
      const targetPaths = ADMIN_CACHE_PATHS[action.targetId];
      if (!targetPaths) {
        throw new Error(`DISALLOWED_ADMIN_TARGET: ${action.targetId}`);
      }
      const tid = escapePsSingle(action.targetId);
      const pathArrayLiteral = targetPaths.map((p) => `'${escapePsSingle(p)}'`).join(', ');
      lines.push(`
try {
  $freed = 0L
  foreach ($tp in @(${pathArrayLiteral})) {
    if (Test-Path -LiteralPath $tp) {
      $b = (Get-ChildItem -LiteralPath $tp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
      if ($null -eq $b) { $b = 0L }
      Get-ChildItem -LiteralPath $tp -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
      $a = (Get-ChildItem -LiteralPath $tp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
      if ($null -eq $a) { $a = 0L }
      $freed += [math]::Max(0L, ($b - $a))
    }
  }
  $mb = [math]::Round($freed / 1MB, 1)
  $results += @{ type = 'admin-cache'; targetId = '${tid}'; status = 'ok'; message = "Dibebaskan $mb MB" }
} catch {
  $results += @{ type = 'admin-cache'; targetId = '${tid}'; status = 'error'; message = $_.Exception.Message }
}
`);
    } else {
      throw new Error('UNSUPPORTED_ADMIN_ACTION');
    }
  }

  const escapedResultPath = escapePsSingle(resultPath);
  lines.push(
    `ConvertTo-Json -InputObject @($results) -Depth 4 | Set-Content -LiteralPath '${escapedResultPath}' -Encoding UTF8`
  );

  return lines.join('\n');
}

interface RawElevatedResult {
  type: string;
  serviceName?: string;
  name?: string;
  scope?: 'HKLM' | 'HKLM_WOW64';
  enabled?: boolean;
  targetId?: string;
  originalStartMode?: string;
  status: 'ok' | 'skipped' | 'error';
  message: string;
}

export async function runAdminBatchWithUac(
  actions: AdminAction[],
  store: HistoryStore
): Promise<AdminApplyResponse> {
  const backups = await store.readServiceBackups();
  const runToken = crypto.randomBytes(8).toString('hex');
  const scriptPath = path.join(os.tmpdir(), `cud-admin-${runToken}.ps1`);
  const resultPath = path.join(os.tmpdir(), `cud-admin-out-${runToken}.json`);

  const scriptContent = buildAdminBatchScript(actions, resultPath, backups);
  await fs.promises.writeFile(scriptPath, scriptContent, 'utf8');

  try {
    const launcher = [
      "$ErrorActionPreference = 'Stop';",
      `$proc = Start-Process powershell.exe -Verb RunAs -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','${escapePsSingle(scriptPath)}' -Wait -PassThru;`,
      "exit $proc.ExitCode",
    ].join(' ');

    try {
      await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', launcher], {
        timeout: 120000,
      });
    } catch {
      return { ok: false, cancelled: true, results: [] };
    }

    if (!fs.existsSync(resultPath)) {
      return { ok: false, cancelled: true, results: [] };
    }

    const rawText = await fs.promises.readFile(resultPath, 'utf8');
    const cleanText = rawText.replace(/^\uFEFF/, '');
    const parsed = JSON.parse(cleanText);
    const rows: RawElevatedResult[] = Array.isArray(parsed) ? parsed : [parsed];

    const results: AdminActionResult[] = [];
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const row = rows[i];
      if (!row) {
        results.push({ action, status: 'error', message: 'Tidak ada hasil dari proses Admin' });
        continue;
      }

      if (action.type === 'service-manual' && row.status === 'ok' && row.originalStartMode) {
        await store.saveServiceBackup({
          serviceName: action.serviceName,
          originalStartMode: row.originalStartMode,
          savedAt: new Date().toISOString(),
        });
      } else if (action.type === 'service-restore' && row.status === 'ok') {
        await store.removeServiceBackup(action.serviceName);
      }

      results.push({
        action,
        status: row.status,
        message: row.message,
      });
    }

    return {
      ok: results.every((r) => r.status !== 'error'),
      results,
    };
  } finally {
    await fs.promises.unlink(scriptPath).catch(() => {});
    await fs.promises.unlink(resultPath).catch(() => {});
  }
}
