import React, { useState } from 'react';
import type { DiskDriveMetric, Language, ScanSummary } from '../../../shared/types.js';
import { formatBytes } from '../lib/format.js';
import { getText } from '../lib/i18n.js';

export type RibbonSegmentKey = 'all' | 'browser' | 'gpu-app' | 'dev' | 'tier2';

interface StorageRibbonProps {
  lang: Language;
  drive: DiskDriveMetric | null;
  scanSummary: ScanSummary | null;
  activeFilter?: RibbonSegmentKey;
  onSelectSegment?: (key: RibbonSegmentKey) => void;
}

export const StorageRibbon: React.FC<StorageRibbonProps> = ({
  lang,
  drive,
  scanSummary,
  activeFilter = 'all',
  onSelectSegment,
}) => {
  const t = getText(lang);
  const [hovered, setHovered] = useState<string | null>(null);

  const browserBytes = (scanSummary?.targets ?? [])
    .filter((x) => x.tier === 1 && x.category === 'browser')
    .reduce((s, x) => s + x.bytes, 0);
  const gpuAppBytes = (scanSummary?.targets ?? [])
    .filter(
      (x) =>
        x.tier === 1 && (x.category === 'gpu' || x.category === 'app' || x.category === 'system')
    )
    .reduce((s, x) => s + x.bytes, 0);
  const devBytes = (scanSummary?.targets ?? [])
    .filter((x) => x.tier === 1 && x.category === 'developer')
    .reduce((s, x) => s + x.bytes, 0);
  const tier2Bytes = scanSummary?.totalTier2Bytes ?? 0;

  const totalReclaimable = browserBytes + gpuAppBytes + devBytes + tier2Bytes;
  const hasDrive = drive !== null && drive.totalBytes > 0;
  const totalBytes = hasDrive ? drive.totalBytes : Math.max(totalReclaimable, 1);
  const usedBytes = hasDrive ? drive.usedBytes : totalReclaimable;
  const freeBytes = hasDrive ? drive.freeBytes : 0;
  const systemProtectedBytes = hasDrive ? Math.max(0, usedBytes - totalReclaimable) : 0;

  const rawSegments: Array<{
    key: RibbonSegmentKey | 'system';
    label: string;
    bytes: number;
    color: string;
    interactive: boolean;
  }> = [
    {
      key: 'system',
      label: t.ribbonSystem,
      bytes: systemProtectedBytes,
      color: 'var(--series-system)',
      interactive: false,
    },
    {
      key: 'browser',
      label: t.ribbonBrowser,
      bytes: browserBytes,
      color: 'var(--series-browser)',
      interactive: Boolean(onSelectSegment),
    },
    {
      key: 'gpu-app',
      label: t.ribbonGpuApp,
      bytes: gpuAppBytes,
      color: 'var(--series-gpu-app)',
      interactive: Boolean(onSelectSegment),
    },
    {
      key: 'dev',
      label: t.ribbonDev,
      bytes: devBytes,
      color: 'var(--series-dev)',
      interactive: Boolean(onSelectSegment),
    },
    {
      key: 'tier2',
      label: t.ribbonTier2,
      bytes: tier2Bytes,
      color: 'var(--series-review)',
      interactive: Boolean(onSelectSegment),
    },
  ];

  // Normalize non-zero segment widths so total rendered width NEVER exceeds 100% even on 99% full drives
  const maxUsedWidthPct = hasDrive ? Math.min(100, (usedBytes / totalBytes) * 100) : 100;
  const nonZero = rawSegments.filter((s) => s.bytes > 0);
  const rawPcts = nonZero.map((s) => Math.max(1.2, (s.bytes / totalBytes) * 100));
  const rawSum = rawPcts.reduce((a, b) => a + b, 0);
  const scale = rawSum > maxUsedWidthPct && rawSum > 0 ? maxUsedWidthPct / rawSum : 1;

  const widthMap = new Map<string, number>();
  nonZero.forEach((s, idx) => {
    widthMap.set(s.key, Number((rawPcts[idx] * scale).toFixed(3)));
  });

  const activeHoverSeg = rawSegments.find((s) => s.key === hovered);

  return (
    <div className="cud-panel rounded-xl p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">
              {t.ribbonTitle} {drive ? `${drive.id} (${drive.label})` : ''}
            </h2>
            {activeFilter !== 'all' && onSelectSegment && (
              <button
                type="button"
                onClick={() => onSelectSegment('all')}
                className="min-h-6 text-[11px] font-medium px-2.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                {t.ribbonResetFilter}
              </button>
            )}
          </div>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            {activeHoverSeg
              ? `${activeHoverSeg.label}: ${formatBytes(activeHoverSeg.bytes)} (${((activeHoverSeg.bytes / totalBytes) * 100).toFixed(1)}%)`
              : !hasDrive && totalReclaimable === 0
                ? t.ribbonNoDrive
                : t.ribbonSubtitle}
          </p>
        </div>

        {hasDrive && (
          <div className="font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink-primary)]">{formatBytes(freeBytes)}</strong>{' '}
            {t.freeSpace} <span className="text-[var(--ink-muted)]">/ {formatBytes(totalBytes)}</span>
          </div>
        )}
      </div>

      {/* Interactive Proportional Ribbon (visual map; primary 24px+ touch targets live in the legend below too) */}
      <div
        className="h-4 w-full rounded-lg overflow-hidden flex gap-[2px] p-[2px]"
        style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
      >
        {nonZero.map((seg) => {
          const width = widthMap.get(seg.key) ?? 0;
          const isSelected = activeFilter !== 'all' && activeFilter === seg.key;
          const isDimmed =
            activeFilter !== 'all' && seg.key !== activeFilter && seg.key !== 'system';

          if (!seg.interactive) {
            return (
              <span
                key={seg.key}
                onMouseEnter={() => setHovered(seg.key)}
                onMouseLeave={() => setHovered(null)}
                title={`${seg.label}: ${formatBytes(seg.bytes)}`}
                className="h-full rounded-[4px] transition-all duration-300 block"
                style={{
                  width: `${width}%`,
                  backgroundColor: seg.color,
                }}
              />
            );
          }

          return (
            <button
              key={seg.key}
              type="button"
              aria-label={`${seg.label}: ${formatBytes(seg.bytes)}`}
              aria-pressed={isSelected}
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(seg.key)}
              onBlur={() => setHovered(null)}
              onClick={() => {
                if (onSelectSegment) {
                  onSelectSegment(
                    activeFilter === seg.key ? 'all' : (seg.key as RibbonSegmentKey)
                  );
                }
              }}
              title={`${seg.label}: ${formatBytes(seg.bytes)}`}
              className="h-full rounded-[4px] transition-all duration-300 cursor-pointer"
              style={{
                width: `${width}%`,
                backgroundColor: seg.color,
                opacity: isDimmed ? 0.25 : 1,
                transform: isSelected ? 'scaleY(1.15)' : undefined,
              }}
            />
          );
        })}
      </div>

      {/* Compact Accessible Legend (WCAG 2.5.8 >= 24px interactive targets) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
        {rawSegments.map((seg) => {
          if (seg.bytes <= 0 && seg.key !== 'system') return null;
          const selected = activeFilter === seg.key;
          if (!seg.interactive) {
            return (
              <span
                key={seg.key}
                onMouseEnter={() => setHovered(seg.key)}
                onMouseLeave={() => setHovered(null)}
                className="inline-flex items-center gap-1.5 min-h-6 py-0.5 text-[var(--ink-secondary)]"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span>{seg.label}</span>
                <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                  {formatBytes(seg.bytes)}
                </span>
              </span>
            );
          }
          return (
            <button
              key={seg.key}
              type="button"
              aria-pressed={selected}
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(seg.key)}
              onBlur={() => setHovered(null)}
              onClick={() => {
                if (onSelectSegment) {
                  onSelectSegment(
                    activeFilter === seg.key ? 'all' : (seg.key as RibbonSegmentKey)
                  );
                }
              }}
              className={`inline-flex items-center gap-1.5 min-h-6 py-0.5 px-1.5 -mx-1.5 rounded transition-colors cursor-pointer hover:text-[var(--ink-primary)] ${
                selected
                  ? 'text-[var(--ink-primary)] font-semibold bg-[var(--bg-elevated)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span>{seg.label}</span>
              <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                {formatBytes(seg.bytes)}
              </span>
            </button>
          );
        })}
        {hasDrive && (
          <span className="inline-flex items-center gap-1.5 min-h-6 py-0.5 text-[var(--ink-secondary)]">
            <span
              className="w-2 h-2 rounded-full border shrink-0"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <span>{t.ribbonFree}</span>
            <span className="font-mono tabular-nums text-[var(--tier-safe)]">
              {formatBytes(freeBytes)}
            </span>
          </span>
        )}
      </div>
    </div>
  );
};
