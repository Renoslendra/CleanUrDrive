import React from 'react';
import { History as HistoryIcon, FlaskConical, CheckCircle2 } from 'lucide-react';
import type { ActivityLogEntry, Language } from '../../../shared/types.js';
import { formatBytes, formatDateTime, formatNumber } from '../lib/format.js';
import { getText } from '../lib/i18n.js';

interface HistoryTabProps {
  lang: Language;
  entries: ActivityLogEntry[];
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ lang, entries }) => {
  const t = getText(lang);
  const realEntries = entries.filter((e) => !e.dryRun);
  const totalReclaimed = realEntries.reduce((sum, e) => sum + e.totalFreedBytes, 0);
  const maxEntryBytes = Math.max(
    1,
    ...entries.map((e) => e.totalFreedBytes + (e.recycledBytes ?? 0))
  );

  return (
    <div className="space-y-4 cud-animate-in">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{t.historyTitle}</h1>
        <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{t.historySubtitle}</p>
      </div>

      {/* Compact Metrics Strip */}
      <div className="cud-panel rounded-xl grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x">
        <div className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)] font-mono">
            {t.totalReclaimedAllTime}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[var(--tier-safe)] mt-1">
            {formatBytes(totalReclaimed)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)] font-mono">
            {t.totalSessions}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">
            {formatNumber(entries.length, lang)}
          </div>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="cud-panel rounded-xl p-10 text-center space-y-2">
          <HistoryIcon className="w-7 h-7 text-[var(--ink-muted)] mx-auto" aria-hidden="true" />
          <p className="text-xs text-[var(--ink-secondary)]">{t.historyEmpty}</p>
        </div>
      ) : (
        <div className="cud-panel rounded-xl divide-y overflow-hidden">
          {entries.map((entry) => {
            const recycledBytes = entry.recycledBytes ?? 0;
            const totalMoved = entry.totalFreedBytes + recycledBytes;
            const pct = totalMoved > 0 ? Math.max(4, (totalMoved / maxEntryBytes) * 100) : 0;

            return (
              <div
                key={entry.id}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-elevated)]/60 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold"
                      style={{
                        background: entry.dryRun
                          ? 'var(--tier-review-soft)'
                          : 'var(--tier-safe-soft)',
                        color: entry.dryRun ? 'var(--tier-review)' : 'var(--tier-safe)',
                      }}
                    >
                      {entry.dryRun ? (
                        <FlaskConical className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      )}
                      {entry.dryRun ? t.simBadge : t.realBadge}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {formatDateTime(entry.timestamp, lang)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                    {entry.targetIds.join(', ')}
                  </div>
                  <div className="h-1 w-44 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        background: entry.dryRun ? 'var(--tier-review)' : 'var(--tier-safe)',
                      }}
                    />
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  {entry.totalFreedBytes > 0 || recycledBytes === 0 ? (
                    <div className="font-mono font-bold tabular-nums text-sm text-[var(--tier-safe)]">
                      +{formatBytes(entry.totalFreedBytes)}
                    </div>
                  ) : null}
                  {recycledBytes > 0 && (
                    <div className="font-mono font-semibold tabular-nums text-xs text-[var(--tier-review)]">
                      {formatBytes(recycledBytes)} · {t.recycleBinNote}
                    </div>
                  )}
                  <div className="text-[11px] font-mono text-[var(--ink-muted)]">
                    {formatNumber(entry.totalDeletedFiles, lang)} {t.filesUnit}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
