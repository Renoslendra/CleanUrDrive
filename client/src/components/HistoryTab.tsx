import React from 'react';
import { History as HistoryIcon, FlaskConical, CheckCircle2 } from 'lucide-react';
import type { ActivityLogEntry, Language } from '../../../shared/types.js';
import { formatBytes, formatDateTime } from '../lib/format.js';
import { getText } from '../lib/i18n.js';

interface HistoryTabProps {
  lang: Language;
  entries: ActivityLogEntry[];
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ lang, entries }) => {
  const t = getText(lang);
  const realEntries = entries.filter((e) => !e.dryRun);
  const totalReclaimed = realEntries.reduce((sum, e) => sum + e.totalFreedBytes, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.historyTitle}</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">{t.historySubtitle}</p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-medium text-[var(--ink-secondary)]">{t.totalReclaimedAllTime}</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">
            {formatBytes(totalReclaimed)}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-medium text-[var(--ink-secondary)]">{t.totalSessions}</div>
          <div className="text-3xl font-bold font-mono tabular-nums mt-1">{entries.length}</div>
        </div>
      </div>

      {/* History List */}
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <HistoryIcon className="w-8 h-8 text-[var(--ink-secondary)] mx-auto opacity-60" />
          <p className="text-sm text-[var(--ink-secondary)]">{t.historyEmpty}</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {entries.map((entry) => (
            <div key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {entry.dryRun ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
                      <FlaskConical className="w-3 h-3" />
                      {t.simBadge}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      {t.realBadge}
                    </span>
                  )}
                  <span className="text-xs text-[var(--ink-secondary)]">
                    {formatDateTime(entry.timestamp, lang)}
                  </span>
                </div>
                <div className="text-xs font-mono text-[var(--ink-secondary)]">
                  {entry.targetIds.join(', ')}
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <div className="font-mono font-bold tabular-nums text-sm text-teal-700 dark:text-teal-400">
                  +{formatBytes(entry.totalFreedBytes)}
                </div>
                <div className="text-[11px] font-mono text-[var(--ink-secondary)]">
                  {entry.totalDeletedFiles.toLocaleString()} {t.filesUnit}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
