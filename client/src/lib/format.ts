export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 100 || exp === 0 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[exp]}`;
}

export function formatUptime(seconds: number, lang: 'id' | 'en'): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const days = Math.floor(safeSeconds / 86400);
  const hours = Math.floor((safeSeconds % 86400) / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  if (lang === 'id') {
    return days > 0 ? `${days}h ${hours}j ${mins}m` : `${hours}j ${mins}m`;
  }
  return days > 0 ? `${days}d ${hours}h ${mins}m` : `${hours}h ${mins}m`;
}

export function formatNumber(value: number, lang: 'id' | 'en'): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
}

export function formatDateTime(iso: string, lang: 'id' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
