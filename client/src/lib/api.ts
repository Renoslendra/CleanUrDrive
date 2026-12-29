import type {
  ActivityLogEntry,
  AdminAction,
  AdminApplyResponse,
  BootstrapInfo,
  CleanRequest,
  CleanResult,
  ScanSummary,
  ServiceCatalogItem,
  StartupEntry,
  SystemSnapshot,
  TrimRamResult,
} from '../../../shared/types.js';

let sessionToken = '';

export function initSessionToken(): string {
  if (sessionToken) return sessionToken;
  const hash = window.location.hash;
  const match = /token=([a-f0-9]{64})/i.exec(hash);
  if (match) {
    sessionToken = match[1];
    sessionStorage.setItem('cud_session_token', sessionToken);
    // Clean token from address bar immediately
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return sessionToken;
  }
  const stored = sessionStorage.getItem('cud_session_token');
  if (stored) {
    sessionToken = stored;
  }
  return sessionToken;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = initSessionToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-CleanUrDrive-Token': token,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  bootstrap: () => apiFetch<BootstrapInfo>('/api/bootstrap'),
  metrics: () => apiFetch<SystemSnapshot>('/api/metrics'),
  trimRam: () => apiFetch<TrimRamResult>('/api/ram/trim', { method: 'POST' }),
  scanDisk: () => apiFetch<ScanSummary>('/api/scan', { method: 'POST' }),
  cleanDisk: (req: CleanRequest) =>
    apiFetch<CleanResult>('/api/clean', {
      method: 'POST',
      body: JSON.stringify(req),
    }),
  getStartupAndServices: () =>
    apiFetch<{ startups: StartupEntry[]; services: ServiceCatalogItem[] }>('/api/startup-services'),
  toggleHkcuStartup: (name: string, enabled: boolean) =>
    apiFetch<StartupEntry>('/api/startup/toggle', {
      method: 'POST',
      body: JSON.stringify({ name, enabled }),
    }),
  applyAdminActions: (actions: AdminAction[]) =>
    apiFetch<AdminApplyResponse>('/api/admin/apply', {
      method: 'POST',
      body: JSON.stringify({ actions }),
    }),
  getHistory: () => apiFetch<{ entries: ActivityLogEntry[] }>('/api/history'),
  subscribeMetrics: (onData: (snap: SystemSnapshot) => void, onStatus?: (connected: boolean) => void) => {
    const token = initSessionToken();
    const es = new EventSource(`/api/metrics/stream?token=${encodeURIComponent(token)}`);
    es.onopen = () => onStatus?.(true);
    es.onerror = () => onStatus?.(false);
    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as SystemSnapshot;
        onStatus?.(true);
        onData(parsed);
      } catch {
        // ignore malformed chunk
      }
    };
    return () => es.close();
  },
};
