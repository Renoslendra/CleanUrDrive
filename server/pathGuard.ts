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

  const normalized = normalizeWinPath(targetPath);

  for (const blocked of getTier3BlockedRoots(env)) {
    if (isSubpathOrEqual(normalized, blocked)) {
      return true;
    }
  }

  // Block Downloads root directory itself and any subfolder under Downloads
  // (only validated root .exe/.msi files are ever handled via validateDownloadsInstallerName)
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

  // Block sensitive browser user-data segments anywhere inside browser User Data
  if (
    normalized.includes('\\edge\\user data\\') ||
    normalized.includes('\\chrome\\user data\\') ||
    normalized.includes('\\brave-browser\\user data\\')
  ) {
    const segments = normalized.split('\\');
    for (const seg of segments) {
      if (SENSITIVE_BROWSER_SEGMENTS.has(seg)) {
        return true;
      }
    }
    if (normalized.includes('\\service worker\\database')) {
      return true;
    }
  }

  // Block uv-receipt.json specifically
  if (normalized.endsWith('\\uv\\uv-receipt.json')) {
    return true;
  }

  return false;
}

export function isReparsePointOrSymlink(targetPath: string): boolean {
  try {
    const stat = fs.lstatSync(targetPath);
    if (stat.isSymbolicLink()) return true;
    const real = fs.realpathSync(targetPath);
    return normalizeWinPath(real) !== normalizeWinPath(targetPath);
  } catch {
    return false;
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
const FULL_APPVER_REGEX = /<full_appver\s+value="(\d+\.\d+\.\d+\.\d+)"\s*\/?>/i;

export function resolveCapCutOldVersions(appsDir: string): string[] {
  const xmlPath = path.join(appsDir, 'ProductInfo.xml');
  if (!fs.existsSync(xmlPath)) {
    return [];
  }

  let content: string;
  try {
    content = fs.readFileSync(xmlPath, 'utf8');
  } catch {
    return [];
  }

  const match = FULL_APPVER_REGEX.exec(content);
  if (!match) {
    return [];
  }

  const activeVersion = match[1];
  const activeDir = path.join(appsDir, activeVersion);
  if (!fs.existsSync(activeDir) || isReparsePointOrSymlink(activeDir)) {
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
    oldVersions.push(entry.name);
  }

  return oldVersions.sort();
}
