import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { computeHealthAlerts, computeHealthScore } from '../server/systemMetrics.js';
import { buildAdminBatchScript, buildUacLauncherCommand } from '../server/adminHelper.js';
import { CURATED_SAFE_SERVICES } from '../server/startupServices.js';

describe('systemMetrics & adminHelper', () => {
  it('emits accurate alerts and health score for high RAM, CPU, and Disk', () => {
    const drives = [
      { id: 'C:', label: 'OS', totalBytes: 500e9, usedBytes: 440e9, freeBytes: 60e9, usedPct: 88 },
    ];
    const alerts = computeHealthAlerts(85, 20, drives, 21504);
    expect(alerts.some((a) => a.code === 'HIGH_RAM')).toBe(true);
    expect(alerts.some((a) => a.code === 'HIGH_DISK')).toBe(true);
    expect(alerts.some((a) => a.code === 'HIGH_PAGEFILE')).toBe(true);
    expect(computeHealthScore(85, 20, drives)).toBeLessThan(70);
    expect(computeHealthScore(45, 10, [{ ...drives[0], usedPct: 50 }])).toBeGreaterThanOrEqual(85);
  });

  it('generates allowlisted admin script with backup/restore and rejects command injection (Review Focus #5)', () => {
    expect(CURATED_SAFE_SERVICES.some((s) => s.name === 'NativePushService')).toBe(true);
    const script = buildAdminBatchScript(
      [
        { type: 'service-manual', serviceName: 'CloudflareWARP' },
        { type: 'service-restore', serviceName: 'postgresql-x64-16' },
        { type: 'admin-cache', targetId: 'admin-windows-temp' },
      ],
      'C:\\temp\\out.json',
      {
        'postgresql-x64-16': {
          serviceName: 'postgresql-x64-16',
          originalStartMode: 'Automatic',
          savedAt: '2026-12-29T14:00:00Z',
        },
      }
    );
    expect(script).toContain('CloudflareWARP');
    expect(script).toContain('StartupType Manual');
    expect(script).toContain('StartupType Automatic');
    expect(script).toContain('C:\\Windows\\Temp');
    // Critical #3: admin-cache must guard ReparsePoint and NOT blindly Remove-Item -Recurse -Force
    expect(script).toContain('ReparsePoint');
    expect(script).not.toContain('Remove-Item -Recurse -Force');

    expect(() =>
      buildAdminBatchScript(
        [{ type: 'service-manual', serviceName: 'WinDefend; Remove-Item C:\\ -Recurse' }],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/DISALLOWED_SERVICE/);

    expect(() =>
      buildAdminBatchScript(
        [{ type: 'hklm-startup', name: 'Bad"; calc.exe; #', scope: 'HKLM', enabled: false }],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/INVALID_STARTUP_NAME/);

    // Critical #1: non-boolean enabled injection must be rejected
    expect(() =>
      buildAdminBatchScript(
        [
          {
            type: 'hklm-startup',
            name: 'SafeApp',
            scope: 'HKLM',
            enabled: 'true}; Start-Process calc.exe; #' as unknown as boolean,
          },
        ],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/INVALID_STARTUP_ENABLED/);

    expect(() =>
      buildAdminBatchScript(
        [{ type: 'admin-cache', targetId: 'user-documents-hack' }],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/DISALLOWED_ADMIN_TARGET/);
  });

  it('uses safe EncodedCommand / quoted paths for spaces in UAC launcher and preserves Manual restore mode (Critical #2, Important #2 & #10)', () => {
    const manualRestore = buildAdminBatchScript(
      [{ type: 'service-restore', serviceName: 'CloudflareWARP' }],
      'C:\\Users\\First Last\\AppData\\Local\\Temp\\out.json',
      {
        CloudflareWARP: {
          serviceName: 'CloudflareWARP',
          originalStartMode: 'Manual',
          savedAt: '2026-12-29T14:00:00Z',
        },
      }
    );
    expect(manualRestore).toContain('StartupType Manual');
    expect(manualRestore).not.toContain('StartupType Automatic');

    // Unknown backup mode must fail safely rather than guessing Automatic
    expect(() =>
      buildAdminBatchScript(
        [{ type: 'service-restore', serviceName: 'CloudflareWARP' }],
        'C:\\temp\\out.json',
        {
          CloudflareWARP: {
            serviceName: 'CloudflareWARP',
            originalStartMode: 'UnknownMode',
            savedAt: '2026-12-29T14:00:00Z',
          },
        }
      )
    ).toThrow(/INVALID_RESTORE_MODE/);

    const launcherEncoded = buildUacLauncherCommand({
      mode: 'encoded',
      encodedCommand: 'dGVzdA==',
    });
    expect(launcherEncoded).toContain('-EncodedCommand');
    expect(launcherEncoded).toContain('dGVzdA==');

    const launcherFile = buildUacLauncherCommand({
      mode: 'file',
      scriptPath: 'C:\\Users\\First Last\\AppData\\Local\\Temp\\cud.ps1',
    });
    expect(launcherFile).toContain('`"C:\\Users\\First Last\\AppData\\Local\\Temp\\cud.ps1`"');
  });

  it('CleanUrDrive.bat has no unescaped parentheses inside cmd.exe if blocks (Important #1)', () => {
    const bat = fs.readFileSync(path.resolve(process.cwd(), 'CleanUrDrive.bat'), 'utf8');
    // Line inside if errorlevel 1 block must not contain raw "(v20+)"
    expect(bat).not.toContain('(v20+)');
  });
});

