import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type {
  AdminAction,
  AdminApplyResponse,
  BootstrapInfo,
  CleanRequest,
  ServiceBackupRecord,
  ServiceCatalogItem,
  StartupEntry,
  SystemSnapshot,
  TrimRamResult,
} from '../shared/types.js';
import { createSecurityGuard, createSessionToken } from './security.js';
import { getWindowsEnvPaths, getProtectedZones } from './targetRegistry.js';
import type { WindowsEnvPaths } from './pathGuard.js';
import { scanAllTargets, getWindowsRecycleBinStats } from './diskScanner.js';
import { executeCleanup, getSystemFreeDiskBytes } from './safeCleaner.js';
import { createHistoryStore, type HistoryStore } from './historyStore.js';
import {
  checkIsAdmin,
  collectSystemSnapshot,
  trimUserWorkingSets,
} from './systemMetrics.js';
import {
  listCuratedServices,
  listStartupApps,
  toggleHkcuStartup,
} from './startupServices.js';
import { runAdminBatchWithUac, validateAdminAction } from './adminHelper.js';

export interface ServerAppDeps {
  token?: string;
  env?: WindowsEnvPaths;
  dataDir?: string;
  staticDir?: string;
  sseIntervalMs?: number;
  getMetrics?: (forceFresh?: boolean) => Promise<SystemSnapshot>;
  trimRam?: () => Promise<TrimRamResult>;
  getRecycleBinStats?: () => Promise<{ bytes: number; fileCount: number }>;
  getFreeDiskBytes?: () => Promise<number>;
  checkAdmin?: () => Promise<boolean>;
  listStartups?: () => Promise<StartupEntry[]>;
  toggleStartup?: (name: string, enabled: boolean) => Promise<StartupEntry>;
  listServices?: (backups: Record<string, ServiceBackupRecord>) => Promise<ServiceCatalogItem[]>;
  applyAdminBatch?: (actions: AdminAction[], store: HistoryStore) => Promise<AdminApplyResponse>;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const MAX_JSON_BODY_BYTES = 1024 * 1024;

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(body);
}

async function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_JSON_BODY_BYTES) {
        reject(Object.assign(new Error('PAYLOAD_TOO_LARGE'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({} as T);
        return;
      }
      try {
        resolve(JSON.parse(raw) as T);
      } catch {
        reject(Object.assign(new Error('INVALID_JSON'), { status: 400 }));
      }
    });

    req.on('error', reject);
  });
}

function serveStaticAsset(
  reqPath: string,
  staticDir: string,
  res: http.ServerResponse
): void {
  const normalizedBase = path.resolve(staticDir);
  if (!fs.existsSync(normalizedBase)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  const relative = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  let candidate = path.resolve(normalizedBase, relative);

  if (!candidate.startsWith(normalizedBase)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    candidate = path.join(normalizedBase, 'index.html');
  }

  const ext = path.extname(candidate).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
  });
  fs.createReadStream(candidate).pipe(res);
}

export function createServerApp(deps: ServerAppDeps = {}) {
  const token = deps.token ?? createSessionToken();
  const env = deps.env ?? getWindowsEnvPaths();
  const dataDir = deps.dataDir ?? path.resolve(process.cwd(), '.data');
  const staticDir = deps.staticDir ?? path.resolve(process.cwd(), 'dist', 'client');
  const sseIntervalMs = deps.sseIntervalMs ?? 2500;
  const store = createHistoryStore(dataDir);

  const getMetrics = deps.getMetrics ?? collectSystemSnapshot;
  const trimRam = deps.trimRam ?? trimUserWorkingSets;
  const getRecycleBinStats = deps.getRecycleBinStats ?? getWindowsRecycleBinStats;
  const getFreeDiskBytes = deps.getFreeDiskBytes ?? getSystemFreeDiskBytes;
  const checkAdmin = deps.checkAdmin ?? checkIsAdmin;
  const listStartups = deps.listStartups ?? listStartupApps;
  const toggleStartup = deps.toggleStartup ?? toggleHkcuStartup;
  const listServices = deps.listServices ?? listCuratedServices;
  const applyAdminBatch = deps.applyAdminBatch ?? runAdminBatchWithUac;

  let boundPort = 0;
  const guard = createSecurityGuard(token, () => boundPort);
  const activeSseResponses = new Set<http.ServerResponse>();

  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      const urlObj = new URL(req.url || '/', `http://127.0.0.1:${boundPort || 3847}`);
      const pathname = urlObj.pathname;

      const headerToken =
        typeof req.headers['x-cleanurdrive-token'] === 'string'
          ? req.headers['x-cleanurdrive-token']
          : undefined;
      const sseQueryToken =
        pathname === '/api/metrics/stream' ? urlObj.searchParams.get('token') ?? undefined : undefined;

      const auth = guard({
        method,
        path: pathname,
        host: req.headers.host,
        origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        token: headerToken ?? sseQueryToken,
      });

      if (!auth.ok) {
        sendJson(res, auth.status, { error: auth.reason });
        return;
      }

      // ================= API ROUTES =================
      if (method === 'GET' && pathname === '/api/bootstrap') {
        const [snapshot, isAdmin] = await Promise.all([getMetrics(false), checkAdmin()]);
        const payload: BootstrapInfo = {
          appVersion: '1.0.0',
          osCaption: snapshot.osCaption,
          isAdmin,
          protectedZones: getProtectedZones(env),
        };
        sendJson(res, 200, payload);
        return;
      }

      if (method === 'GET' && pathname === '/api/metrics') {
        const snapshot = await getMetrics(false);
        sendJson(res, 200, snapshot);
        return;
      }

      if (method === 'GET' && pathname === '/api/metrics/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Content-Type-Options': 'nosniff',
        });
        activeSseResponses.add(res);

        let closed = false;
        let timer: ReturnType<typeof setInterval> | null = null;
        const cleanup = () => {
          if (closed) return;
          closed = true;
          if (timer) clearInterval(timer);
          activeSseResponses.delete(res);
          if (!res.writableEnded) {
            res.end();
          }
        };

        // Important #7: Attach close listeners BEFORE initial async pushSnapshot
        req.on('close', cleanup);
        res.on('close', cleanup);

        const pushSnapshot = async () => {
          if (closed || res.destroyed || res.writableEnded) return;
          try {
            const snap = await getMetrics(false);
            if (!closed && !res.destroyed && !res.writableEnded) {
              res.write(`data: ${JSON.stringify(snap)}\n\n`);
            }
          } catch {
            // Keep stream alive across transient WMI hiccups
          }
        };

        await pushSnapshot();
        if (!closed && !res.destroyed && !res.writableEnded) {
          timer = setInterval(() => {
            void pushSnapshot();
          }, sseIntervalMs);
        }
        return;
      }

      if (method === 'POST' && pathname === '/api/ram/trim') {
        const result = await trimRam();
        sendJson(res, 200, result);
        return;
      }

      if (method === 'POST' && pathname === '/api/scan') {
        const summary = await scanAllTargets(env, { getRecycleBinStats });
        sendJson(res, 200, summary);
        return;
      }

      if (method === 'POST' && pathname === '/api/clean') {
        const body = await readJsonBody<Partial<CleanRequest>>(req);
        if (!Array.isArray(body.targetIds) || body.targetIds.length === 0) {
          sendJson(res, 400, { error: 'EMPTY_TARGETS' });
          return;
        }
        const cleanReq: CleanRequest = {
          targetIds: body.targetIds.map(String),
          downloadFiles: Array.isArray(body.downloadFiles) ? body.downloadFiles.map(String) : undefined,
          dryRun: Boolean(body.dryRun),
        };
        const result = await executeCleanup(cleanReq, env, {
          getFreeDiskBytes,
          getRecycleBinStats,
        });
        await store.appendHistory({
          id: result.runId,
          timestamp: result.timestamp,
          dryRun: result.dryRun,
          totalFreedBytes: result.totalFreedBytes,
          totalDeletedFiles: result.totalDeletedFiles,
          totalSkippedFiles: result.totalSkippedFiles,
          freeBeforeBytes: result.freeBeforeBytes,
          freeAfterBytes: result.freeAfterBytes,
          targetIds: cleanReq.targetIds,
        });
        sendJson(res, 200, result);
        return;
      }

      if (method === 'GET' && pathname === '/api/startup-services') {
        const backups = await store.readServiceBackups();
        const [startups, services] = await Promise.all([
          listStartups(),
          listServices(backups),
        ]);
        sendJson(res, 200, { startups, services });
        return;
      }

      if (method === 'POST' && pathname === '/api/startup/toggle') {
        const body = await readJsonBody<{ name?: string; enabled?: boolean }>(req);
        if (!body.name || typeof body.enabled !== 'boolean') {
          sendJson(res, 400, { error: 'INVALID_STARTUP_PAYLOAD' });
          return;
        }
        const updated = await toggleStartup(body.name, body.enabled);
        sendJson(res, 200, updated);
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/apply') {
        const body = await readJsonBody<{ actions?: unknown[] }>(req);
        if (!body || !Array.isArray(body.actions) || body.actions.length === 0) {
          sendJson(res, 400, { error: 'EMPTY_ADMIN_ACTIONS' });
          return;
        }
        // Critical #1: Validate every action strictly at API boundary before elevation
        const validated = body.actions.map((item) => validateAdminAction(item));
        const response = await applyAdminBatch(validated, store);
        sendJson(res, 200, response);
        return;
      }

      if (method === 'GET' && pathname === '/api/history') {
        const entries = await store.readHistory();
        sendJson(res, 200, { entries });
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'NOT_FOUND' });
        return;
      }

      // ================= STATIC FRONTEND =================
      if (method === 'GET' || method === 'HEAD') {
        serveStaticAsset(pathname, staticDir, res);
        return;
      }

      sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 400;
      sendJson(res, status, { error: err?.message || 'INTERNAL_ERROR' });
    }
  });

  async function start(preferredPort = 3847): Promise<{ port: number; url: string }> {
    const listenOn = (port: number) =>
      new Promise<number>((resolve, reject) => {
        const onError = (e: NodeJS.ErrnoException) => {
          server.off('listening', onListening);
          reject(e);
        };
        const onListening = () => {
          server.off('error', onError);
          const addr = server.address();
          const actualPort = typeof addr === 'object' && addr ? addr.port : port;
          boundPort = actualPort;
          resolve(actualPort);
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, '127.0.0.1');
      });

    let port: number;
    try {
      port = await listenOn(preferredPort);
    } catch (e: any) {
      if (e?.code === 'EADDRINUSE' && preferredPort !== 0) {
        port = await listenOn(0);
      } else {
        throw e;
      }
    }

    return {
      port,
      url: `http://127.0.0.1:${port}/#token=${token}`,
    };
  }

  async function close(): Promise<void> {
    for (const sseRes of activeSseResponses) {
      try {
        sseRes.end();
      } catch {
        // ignore
      }
    }
    activeSseResponses.clear();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  return { server, token, start, close };
}
