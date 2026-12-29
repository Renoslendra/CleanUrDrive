import { describe, it, expect } from 'vitest';
import { createSessionToken, createSecurityGuard } from '../server/security.js';

describe('security guard', () => {
  it('generates 64-char hex token and rejects missing/wrong token on API requests', () => {
    const token = createSessionToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const guard = createSecurityGuard(token, () => 3847);

    expect(
      guard({
        method: 'POST',
        path: '/api/clean',
        host: '127.0.0.1:3847',
        origin: 'http://127.0.0.1:3847',
        token: undefined,
      })
    ).toEqual({
      ok: false,
      status: 403,
      reason: 'INVALID_TOKEN',
    });

    expect(
      guard({
        method: 'POST',
        path: '/api/clean',
        host: '127.0.0.1:3847',
        origin: 'http://127.0.0.1:3847',
        token: 'wrong-token',
      })
    ).toEqual({
      ok: false,
      status: 403,
      reason: 'INVALID_TOKEN',
    });
  });

  it('rejects cross-origin CSRF and invalid Host headers (Review Focus #4)', () => {
    const token = createSessionToken();
    const guard = createSecurityGuard(token, () => 3847);

    expect(
      guard({
        method: 'POST',
        path: '/api/clean',
        host: '127.0.0.1:3847',
        origin: 'https://evil.example',
        token,
      })
    ).toEqual({
      ok: false,
      status: 403,
      reason: 'INVALID_ORIGIN',
    });

    expect(
      guard({
        method: 'GET',
        path: '/api/metrics',
        host: 'evil.example:3847',
        origin: undefined,
        token,
      })
    ).toEqual({
      ok: false,
      status: 403,
      reason: 'INVALID_HOST',
    });

    expect(
      guard({
        method: 'POST',
        path: '/api/clean',
        host: '127.0.0.1:3847',
        origin: 'http://127.0.0.1:3847',
        token,
      })
    ).toEqual({ ok: true });

    expect(
      guard({
        method: 'GET',
        path: '/',
        host: 'localhost:3847',
        origin: undefined,
        token: undefined,
      })
    ).toEqual({ ok: true });

    // M9: explicit empty Origin header must be rejected
    expect(
      guard({
        method: 'POST',
        path: '/api/clean',
        host: '127.0.0.1:3847',
        origin: '',
        token,
      })
    ).toEqual({
      ok: false,
      status: 403,
      reason: 'INVALID_ORIGIN',
    });
  });
});
