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
  const norm = (startMode || '').trim().toLowerCase();
  if (norm === 'auto' || norm === 'automatic' || norm === 'automaticdelayedstart') {
    return 'Automatic';
  }
  if (norm === 'manual') {
    return 'Manual';
  }
  if (norm === 'disabled') {
    return 'Disabled';
  }
  throw new Error(`INVALID_RESTORE_MODE: ${startMode ?? '(empty)'}`);
}

export function validateAdminAction(action: unknown): AdminAction {
  if (!action || typeof action !== 'object') {
    throw new Error('INVALID_ADMIN_ACTION');
  }
  const a = action as Record<string, unknown>;
  if (a.type === 'service-manual' || a.type === 'service-restore') {
    if (typeof a.serviceName !== 'string' || !CURATED_SERVICE_MAP.has(a.serviceName)) {
      throw new Error(`DISALLOWED_SERVICE: ${String(a.serviceName)}`);
    }
    return { type: a.type, serviceName: a.serviceName };
  }
  if (a.type === 'hklm-startup') {
    if (typeof a.name !== 'string' || !SAFE_STARTUP_NAME_REGEX.test(a.name)) {
      throw new Error(`INVALID_STARTUP_NAME: ${String(a.name)}`);
    }
    if (a.scope !== 'HKLM' && a.scope !== 'HKLM_WOW64') {
      throw new Error(`INVALID_STARTUP_SCOPE: ${String(a.scope)}`);
    }
    if (typeof a.enabled !== 'boolean') {
      throw new Error(`INVALID_STARTUP_ENABLED: expected boolean`);
    }
    return { type: 'hklm-startup', name: a.name, scope: a.scope, enabled: a.enabled };
  }
  if (a.type === 'admin-cache') {
    if (typeof a.targetId !== 'string' || !Object.hasOwn(ADMIN_CACHE_PATHS, a.targetId)) {
      throw new Error(`DISALLOWED_ADMIN_TARGET: ${String(a.targetId)}`);
    }
    return { type: 'admin-cache', targetId: a.targetId };
  }
  throw new Error('UNSUPPORTED_ADMIN_ACTION');
}

const SAFE_ADMIN_DIR_CLEAN_HELPER = `
function Clear-DirNoReparse([string]$root) {
  if (-not (Test-Path -LiteralPath $root)) { return 0L }
  $rootInfo = New-Object System.IO.DirectoryInfo($root)
  if (($rootInfo.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) { return 0L }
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
          if (($fi.Attributes -band [System.IO.FileAttributes]::ReadOnly) -ne 0) {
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
  $subdirs.Sort([Comparison[string]]{ param($a,$b) $b.Length.CompareTo($a.Length) })
  foreach ($d in $subdirs) {
    try { [System.IO.Directory]::Delete($d, $false) } catch {}
  }
  return $freed
}
`;

export function buildAdminBatchScript(
  actions: AdminAction[],
  resultPath: string,
  backupMap: Record<string, ServiceBackupRecord>
): string {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new Error('EMPTY_ADMIN_ACTIONS');
  }

  const validatedActions = actions.map((a) => validateAdminAction(a));
  const needsAdminCacheHelper = validatedActions.some((a) => a.type === 'admin-cache');

  const lines: string[] = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$results = @()",
  ];

  if (needsAdminCacheHelper) {
    lines.push(SAFE_ADMIN_DIR_CLEAN_HELPER);
  }

  for (const action of validatedActions) {
    if (action.type === 'service-manual') {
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
      const svc = escapePsSingle(action.serviceName);
      const restoreMode = mapStartModeToPs(backupMap[action.serviceName]?.originalStartMode);
      lines.push(`
try {
  $svcObj = Get-Service -Name '${svc}' -ErrorAction SilentlyContinue
  if ($null -eq $svcObj) {
    $results += @{ type = 'service-restore'; serviceName = '${svc}'; status = 'skipped'; message = 'Service tidak ditemukan' }
  } else {
    Set-Service -Name '${svc}' -StartupType ${restoreMode} -ErrorAction Stop
    ${restoreMode === 'Automatic' ? `Start-Service -Name '${svc}' -ErrorAction SilentlyContinue` : ''}
    $results += @{ type = 'service-restore'; serviceName = '${svc}'; status = 'ok'; message = 'Dipulihkan ke ${restoreMode}' }
  }
} catch {
  $results += @{ type = 'service-restore'; serviceName = '${svc}'; status = 'error'; message = $_.Exception.Message }
}
`);
    } else if (action.type === 'hklm-startup') {
      const keyName = escapePsSingle(action.name);
      const appPath =
        action.scope === 'HKLM'
          ? 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'
          : 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32';
      const byteVal = action.enabled ? '2' : '3';
      const psBool = action.enabled ? '$true' : '$false';
      lines.push(`
try {
  if (-not (Test-Path '${appPath}')) { New-Item -Path '${appPath}' -Force | Out-Null }
  $b = [byte[]](${byteVal},0,0,0,0,0,0,0,0,0,0,0)
  Set-ItemProperty -Path '${appPath}' -Name '${keyName}' -Value $b -Type Binary -ErrorAction Stop
  $results += @{ type = 'hklm-startup'; name = '${keyName}'; scope = '${action.scope}'; enabled = ${psBool}; status = 'ok'; message = 'Startup HKLM diperbarui' }
} catch {
  $results += @{ type = 'hklm-startup'; name = '${keyName}'; scope = '${action.scope}'; enabled = ${psBool}; status = 'error'; message = $_.Exception.Message }
}
`);
    } else if (action.type === 'admin-cache') {
      const targetPaths = ADMIN_CACHE_PATHS[action.targetId];
      const tid = escapePsSingle(action.targetId);
      const pathArrayLiteral = targetPaths.map((p) => `'${escapePsSingle(p)}'`).join(', ');
      lines.push(`
try {
  $freed = 0L
  foreach ($tp in @(${pathArrayLiteral})) {
    $freed += Clear-DirNoReparse $tp
  }
  $mb = [math]::Round($freed / 1MB, 1)
  $results += @{ type = 'admin-cache'; targetId = '${tid}'; status = 'ok'; message = "Dibebaskan $mb MB" }
} catch {
  $results += @{ type = 'admin-cache'; targetId = '${tid}'; status = 'error'; message = $_.Exception.Message }
}
`);
    }
  }

  const escapedResultPath = escapePsSingle(resultPath);
  lines.push(
    `ConvertTo-Json -InputObject @($results) -Depth 4 | Set-Content -LiteralPath '${escapedResultPath}' -Encoding UTF8`
  );

  return lines.join('\n');
}

export type UacLauncherSpec =
  | { mode: 'encoded'; encodedCommand: string }
  | { mode: 'file'; scriptPath: string };

export function buildUacLauncherCommand(spec: UacLauncherSpec): string {
  if (spec.mode === 'encoded') {
    return [
      "$ErrorActionPreference = 'Stop';",
      `$proc = Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -NonInteractive -EncodedCommand ${spec.encodedCommand}" -Wait -PassThru;`,
      "exit $proc.ExitCode",
    ].join(' ');
  }
  // Double-quote scriptPath inside double-quoted ArgumentList string so spaces in %TEMP% never truncate
  const escaped = spec.scriptPath.replace(/`/g, '``').replace(/"/g, '`"').replace(/\$/g, '`$');
  return [
    "$ErrorActionPreference = 'Stop';",
    `$proc = Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File \`"${escaped}\`"" -Wait -PassThru;`,
    "exit $proc.ExitCode",
  ].join(' ');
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
  const resultPath = path.join(os.tmpdir(), `cud-admin-out-${runToken}.json`);
  const scriptContent = buildAdminBatchScript(actions, resultPath, backups);
  const encoded = Buffer.from(scriptContent, 'utf16le').toString('base64');

  // Prefer -EncodedCommand (zero TOCTOU script file on disk) whenever within safe Win32 cmdline budget
  let scriptPath: string | null = null;
  let launcher: string;
  if (encoded.length <= 6500) {
    launcher = buildUacLauncherCommand({ mode: 'encoded', encodedCommand: encoded });
  } else {
    scriptPath = path.join(os.tmpdir(), `cud-admin-${runToken}.ps1`);
    await fs.promises.writeFile(scriptPath, scriptContent, 'utf8');
    launcher = buildUacLauncherCommand({ mode: 'file', scriptPath });
  }

  let finishedNormally = false;
  try {
    try {
      await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', launcher], {
        timeout: 120000,
      });
      finishedNormally = true;
    } catch (err: any) {
      const msg = String(err?.stderr || err?.message || '');
      const isCancelled = msg.includes('1223') || /canceled by the user/i.test(msg);
      if (isCancelled) {
        return { ok: false, cancelled: true, results: [] };
      }
      return {
        ok: false,
        cancelled: false,
        results: actions.map((action) => ({
          action,
          status: 'error',
          message: 'Gagal meluncurkan proses Administrator',
        })),
      };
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

      if (
        action.type === 'service-manual' &&
        row.status === 'ok' &&
        row.originalStartMode &&
        row.originalStartMode.trim().toLowerCase() !== 'manual'
      ) {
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
    if (finishedNormally) {
      if (scriptPath) await fs.promises.unlink(scriptPath).catch(() => {});
      await fs.promises.unlink(resultPath).catch(() => {});
    }
  }
}
