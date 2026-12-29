import fs from 'node:fs';
import path from 'node:path';

export interface WindowsEnvPaths {
  userProfile: string;
  localAppData: string;
  appData: string;
  tempDir: string;
  systemRoot: string;
  programData: string;
  programFiles: string;
}

export class SecurityViolationError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(`${code}: ${message}`);
    this.name = 'SecurityViolationError';
  }
}

export function normalizeWinPath(input: string): string {
  const resolved = path.win32.resolve(input);
  return resolved.replace(/[\\/]+$/, '').toLowerCase();
}

export function isSubpathOrEqual(candidate: string, parent: string): boolean {
  const c = normalizeWinPath(candidate);
  const p = normalizeWinPath(parent);
  return c === p || c.startsWith(`${p}\\`);
}

function getTier3BlockedRoots(env: WindowsEnvPaths): string[] {
  return [
    path.join(env.userProfile, 'Documents'),
    path.join(env.userProfile, 'Pictures'),
    path.join(env.userProfile, 'Videos'),
    path.join(env.userProfile, 'Music'),
    path.join(env.userProfile, 'Desktop'),
    path.join(env.userProfile, 'OneDrive'),
    path.join(env.localAppData, 'CapCut', 'User Data', 'Projects'),
    path.join(env.localAppData, 'CapCut', 'Videos'),
    path.join(env.appData, 'Code', 'User'),
    path.join(env.localAppData, 'AMD', 'CN'),
    path.join(env.systemRoot, 'System32'),
    path.join(env.systemRoot, 'SysWOW64'),
    path.join(env.systemRoot, 'WinSxS'),
  ];
}

const SENSITIVE_BROWSER_SEGMENTS = new Set([
  'indexeddb',
  'webstorage',
  'extensions',
  'login data',
  'login data for account',
  'cookies',
  'cookies-journal',
  'bookmarks',
  'bookmarks.bak',
  'history',
  'history-journal',
  'web data',
  'web data-journal',
  'local storage',
  'preferences',
  'secure preferences',
  'sessions',
  'session storage',
  'trust tokens',
]);

function canonicalizeExistingPrefix(inputPath: string): string {
  const resolved = path.win32.resolve(inputPath);
  // Walk up until we find an existing path so Windows 8.3 short names (e.g. DOCUME~1) expand via native realpath
  const tailParts: string[] = [];
  let cursor = resolved;
  while (cursor) {
    try {
      const real = fs.realpathSync.native(cursor);
      return tailParts.length > 0 ? path.win32.join(real, ...tailParts.reverse()) : real;
    } catch (err: any) {
      if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') {
        const parent = path.win32.dirname(cursor);
        if (parent === cursor) break;
        tailParts.push(path.win32.basename(cursor));
        cursor = parent;
        continue;
      }
      // On non-ENOENT errors (e.g. EACCES), keep resolved path so caller still checks denylist
      break;
    }
  }
  return resolved;
}

export function isHardBlockedPath(targetPath: string, env: WindowsEnvPaths): boolean {
  if (!targetPath || targetPath.startsWith('\\\\')) {
    return true;
  }

  const resolved = path.win32.resolve(targetPath);
  if (resolved.startsWith('\\\\')) {
    return true;
  }

  const normalizedCandidates = new Set<string>([
    normalizeWinPath(resolved),
    normalizeWinPath(canonicalizeExistingPrefix(resolved)),
  ]);

  const blockedRoots = getTier3BlockedRoots(env).flatMap((b) => [
    normalizeWinPath(b),
    normalizeWinPath(canonicalizeExistingPrefix(b)),
  ]);

  for (const normalized of normalizedCandidates) {
    for (const blocked of blockedRoots) {
      if (isSubpathOrEqual(normalized, blocked) || isSubpathOrEqual(blocked, normalized)) {
        return true;
      }
    }

    // Block Downloads root directory itself and any subfolder under Downloads
    const downloadsRoots = new Set([
      normalizeWinPath(path.join(env.userProfile, 'Downloads')),
      normalizeWinPath(canonicalizeExistingPrefix(path.join(env.userProfile, 'Downloads'))),
    ]);
    for (const downloadsRoot of downloadsRoots) {
      if (normalized === downloadsRoot) {
        return true;
      }
      if (normalized.startsWith(`${downloadsRoot}\\`)) {
        const rel = normalized.slice(downloadsRoot.length + 1);
        const hasSubfolder = rel.includes('\\');
        if (hasSubfolder) {
          return true;
        }
        const ext = path.extname(rel).toLowerCase();
        if (ext !== '.exe' && ext !== '.msi') {
          return true;
        }
      }
    }

    // Block sensitive browser user-data segments after "\user data\" (or User Data root itself)
    for (const marker of ['\\edge\\user data', '\\chrome\\user data', '\\brave-browser\\user data']) {
      if (normalized.endsWith(marker)) {
        return true;
      }
      const idx = normalized.indexOf(`${marker}\\`);
      if (idx !== -1) {
        const tail = normalized.slice(idx + marker.length + 1);
        const segments = tail.split('\\');
        for (const seg of segments) {
          if (SENSITIVE_BROWSER_SEGMENTS.has(seg)) {
            return true;
          }
        }
        if (tail.includes('service worker\\database')) {
          return true;
        }
      }
    }

    // Block uv-receipt.json specifically
    if (normalized.endsWith('\\uv\\uv-receipt.json')) {
      return true;
    }
  }

  return false;
}

export interface ReparseCheckFs {
  lstatSync?: (p: string) => fs.Stats;
  realpathSync?: (p: string) => string;
}

/**
 * Fails closed: returns true if target is a symlink/junction (including dangling)
 * OR if resolution fails for any reason other than ENOENT/ENOTDIR (e.g. EACCES, EPERM, ELOOP).
 */
export function isReparsePointOrSymlink(targetPath: string, fsOps: ReparseCheckFs = {}): boolean {
  const lstat = fsOps.lstatSync ?? fs.lstatSync;
  const customRealpath = fsOps.realpathSync;
  const realpathNative = customRealpath ?? fs.realpathSync.native;
  try {
    const stat = lstat(targetPath);
    if (stat.isSymbolicLink()) return true;
    const realTarget = realpathNative(targetPath);
    if (customRealpath) {
      return normalizeWinPath(realTarget) !== normalizeWinPath(targetPath);
    }
    const parent = path.win32.dirname(targetPath);
    const base = path.win32.basename(targetPath);
    if (parent && parent !== targetPath && !base.includes('~')) {
      const realParent = realpathNative(parent);
      const expected = path.win32.join(realParent, base);
      return normalizeWinPath(realTarget) !== normalizeWinPath(expected);
    }
    return normalizeWinPath(realTarget) !== normalizeWinPath(targetPath);
  } catch (err: any) {
    if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') {
      return false;
    }
    return true;
  }
}

export interface SafePathOptions {
  checkReparsePoint?: (targetPath: string) => boolean;
}

export function assertSafeTargetPath(
  candidatePath: string,
  allowedRoot: string,
  env: WindowsEnvPaths,
  options: SafePathOptions = {}
): string {
  if (!candidatePath || !allowedRoot || candidatePath.startsWith('\\\\') || allowedRoot.startsWith('\\\\')) {
    throw new SecurityViolationError('SECURITY_BLOCKED', 'Empty or UNC/device paths are forbidden');
  }

  const resolvedCandidate = path.win32.resolve(candidatePath);
  const resolvedRoot = path.win32.resolve(allowedRoot);

  if (resolvedCandidate.startsWith('\\\\') || resolvedRoot.startsWith('\\\\')) {
    throw new SecurityViolationError('SECURITY_BLOCKED', 'UNC/device paths are forbidden');
  }

  if (!isSubpathOrEqual(resolvedCandidate, resolvedRoot)) {
    throw new SecurityViolationError(
      'SECURITY_BLOCKED',
      `Path escapes allowed root: ${resolvedCandidate}`
    );
  }

  const checkReparse = options.checkReparsePoint ?? isReparsePointOrSymlink;

  // Check symlink/junction on candidate and every parent up to allowedRoot BEFORE following via realpath
  let current = resolvedCandidate;
  while (isSubpathOrEqual(current, resolvedRoot)) {
    if (checkReparse(current)) {
      throw new SecurityViolationError(
        'REPARSE_POINT_BLOCKED',
        `Symlink or junction refused: ${current}`
      );
    }
    const parent = path.win32.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  if (isHardBlockedPath(resolvedCandidate, env)) {
    throw new SecurityViolationError(
      'SECURITY_BLOCKED',
      `Path falls inside Tier 3 protected zone: ${resolvedCandidate}`
    );
  }

  return resolvedCandidate;
}

const INVALID_WIN_FILENAME_CHARS = /[\x00-\x1f<>:"/\\|?*]/;

export function validateDownloadsInstallerName(
  fileName: string,
  downloadsDir: string,
  env: WindowsEnvPaths
): string {
  if (
    typeof fileName !== 'string' ||
    !fileName ||
    fileName === '.' ||
    fileName === '..' ||
    INVALID_WIN_FILENAME_CHARS.test(fileName) ||
    fileName.trim() !== fileName
  ) {
    throw new SecurityViolationError('INVALID_DOWNLOAD_FILENAME', `Invalid filename: ${fileName}`);
  }

  const ext = path.extname(fileName).toLowerCase();
  if (ext !== '.exe' && ext !== '.msi') {
    throw new SecurityViolationError(
      'DISALLOWED_EXTENSION',
      `Only .exe/.msi installers allowed, got: ${fileName}`
    );
  }

  const fullPath = path.join(downloadsDir, fileName);
  const safePath = assertSafeTargetPath(fullPath, downloadsDir, env);

  try {
    const st = fs.lstatSync(safePath);
    if (st.isSymbolicLink()) {
      throw new SecurityViolationError('REPARSE_POINT_BLOCKED', `Symlink installer refused: ${fileName}`);
    }
    if (!st.isFile()) {
      throw new SecurityViolationError('NOT_A_FILE', `Target is not a regular file: ${fileName}`);
    }
  } catch (err: any) {
    if (err instanceof SecurityViolationError) throw err;
    if (err?.code !== 'ENOENT' && err?.code !== 'ENOTDIR') {
      throw new SecurityViolationError('REPARSE_POINT_BLOCKED', `Cannot verify file safely: ${fileName}`);
    }
  }

  return safePath;
}

const VERSION_DIR_PATTERN = /^\d+\.\d+\.\d+\.\d+$/;
const FULL_APPVER_GLOBAL_REGEX = /<full_appver\s+value="(\d+\.\d+\.\d+\.\d+)"\s*\/?>/gi;
const MAX_PRODUCT_INFO_BYTES = 1024 * 1024;

function compareVersionTuples(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function resolveCapCutOldVersions(appsDir: string): string[] {
  if (!fs.existsSync(appsDir) || isReparsePointOrSymlink(appsDir)) {
    return [];
  }

  const xmlPath = path.join(appsDir, 'ProductInfo.xml');
  if (isReparsePointOrSymlink(xmlPath)) {
    return [];
  }

  let content: string;
  try {
    const xmlSt = fs.lstatSync(xmlPath);
    if (!xmlSt.isFile() || xmlSt.isSymbolicLink() || xmlSt.size > MAX_PRODUCT_INFO_BYTES) {
      return [];
    }
    content = fs.readFileSync(xmlPath, 'utf8');
  } catch {
    return [];
  }

  // Strip valid XML comments; fail closed on malformed/unclosed comments
  const stripped = content.replace(/<!--[\s\S]*?-->/g, '');
  if (stripped.includes('<!--') || stripped.includes('-->')) {
    return [];
  }

  const matches = Array.from(stripped.matchAll(FULL_APPVER_GLOBAL_REGEX));
  if (matches.length !== 1) {
    return [];
  }

  const activeVersion = matches[0][1];
  const activeDir = path.join(appsDir, activeVersion);
  try {
    const st = fs.lstatSync(activeDir);
    if (!st.isDirectory() || st.isSymbolicLink() || isReparsePointOrSymlink(activeDir)) {
      return [];
    }
  } catch {
    return [];
  }

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(appsDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const oldVersions: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    if (!VERSION_DIR_PATTERN.test(entry.name)) continue;
    // Only select strictly OLDER builds; never delete active or staged newer updates
    if (compareVersionTuples(entry.name, activeVersion) >= 0) continue;
    const candidate = path.join(appsDir, entry.name);
    if (isReparsePointOrSymlink(candidate)) continue;
    oldVersions.push(entry.name);
  }

  return oldVersions.sort();
}
