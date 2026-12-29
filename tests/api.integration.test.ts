import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WindowsEnvPaths } from '../server/pathGuard.js';
import { createServerApp } from '../server/app.js';

describe('HTTP & SSE API integration', () => {
  let tmpRoot: string;
  let app: ReturnType<typeof createServerApp>;
  let baseUrl: string;

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cud-api-'));
    const env: WindowsEnvPaths = {
      userProfile: path.join(tmpRoot, 'Users', 'u'),
      localAppData: path.join(tmpRoot, 'Users', 'u', 'AppData', 'Local'),
      appData: path.join(tmpRoot, 'Users', 'u', 'AppData', 'Roaming'),
      tempDir: path.join(tmpRoot, 'Users', 'u', 'AppData', 'Local', 'Temp'),
      systemRoot: path.join(tmpRoot, 'Windows'),
      programData: path.join(tmpRoot, 'ProgramData'),
      programFiles: path.join(tmpRoot, 'Program Files'),
    };
    fs.mkdirSync(path.join(env.localAppData, 'npm-cache'), { recursive: true });
    fs.writeFileSync(path.join(env.localAppData, 'npm-cache', 'x.tgz'), Buffer.alloc(1024));

    app = createServerApp({
      env,
      dataDir: path.join(tmpRoot, '.data'),
      getMetrics: async () => ({
        timestamp: new Date().toISOString(),
        osCaption: 'Windows 11',
        osBuild: '26300',
        cpuName: 'Ryzen 5',
        cpuLoadPct: 12,
        ramTotalBytes: 8e9,
        ramUsedBytes: 4e9,
        ramFreeBytes: 4e9,
        ramUsedPct: 50,
        commitUsedBytes: 6e9,
        commitTotalBytes: 16e9,
        pagefileAllocatedMB: 4096,
        pagefileCurrentMB: 512,
        uptimeSeconds: 3600,
        drives: [
          {
            id: 'C:',
            label: 'OS',
            totalBytes: 500e9,
            usedBytes: 250e9,
            freeBytes: 250e9,
            usedPct: 50,
          },
        ],
        topProcesses: [],
        alerts: [],
        healthScore: 90,
      }),
      getRecycleBinStats: async () => ({ bytes: 0, fileCount: 0 }),
      getFreeDiskBytes: async () => 250e9,
      checkAdmin: async () => false,
      listStartups: async () => [],
      listServices: async () => [],
    });
    const started = await app.start(0);
    baseUrl = `http://127.0.0.1:${started.port}`;
  });

  afterEach(async () => {
    await app.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('blocks unauthenticated and cross-origin POST /api/clean (Review Focus #4)', async () => {
    const r1 = await fetch(`${baseUrl}/api/clean`, { method: 'POST', body: '{}' });
    expect(r1.status).toBe(403);

    const r2 = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CleanUrDrive-Token': app.token,
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ targetIds: ['npm-cache'], dryRun: true }),
    });
    expect(r2.status).toBe(403);

    // Critical #1 at API boundary: reject malformed/injected admin action payload
    const r3 = await fetch(`${baseUrl}/api/admin/apply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CleanUrDrive-Token': app.token,
      },
      body: JSON.stringify({
        actions: [{ type: 'hklm-startup', name: 'SafeApp', scope: 'HKLM', enabled: 'true}; calc; #' }],
      }),
    });
    expect(r3.status).toBe(400);
  });

  it('completes bootstrap -> scan -> dry-run clean -> history -> SSE stream with valid token', async () => {
    const headers = {
      'Content-Type': 'application/json',
      'X-CleanUrDrive-Token': app.token,
    };

    const bootRes = await fetch(`${baseUrl}/api/bootstrap`, { headers });
    expect(bootRes.status).toBe(200);
    const bootData = await bootRes.json();
    expect(bootData.protectedZones.length).toBeGreaterThanOrEqual(5);

    const scanRes = await fetch(`${baseUrl}/api/scan`, { method: 'POST', headers });
    expect(scanRes.status).toBe(200);
    const scanData = await scanRes.json();
    expect(scanData.targets.find((t: any) => t.id === 'npm-cache').bytes).toBe(1024);

    const cleanRes = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetIds: ['npm-cache'], dryRun: true }),
    });
    expect(cleanRes.status).toBe(200);
    const cleanData = await cleanRes.json();
    expect(cleanData.dryRun).toBe(true);
    expect(cleanData.totalFreedBytes).toBe(1024);

    const histRes = await fetch(`${baseUrl}/api/history`, { headers });
    expect((await histRes.json()).entries.length).toBe(1);

    // Verify SSE metrics stream emits initial snapshot with query token
    const controller = new AbortController();
    const sseRes = await fetch(
      `${baseUrl}/api/metrics/stream?token=${encodeURIComponent(app.token)}`,
      { signal: controller.signal }
    );
    expect(sseRes.status).toBe(200);
    const reader = sseRes.body!.getReader();
    const firstChunk = await reader.read();
    const text = new TextDecoder().decode(firstChunk.value);
    expect(text).toContain('data:');
    expect(text).toContain('"cpuName":"Ryzen 5"');
    controller.abort();
  });

  it('blocks sibling-prefix static read, validates malformed JSON payloads, returns proper HTTP statuses, and logs recycledBytes (C1, I6, I7, M5)', async () => {
    const headers = {
      'Content-Type': 'application/json',
      'X-CleanUrDrive-Token': app.token,
    };

    // C1: Sibling directory sharing staticDir prefix must be blocked with 403
    const siblingStaticBase = path.join(tmpRoot, 'client');
    const siblingSecretDir = path.join(tmpRoot, 'client-secrets');
    fs.mkdirSync(siblingStaticBase, { recursive: true });
    fs.mkdirSync(siblingSecretDir, { recursive: true });
    fs.writeFileSync(path.join(siblingStaticBase, 'index.html'), '<html>ok</html>');
    fs.writeFileSync(path.join(siblingSecretDir, 'secret.txt'), 'TOP_SECRET');

    const staticApp = createServerApp({
      staticDir: siblingStaticBase,
      dataDir: path.join(tmpRoot, '.data-static'),
    });
    const startedStatic = await staticApp.start(0);
    try {
      const secretPathUrl = `/${path.join(siblingSecretDir, 'secret.txt').replace(/\\/g, '/')}`;
      const rTraversal = await fetch(`http://127.0.0.1:${startedStatic.port}${secretPathUrl}`);
      expect(rTraversal.status).toBe(403);
      expect(await rTraversal.text()).not.toContain('TOP_SECRET');
    } finally {
      await staticApp.close();
    }

    // I6: Malformed null/type payloads on POST /api/clean & /api/startup/toggle must return clean 400
    const rNullClean = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers,
      body: 'null',
    });
    expect(rNullClean.status).toBe(400);
    expect((await rNullClean.json()).error).toBe('INVALID_PAYLOAD');

    const rMissingDryRun = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetIds: ['npm-cache'] }),
    });
    expect(rMissingDryRun.status).toBe(400);

    const rArrayStartup = await fetch(`${baseUrl}/api/startup/toggle`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: ['Discord'], enabled: false }),
    });
    expect(rArrayStartup.status).toBe(400);

    // I7: Unknown target returns 404 (not 400) and SecurityViolationError returns 403 without leaking full paths
    const rUnknown = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetIds: ['does-not-exist'], dryRun: true }),
    });
    expect(rUnknown.status).toBe(404);

    // M5: Downloads dry-run persists recycledBytes in history
    const dlDir = path.join(tmpRoot, 'Users', 'u', 'Downloads');
    fs.mkdirSync(dlDir, { recursive: true });
    fs.writeFileSync(path.join(dlDir, 'installer.exe'), Buffer.alloc(4096));
    const rDlClean = await fetch(`${baseUrl}/api/clean`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        targetIds: ['downloads-installers'],
        downloadFiles: ['installer.exe'],
        dryRun: true,
      }),
    });
    expect(rDlClean.status).toBe(200);
    const histRes = await fetch(`${baseUrl}/api/history`, { headers });
    const histJson = await histRes.json();
    expect(histJson.entries[0]?.recycledBytes).toBe(4096);
  });
});
