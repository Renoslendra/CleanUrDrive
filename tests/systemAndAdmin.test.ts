import { describe, it, expect } from 'vitest';
import { computeHealthAlerts, computeHealthScore } from '../server/systemMetrics.js';
import { buildAdminBatchScript } from '../server/adminHelper.js';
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

    expect(() =>
      buildAdminBatchScript(
        [{ type: 'admin-cache', targetId: 'user-documents-hack' }],
        'C:\\temp\\out.json',
        {}
      )
    ).toThrow(/DISALLOWED_ADMIN_TARGET/);
  });
});
