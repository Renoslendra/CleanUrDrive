import crypto from 'node:crypto';

export interface SecurityCheckRequest {
  method: string;
  path: string;
  host: string | undefined;
  origin: string | undefined;
  token: string | undefined;
}

export type SecurityCheckResult =
  | { ok: true }
  | { ok: false; status: 403; reason: 'INVALID_HOST' | 'INVALID_ORIGIN' | 'INVALID_TOKEN' };

export function createSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function validateHostHeader(hostHeader: string | undefined, expectedPort: number): boolean {
  if (!hostHeader) return false;
  const normalized = hostHeader.trim().toLowerCase();
  const allowed = new Set([
    `127.0.0.1:${expectedPort}`,
    `localhost:${expectedPort}`,
    `[::1]:${expectedPort}`,
  ]);
  return allowed.has(normalized);
}

export function validateOriginHeader(originHeader: string | undefined, expectedPort: number): boolean {
  if (originHeader === undefined) return true;
  if (!originHeader.trim()) return false;
  const normalized = originHeader.trim().toLowerCase();
  const allowed = new Set([
    `http://127.0.0.1:${expectedPort}`,
    `http://localhost:${expectedPort}`,
    `http://[::1]:${expectedPort}`,
  ]);
  return allowed.has(normalized);
}

export function validateSessionToken(provided: string | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function createSecurityGuard(
  expectedToken: string,
  getPort: () => number
): (req: SecurityCheckRequest) => SecurityCheckResult {
  return (req: SecurityCheckRequest): SecurityCheckResult => {
    const port = getPort();
    if (!validateHostHeader(req.host, port)) {
      return { ok: false, status: 403, reason: 'INVALID_HOST' };
    }
    if (!validateOriginHeader(req.origin, port)) {
      return { ok: false, status: 403, reason: 'INVALID_ORIGIN' };
    }
    if (req.path.startsWith('/api/')) {
      if (!validateSessionToken(req.token, expectedToken)) {
        return { ok: false, status: 403, reason: 'INVALID_TOKEN' };
      }
    }
    return { ok: true };
  };
}
