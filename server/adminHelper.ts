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
import type { WindowsEnvPaths } from './pathGuard.js';
import { getWindowsEnvPaths } from './targetRegistry.js';
import { CURATED_SERVICE_MAP, SAFE_STARTUP_NAME_REGEX } from './startupServices.js';

const execFileAsync = promisify(execFile);

export const MAX_ADMIN_ACTIONS = 32;

const ALLOWED_ADMIN_CACHE_IDS = new Set(['admin-windows-temp', 'admin-nvidia-installers']);

function getAdminCachePaths(env: WindowsEnvPaths): Record<string, string[]> {
  return {
    'admin-windows-temp': [path.win32.join(env.systemRoot, 'Temp')],
    'admin-nvidia-installers': [
      path.win32.join(env.programData, 'NVIDIA Corporation', 'Downloader'),
      path.win32.join(env.programFiles, 'NVIDIA Corporation', 'Installer2'),
    ],
  };
}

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
    if (typeof a.targetId !== 'string' || !ALLOWED_ADMIN_CACHE_IDS.has(a.targetId)) {
      throw new Error(`DISALLOWED_ADMIN_TARGET: ${String(a.targetId)}`);
    }
    return { type: 'admin-cache', targetId: a.targetId };
  }
  throw new Error('UNSUPPORTED_ADMIN_ACTION');
}

function adminActionDedupKey(a: AdminAction): string {
  if (a.type === 'admin-cache') return `cache:${a.targetId}`;
  if (a.type === 'hklm-startup') return `hklm:${a.scope}:${a.name}`;
  return `svc:${a.type}:${a.serviceName}`;
}

export function deduplicateAdminActions(actions: AdminAction[]): AdminAction[] {
  const seen = new Set<string>();
  const out: AdminAction[] = [];
  for (const a of actions) {
    const k = adminActionDedupKey(a);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(a);
    }
  }
  return out;
}

const SAFE_ADMIN_DIR_CLEAN_HELPER = `
function Test-PathHasReparseAncestor([string]$dirPath) {
  $cur = New-Object System.IO.DirectoryInfo($dirPath)
  while ($null -ne $cur) {
    if ($cur.Exists -and (($cur.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0)) {
      return $true
    }
    $cur = $cur.Parent
  }
  return $false
}
function Clear-DirNoReparse([string]$root, [bool]$skipReadOnlyMutation) {
  if (-not (Test-Path -LiteralPath $root)) { return 0L }
  if (Test-PathHasReparseAncestor $root) { return 0L }
  $rootInfo = New-Object System.IO.DirectoryInfo($root)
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
          if (-not $skipReadOnlyMutation -and (($fi.Attributes -band [System.IO.FileAttributes]::ReadOnly) -ne 0)) {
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
  backupMap: Record<string, ServiceBackupRecord>,
  env: WindowsEnvPaths = getWindowsEnvPaths()
): string {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new Error('EMPTY_ADMIN_ACTIONS');
  }
  if (actions.length > MAX_ADMIN_ACTIONS) {
    throw new Error(`TOO_MANY_ADMIN_ACTIONS: max ${MAX_ADMIN_ACTIONS}`);
  }

  const validatedActions = deduplicateAdminActions(actions.map((a) => validateAdminAction(a)));
  const adminCachePaths = getAdminCachePaths(env);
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
      const targetPaths = adminCachePaths[action.targetId];
      const tid = escapePsSingle(action.targetId);
      const pathArrayLiteral = targetPaths.map((p) => `'${escapePsSingle(p)}'`).join(', ');
      const skipReadOnly = action.targetId === 'admin-windows-temp' ? '$true' : '$false';
      lines.push(`
try {
  $freed = 0L
  foreach ($tp in @(${pathArrayLiteral})) {
    $freed += Clear-DirNoReparse $tp ${skipReadOnly}
  }
  $mb = [math]::Round($freed / 1MB, 1)
  $results += @{ type = 'admin-cache'; targetId = '${tid}'; status = 'ok'; message = "Dibebaskan $mb MB" }
} catch {
  $results += @{ type = 'admin-cache'; targetId = '${tid}'; status = 'error'; message = $_.Exception.Message }
}
`);
    }
  }

  // Write JSON exclusively (CreateNew) after verifying target does not already exist as a symlink
  const escapedResultPath = escapePsSingle(resultPath);
  lines.push(`
$outJson = ConvertTo-Json -InputObject @($results) -Depth 4
$outBytes = [System.Text.Encoding]::UTF8.GetBytes($outJson)
$fs = [System.IO.File]::Open('${escapedResultPath}', [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
try { $fs.Write($outBytes, 0, $outBytes.Length) } finally { $fs.Dispose() }
`);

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
  store: HistoryStore,
  env: WindowsEnvPaths = getWindowsEnvPaths()
): Promise<AdminApplyResponse> {
  const dedupedActions = deduplicateAdminActions(actions.map((a) => validateAdminAction(a)));
  const backups = await store.readServiceBackups();
  const runToken = crypto.randomBytes(16).toString('hex');
  const resultPath = path.join(os.tmpdir(), `cud-admin-out-${runToken}.json`);
  const scriptContent = buildAdminBatchScript(dedupedActions, resultPath, backups, env);
  const encoded = Buffer.from(scriptContent, 'utf16le').toString('base64');

  // Prefer -EncodedCommand (zero TOCTOU script file on disk) whenever within safe Win32 cmdline budget
  let scriptPath: string | null = null;
  let launcher: string;
  if (encoded.length <= 6500) {
    launcher = buildUacLauncherCommand({ mode: 'encoded', encodedCommand: encoded });
  } else {
    scriptPath = path.join(os.tmpdir(), `cud-admin-${runToken}.ps1`);
    // Write with UTF-8 BOM (so PS 5.1 parses non-ASCII paths cleanly) and flag 'wx' (exclusive create)
    await fs.promises.writeFile(scriptPath, `\uFEFF${scriptContent}`, { encoding: 'utf8', flag: 'wx' });
    launcher = buildUacLauncherCommand({ mode: 'file', scriptPath });
  }

  let safeToCleanFiles = false;
  try {
    try {
      await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', launcher], {
        timeout: 120000,
      });
      safeToCleanFiles = true;
    } catch (err: any) {
      const msg = String(err?.stderr || err?.message || '');
      const isCancelled = msg.includes('1223') || /canceled by the user/i.test(msg);
      const isTimedOut = Boolean(err?.killed) && err?.signal === 'SIGTERM';
      if (!isTimedOut) {
        safeToCleanFiles = true;
      }
      if (isCancelled) {
        return { ok: false, cancelled: true, results: [] };
      }
      return {
        ok: false,
        cancelled: false,
        results: dedupedActions.map((action) => ({
          action,
          status: 'error',
          message: 'Gagal meluncurkan proses Administrator',
        })),
      };
    }

    if (!fs.existsSync(resultPath)) {
      return {
        ok: false,
        cancelled: false,
        results: dedupedActions.map((action) => ({
          action,
          status: 'error',
          message: 'Proses Administrator selesai tanpa menulis laporan hasil',
        })),
      };
    }

    let rows: RawElevatedResult[];
    try {
      const rawText = await fs.promises.readFile(resultPath, 'utf8');
      const cleanText = rawText.replace(/^\uFEFF/, '');
      const parsed = JSON.parse(cleanText);
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return {
        ok: false,
        cancelled: false,
        results: dedupedActions.map((action) => ({
          action,
          status: 'error',
          message: 'Gagal membaca laporan hasil proses Administrator',
        })),
      };
    }

    const results: AdminActionResult[] = [];
    for (let i = 0; i < dedupedActions.length; i++) {
      const action = dedupedActions[i];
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
    if (safeToCleanFiles) {
      if (scriptPath) await fs.promises.unlink(scriptPath).catch(() => {});
      await fs.promises.unlink(resultPath).catch(() => {});
    }
  }
}
