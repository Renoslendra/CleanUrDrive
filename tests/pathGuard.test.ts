import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isHardBlockedPath,
  assertSafeTargetPath,
  validateDownloadsInstallerName,
  resolveCapCutOldVersions,
  type WindowsEnvPaths,
} from '../server/pathGuard.js';
import { buildTargetCatalog, getProtectedZones } from '../server/targetRegistry.js';

describe('pathGuard & targetRegistry', () => {
  let tmpRoot: string;
  let env: WindowsEnvPaths;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cud-guard-'));
    env = {
      userProfile: path.join(tmpRoot, 'Users', 'tester'),
      localAppData: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Local'),
      appData: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Roaming'),
      tempDir: path.join(tmpRoot, 'Users', 'tester', 'AppData', 'Local', 'Temp'),
      systemRoot: path.join(tmpRoot, 'Windows'),
      programData: path.join(tmpRoot, 'ProgramData'),
      programFiles: path.join(tmpRoot, 'Program Files'),
    };
    fs.mkdirSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI'), { recursive: true });
    fs.mkdirSync(path.join(env.localAppData, 'CapCut', 'User Data', 'Projects'), { recursive: true });
    fs.mkdirSync(path.join(env.localAppData, 'CapCut', 'Apps', '9.8.0.4213'), { recursive: true });
    fs.mkdirSync(path.join(env.localAppData, 'CapCut', 'Apps', '9.5.0.4049'), { recursive: true });
  });

  afterEach(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  it('blocks Tier 3 protected paths and path traversal (Review Focus #1)', () => {
    expect(isHardBlockedPath(path.join(env.userProfile, 'Documents'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.userProfile, 'Downloads', 'SKRIPSI'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.localAppData, 'CapCut', 'User Data', 'Projects'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.appData, 'Code', 'User'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.systemRoot, 'System32'), env)).toBe(true);
    expect(isHardBlockedPath(path.join(env.localAppData, 'Microsoft', 'Edge', 'User Data', 'Default', 'IndexedDB'), env)).toBe(true);

    const cacheRoot = path.join(env.localAppData, 'CapCut', 'User Data', 'Cache');
    fs.mkdirSync(cacheRoot, { recursive: true });
    expect(() =>
      assertSafeTargetPath(path.join(cacheRoot, '..', 'Projects'), cacheRoot, env)
    ).toThrow(/SECURITY_BLOCKED/);
  });

  it('rejects symlinks/junctions pointing outside or to Tier 3 (Review Focus #1)', () => {
    const cacheRoot = path.join(env.localAppData, 'npm-cache');
    fs.mkdirSync(cacheRoot, { recursive: true });
    const linkPath = path.join(cacheRoot, 'escape-link');
    let createdRealJunction = false;
    try {
      fs.symlinkSync(path.join(env.userProfile, 'Downloads', 'SKRIPSI'), linkPath, 'junction');
      createdRealJunction = true;
    } catch {
      fs.mkdirSync(linkPath, { recursive: true });
    }
    if (createdRealJunction) {
      expect(() => assertSafeTargetPath(linkPath, cacheRoot, env)).toThrow(/REPARSE_POINT_BLOCKED/);
    } else {
      expect(() =>
        assertSafeTargetPath(linkPath, cacheRoot, env, {
          checkReparsePoint: (p) => p.toLowerCase() === linkPath.toLowerCase(),
        })
      ).toThrow(/REPARSE_POINT_BLOCKED/);
    }
  });

  it('validates Downloads installers strictly at root with .exe/.msi only', () => {
    const dl = path.join(env.userProfile, 'Downloads');
    fs.writeFileSync(path.join(dl, 'setup.exe'), 'bin');
    fs.writeFileSync(path.join(dl, 'notes.pdf'), 'doc');
    fs.writeFileSync(path.join(dl, 'SKRIPSI', 'tool.exe'), 'bin');

    expect(validateDownloadsInstallerName('setup.exe', dl, env)).toBe(path.join(dl, 'setup.exe'));
    expect(() => validateDownloadsInstallerName('notes.pdf', dl, env)).toThrow();
    expect(() => validateDownloadsInstallerName('SKRIPSI\\tool.exe', dl, env)).toThrow();
    expect(() => validateDownloadsInstallerName('..\\setup.exe', dl, env)).toThrow();
  });

  it('resolves CapCut old versions safely and fails closed on missing/corrupt/commented/conflicting XML (Review Focus #2, Important #4)', () => {
    const appsDir = path.join(env.localAppData, 'CapCut', 'Apps');
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]);

    fs.writeFileSync(path.join(appsDir, 'ProductInfo.xml'), '<packet><full_appver value="9.9.9.9999" /></packet>');
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]);

    fs.writeFileSync(path.join(appsDir, 'ProductInfo.xml'), '<corrupt');
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]);

    // Commented older version must be ignored, leaving only real active 9.8.0.4213
    fs.writeFileSync(
      path.join(appsDir, 'ProductInfo.xml'),
      '<packet><!-- <full_appver value="9.5.0.4049" /> --><full_appver value="9.8.0.4213" /></packet>'
    );
    expect(resolveCapCutOldVersions(appsDir)).toEqual(['9.5.0.4049']);

    // Multiple conflicting full_appver tags must fail closed
    fs.writeFileSync(
      path.join(appsDir, 'ProductInfo.xml'),
      '<packet><full_appver value="9.5.0.4049" /><full_appver value="9.8.0.4213" /></packet>'
    );
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]);

    // Active version pointing to a file instead of a directory must fail closed
    fs.writeFileSync(path.join(appsDir, '9.7.0.1000'), 'not a dir');
    fs.writeFileSync(path.join(appsDir, 'ProductInfo.xml'), '<packet><full_appver value="9.7.0.1000" /></packet>');
    expect(resolveCapCutOldVersions(appsDir)).toEqual([]);

    // M3: Staged newer version must NOT be returned for deletion
    fs.mkdirSync(path.join(appsDir, '9.9.0.5000'), { recursive: true });
    fs.writeFileSync(path.join(appsDir, 'ProductInfo.xml'), '<packet><full_appver value="9.8.0.4213" /></packet>');
    expect(resolveCapCutOldVersions(appsDir)).toEqual(['9.5.0.4049']);
  });

  it('assertSafeTargetPath fails closed without existsSync bypass, rejects empty root, and blocks extra browser secrets (C6, M1, M2)', () => {
    const cacheRoot = path.join(env.localAppData, 'npm-cache');
    fs.mkdirSync(cacheRoot, { recursive: true });

    // Empty allowedRoot must be rejected instead of resolving to cwd
    expect(() => assertSafeTargetPath(cacheRoot, '', env)).toThrow(/SECURITY_BLOCKED/);

    // Dangling/non-existent path where checkReparsePoint detects symlink or EACCES must NOT be bypassed by existsSync
    const danglingLink = path.join(cacheRoot, 'dangling-junction');
    expect(() =>
      assertSafeTargetPath(danglingLink, cacheRoot, env, {
        checkReparsePoint: (p) => p.toLowerCase() === danglingLink.toLowerCase(),
      })
    ).toThrow(/REPARSE_POINT_BLOCKED/);

    // M1: Additional browser sensitive files/dirs blocked
    expect(
      isHardBlockedPath(
        path.join(env.localAppData, 'Google', 'Chrome', 'User Data', 'Default', 'Preferences'),
        env
      )
    ).toBe(true);
    expect(
      isHardBlockedPath(
        path.join(env.localAppData, 'Google', 'Chrome', 'User Data', 'Default', 'Login Data For Account'),
        env
      )
    ).toBe(true);
    expect(
      isHardBlockedPath(
        path.join(env.localAppData, 'Google', 'Chrome', 'User Data', 'Default', 'Sessions'),
        env
      )
    ).toBe(true);

    // M2: Control characters / null bytes rejected cleanly with SecurityViolationError
    const dl = path.join(env.userProfile, 'Downloads');
    expect(() => validateDownloadsInstallerName('bad\0name.exe', dl, env)).toThrow(/INVALID_DOWNLOAD_FILENAME/);
  });

  it('isReparsePointOrSymlink fails closed on non-ENOENT resolution errors (Important #3)', async () => {
    const { isReparsePointOrSymlink } = await import('../server/pathGuard.js');
    const existing = path.join(env.localAppData, 'CapCut', 'Apps');
    // Force EACCES from realpath -> must fail closed (true)
    expect(
      isReparsePointOrSymlink(existing, {
        realpathSync: () => {
          throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
        },
      })
    ).toBe(true);
    // Missing path -> ENOENT -> false
    expect(isReparsePointOrSymlink(path.join(existing, 'does-not-exist-xyz'))).toBe(false);
  });

  it('builds complete Tier 1 and Tier 2 catalog with no Tier 3 paths and returns protected zones', () => {
    const catalog = buildTargetCatalog(env);
    expect(catalog.some((t) => t.id === 'npm-cache' && t.tier === 1)).toBe(true);
    expect(catalog.some((t) => t.id === 'downloads-installers' && t.tier === 2 && t.deleteMode === 'recycle-bin')).toBe(true);
    for (const item of catalog) {
      for (const p of item.paths) {
        expect(isHardBlockedPath(p, env)).toBe(false);
      }
    }
    const zones = getProtectedZones(env);
    expect(zones.length).toBeGreaterThanOrEqual(5);
  });
});
