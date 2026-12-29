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
  'cookies',
  'bookmarks',
  'history',
  'web data',
  'local storage',
]);

export function isHardBlockedPath(targetPath: string, env: WindowsEnvPaths): boolean {
  if (!targetPath || targetPath.startsWith('\\\\')) {
    return true;
  }

  const resolved = path.win32.resolve(targetPath);
  if (resolved.startsWith('\\\\')) {
    return true;
  }

  const normalized = normalizeWinPath(resolved);

  for (const blocked of getTier3BlockedRoots(env)) {
    if (isSubpathOrEqual(normalized, blocked) || isSubpathOrEqual(blocked, normalized)) {
      return true;
    }
  }

  // Block Downloads root directory itself and any subfolder under Downloads
  const downloadsRoot = normalizeWinPath(path.join(env.userProfile, 'Downloads'));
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

  // Block sensitive browser user-data segments after "\user data\"
  for (const marker of ['\\edge\\user data\\', '\\chrome\\user data\\', '\\brave-browser\\user data\\']) {
    const idx = normalized.indexOf(marker);
    if (idx !== -1) {
      const tail = normalized.slice(idx + marker.length);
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

  return false;
}

export interface ReparseCheckFs {
  lstatSync?: (p: string) => fs.Stats;
  realpathSync?: (p: string) => string;
}

/**
 * Fails closed: returns true if target is a symlink/junction OR if resolution fails
 * for any reason other than ENOENT/ENOTDIR (e.g. EACCES, EPERM, ELOOP).
 */
export function isReparsePointOrSymlink(targetPath: string, fsOps: ReparseCheckFs = {}): boolean {
  const lstat = fsOps.lstatSync ?? fs.lstatSync;
  const realpath = fsOps.realpathSync ?? fs.realpathSync;
  try {
    const stat = lstat(targetPath);
    if (stat.isSymbolicLink()) return true;
    const real = realpath(targetPath);
    return normalizeWinPath(real) !== normalizeWinPath(targetPath);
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
  if (!candidatePath || candidatePath.startsWith('\\\\')) {
    throw new SecurityViolationError('SECURITY_BLOCKED', 'UNC/device paths are forbidden');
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

  if (isHardBlockedPath(resolvedCandidate, env)) {
    throw new SecurityViolationError(
      'SECURITY_BLOCKED',
      `Path falls inside Tier 3 protected zone: ${resolvedCandidate}`
    );
  }

  const checkReparse = options.checkReparsePoint ?? isReparsePointOrSymlink;

  // Check symlink/junction on candidate and every existing parent up to allowedRoot
  let current = resolvedCandidate;
  while (isSubpathOrEqual(current, resolvedRoot)) {
    if (fs.existsSync(current) && checkReparse(current)) {
      throw new SecurityViolationError(
        'REPARSE_POINT_BLOCKED',
        `Symlink or junction refused: ${current}`
      );
    }
    const parent = path.win32.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return resolvedCandidate;
}

export function validateDownloadsInstallerName(
  fileName: string,
  downloadsDir: string,
  env: WindowsEnvPaths
): string {
  if (
    typeof fileName !== 'string' ||
    !fileName ||
    fileName.includes('/') ||
    fileName.includes('\\') ||
    fileName.includes('..') ||
    fileName.includes(':') ||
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

  if (fs.existsSync(safePath)) {
    const st = fs.lstatSync(safePath);
    if (st.isSymbolicLink()) {
      throw new SecurityViolationError('REPARSE_POINT_BLOCKED', `Symlink installer refused: ${fileName}`);
    }
    if (!st.isFile()) {
      throw new SecurityViolationError('NOT_A_FILE', `Target is not a regular file: ${fileName}`);
    }
  }

  return safePath;
}

const VERSION_DIR_PATTERN = /^\d+\.\d+\.\d+\.\d+$/;
const FULL_APPVER_GLOBAL_REGEX = /<full_appver\s+value="(\d+\.\d+\.\d+\.\d+)"\s*\/?>/gi;

export function resolveCapCutOldVersions(appsDir: string): string[] {
  if (!fs.existsSync(appsDir) || isReparsePointOrSymlink(appsDir)) {
    return [];
  }

  const xmlPath = path.join(appsDir, 'ProductInfo.xml');
  if (!fs.existsSync(xmlPath) || isReparsePointOrSymlink(xmlPath)) {
    return [];
  }

  let content: string;
  try {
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
    if (entry.name === activeVersion) continue;
    const candidate = path.join(appsDir, entry.name);
    if (isReparsePointOrSymlink(candidate)) continue;
    oldVersions.push(entry.name);
  }

  return oldVersions.sort();
}
