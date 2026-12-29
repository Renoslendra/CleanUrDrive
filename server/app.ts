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
import {
  isSubpathOrEqual,
  SecurityViolationError,
  type WindowsEnvPaths,
} from './pathGuard.js';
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
import {
  deduplicateAdminActions,
  MAX_ADMIN_ACTIONS,
  runAdminBatchWithUac,
  validateAdminAction,
} from './adminHelper.js';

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
  applyAdminBatch?: (
    actions: AdminAction[],
    store: HistoryStore,
    env?: WindowsEnvPaths
  ) => Promise<AdminApplyResponse>;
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
const MAX_SSE_CLIENTS = 16;

const BASE_SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

const STATIC_CSP =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'";

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...BASE_SECURITY_HEADERS,
  });
  res.end(body);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise<unknown>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let tooLarge = false;

    req.on('data', (chunk: Buffer) => {
      if (tooLarge) return;
      total += chunk.length;
      if (total > MAX_JSON_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('PAYLOAD_TOO_LARGE'), { status: 413 }));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('INVALID_JSON'), { status: 400 }));
      }
    });

    req.on('error', reject);
  });
}

function serveStaticAsset(
  method: string,
  reqPath: string,
  staticDir: string,
  res: http.ServerResponse
): void {
  if (!fs.existsSync(staticDir)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
    res.end('Bad Request');
    return;
  }

  // C1: Reject null bytes, Windows drive letters, backslashes, or traversal upfront
  if (
    decodedPath.includes('\0') ||
    decodedPath.includes('\\') ||
    decodedPath.includes(':') ||
    decodedPath.split('/').some((seg) => seg === '..')
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
    res.end('Forbidden');
    return;
  }

  const normalizedBase = fs.realpathSync(path.resolve(staticDir));
  const relative = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  let candidate = path.resolve(normalizedBase, relative);
  const relCheck = path.relative(normalizedBase, candidate);

  if (
    relCheck.startsWith('..') ||
    path.isAbsolute(relCheck) ||
    !isSubpathOrEqual(candidate, normalizedBase)
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
    res.end('Forbidden');
    return;
  }

  try {
    const st = fs.statSync(candidate);
    if (st.isDirectory()) {
      candidate = path.join(normalizedBase, 'index.html');
    }
  } catch {
    candidate = path.join(normalizedBase, 'index.html');
  }

  let realCandidate: string;
  try {
    realCandidate = fs.realpathSync(candidate);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
    res.end('Not Found');
    return;
  }

  if (!isSubpathOrEqual(realCandidate, normalizedBase)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(realCandidate).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': mime,
    ...BASE_SECURITY_HEADERS,
    'Content-Security-Policy': STATIC_CSP,
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
  });

  if (method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(realCandidate);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
      res.end('Internal Error');
    } else if (!res.writableEnded) {
      res.destroy();
    }
  });
  res.on('close', () => {
    if (!stream.destroyed) stream.destroy();
  });
  stream.pipe(res);
}

function classifyApiError(err: unknown): { status: number; code: string } {
  if (err instanceof SecurityViolationError) {
    return { status: 403, code: err.code };
  }
  const anyErr = err as { status?: unknown; message?: unknown };
  const msg = typeof anyErr?.message === 'string' ? anyErr.message : '';
  if (typeof anyErr?.status === 'number') {
    return { status: anyErr.status, code: msg || 'REQUEST_ERROR' };
  }
  const prefix = msg.split(':')[0]?.trim() || '';
  if (prefix === 'UNKNOWN_TARGET' || msg.includes('STARTUP_NOT_FOUND')) {
    return { status: 404, code: prefix === 'UNKNOWN_TARGET' ? 'UNKNOWN_TARGET' : 'STARTUP_NOT_FOUND' };
  }
  if (
    /^(INVALID_|DISALLOWED_|EMPTY_|TOO_MANY_|UNSUPPORTED_)/.test(prefix)
  ) {
    return { status: 400, code: prefix };
  }
  return { status: 500, code: 'INTERNAL_ERROR' };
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
  const getFreeDiskBytes = deps.getFreeDiskBytes ?? (() => getSystemFreeDiskBytes(env));
  const checkAdmin = deps.checkAdmin ?? checkIsAdmin;
  const listStartups = deps.listStartups ?? listStartupApps;
  const toggleStartup = deps.toggleStartup ?? toggleHkcuStartup;
  const listServices = deps.listServices ?? listCuratedServices;
  const applyAdminBatch = deps.applyAdminBatch ?? runAdminBatchWithUac;

  let boundPort = 0;
  let cleanInProgress = false;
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
          appVersion: '2.0.0',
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
        if (activeSseResponses.size >= MAX_SSE_CLIENTS) {
          sendJson(res, 429, { error: 'TOO_MANY_STREAMS' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          ...BASE_SECURITY_HEADERS,
        });
        res.flushHeaders?.();
        activeSseResponses.add(res);

        let closed = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = () => {
          if (closed) return;
          closed = true;
          if (timer) clearTimeout(timer);
          activeSseResponses.delete(res);
          if (!res.writableEnded) {
            res.end();
          }
        };

        // Attach close & error listeners BEFORE initial async pushSnapshot
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);

        const pushAndSchedule = async () => {
          if (closed || res.destroyed || res.writableEnded) return;
          try {
            const snap = await getMetrics(false);
            if (!closed && !res.destroyed && !res.writableEnded) {
              res.write(`data: ${JSON.stringify(snap)}\n\n`);
            }
          } catch {
            // Keep stream alive across transient WMI hiccups
          }
          if (!closed && !res.destroyed && !res.writableEnded) {
            timer = setTimeout(() => {
              void pushAndSchedule();
            }, sseIntervalMs);
          }
        };

        void pushAndSchedule();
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
        if (cleanInProgress) {
          sendJson(res, 409, { error: 'CLEAN_IN_PROGRESS' });
          return;
        }
        const body = await readJsonBody(req);
        if (!isPlainObject(body)) {
          sendJson(res, 400, { error: 'INVALID_PAYLOAD' });
          return;
        }
        if (
          !Array.isArray(body.targetIds) ||
          body.targetIds.length === 0 ||
          body.targetIds.length > 50 ||
          !body.targetIds.every((id) => typeof id === 'string' && id.length > 0)
        ) {
          sendJson(res, 400, { error: 'EMPTY_TARGETS' });
          return;
        }
        if (
          body.downloadFiles !== undefined &&
          (!Array.isArray(body.downloadFiles) ||
            body.downloadFiles.length > 500 ||
            !body.downloadFiles.every((f) => typeof f === 'string'))
        ) {
          sendJson(res, 400, { error: 'INVALID_DOWNLOAD_FILES' });
          return;
        }
        if (typeof body.dryRun !== 'boolean') {
          sendJson(res, 400, { error: 'INVALID_DRY_RUN' });
          return;
        }

        const uniqueTargets = Array.from(new Set(body.targetIds as string[]));
        const cleanReq: CleanRequest = {
          targetIds: uniqueTargets,
          downloadFiles: body.downloadFiles as string[] | undefined,
          dryRun: body.dryRun,
        };

        cleanInProgress = true;
        try {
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
            recycledCount: result.recycledCount,
            recycledBytes: result.recycledBytes,
            targetIds: cleanReq.targetIds,
          });
          sendJson(res, 200, result);
        } finally {
          cleanInProgress = false;
        }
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
        const body = await readJsonBody(req);
        if (
          !isPlainObject(body) ||
          typeof body.name !== 'string' ||
          !body.name.trim() ||
          typeof body.enabled !== 'boolean'
        ) {
          sendJson(res, 400, { error: 'INVALID_STARTUP_PAYLOAD' });
          return;
        }
        const updated = await toggleStartup(body.name, body.enabled);
        sendJson(res, 200, updated);
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/apply') {
        const body = await readJsonBody(req);
        if (!isPlainObject(body) || !Array.isArray(body.actions) || body.actions.length === 0) {
          sendJson(res, 400, { error: 'EMPTY_ADMIN_ACTIONS' });
          return;
        }
        if (body.actions.length > MAX_ADMIN_ACTIONS) {
          sendJson(res, 400, { error: 'TOO_MANY_ADMIN_ACTIONS' });
          return;
        }
        // Validate & deduplicate every action strictly at API boundary before elevation
        const validated = deduplicateAdminActions(body.actions.map((item) => validateAdminAction(item)));
        const response = await applyAdminBatch(validated, store, env);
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
        serveStaticAsset(method, pathname, staticDir, res);
        return;
      }

      sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    } catch (err: unknown) {
      if (res.headersSent) {
        if (!res.writableEnded) res.destroy();
        return;
      }
      const { status, code } = classifyApiError(err);
      sendJson(res, status, { error: code });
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
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  return { server, token, start, close };
}
