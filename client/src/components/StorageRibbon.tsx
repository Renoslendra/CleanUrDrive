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
    .filter((x) => x.tier === 1 && (x.category === 'gpu' || x.category === 'app' || x.category === 'system'))
    .reduce((s, x) => s + x.bytes, 0);
  const devBytes = (scanSummary?.targets ?? [])
    .filter((x) => x.tier === 1 && x.category === 'developer')
    .reduce((s, x) => s + x.bytes, 0);
  const tier2Bytes = scanSummary?.totalTier2Bytes ?? 0;

  const totalReclaimable = browserBytes + gpuAppBytes + devBytes + tier2Bytes;
  const totalBytes = drive?.totalBytes || Math.max(totalReclaimable * 2, 1);
  const usedBytes = drive?.usedBytes || totalReclaimable;
  const freeBytes = drive?.freeBytes || Math.max(0, totalBytes - usedBytes);
  const systemProtectedBytes = Math.max(0, usedBytes - totalReclaimable);

  const pct = (bytes: number) => Math.max(bytes > 0 ? 1.4 : 0, (bytes / totalBytes) * 100);

  const segments: Array<{
    key: RibbonSegmentKey | 'system' | 'free';
    label: string;
    bytes: number;
    color: string;
    interactive: boolean;
  }> = [
    {
      key: 'system',
      label: t.ribbonSystem,
      bytes: systemProtectedBytes,
      color: '#475569',
      interactive: false,
    },
    {
      key: 'browser',
      label: t.ribbonBrowser,
      bytes: browserBytes,
      color: '#38bdf8',
      interactive: Boolean(onSelectSegment),
    },
    {
      key: 'gpu-app',
      label: t.ribbonGpuApp,
      bytes: gpuAppBytes,
      color: '#34d399',
      interactive: Boolean(onSelectSegment),
    },
    {
      key: 'dev',
      label: t.ribbonDev,
      bytes: devBytes,
      color: '#a78bfa',
      interactive: Boolean(onSelectSegment),
    },
    {
      key: 'tier2',
      label: t.ribbonTier2,
      bytes: tier2Bytes,
      color: '#fbbf24',
      interactive: Boolean(onSelectSegment),
    },
  ];

  const activeHoverSeg = segments.find((s) => s.key === hovered);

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
                className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                {t.ribbonResetFilter}
              </button>
            )}
          </div>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            {activeHoverSeg
              ? `${activeHoverSeg.label}: ${formatBytes(activeHoverSeg.bytes)} (${((activeHoverSeg.bytes / totalBytes) * 100).toFixed(1)}%)`
              : t.ribbonSubtitle}
          </p>
        </div>

        {drive && (
          <div className="font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink-primary)]">{formatBytes(freeBytes)}</strong>{' '}
            {t.freeSpace} <span className="text-[var(--ink-muted)]">/ {formatBytes(totalBytes)}</span>
          </div>
        )}
      </div>

      {/* Interactive Proportional Ribbon */}
      <div
        className="h-3.5 w-full rounded-lg overflow-hidden flex gap-[2px] p-[2px]"
        style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
      >
        {segments.map((seg) => {
          if (seg.bytes <= 0) return null;
          const width = pct(seg.bytes);
          const isSelected = activeFilter !== 'all' && activeFilter === seg.key;
          const isDimmed = activeFilter !== 'all' && seg.key !== activeFilter && seg.key !== 'system';
          return (
            <button
              key={seg.key}
              type="button"
              disabled={!seg.interactive}
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => {
                if (seg.interactive && onSelectSegment) {
                  onSelectSegment(
                    activeFilter === seg.key ? 'all' : (seg.key as RibbonSegmentKey)
                  );
                }
              }}
              title={`${seg.label}: ${formatBytes(seg.bytes)}`}
              className={`h-full rounded-[4px] transition-all duration-300 ${
                seg.interactive ? 'cursor-pointer' : 'cursor-default'
              }`}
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

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11.5px]">
        {segments.map((seg) => {
          if (seg.bytes <= 0 && seg.key !== 'system') return null;
          const selected = activeFilter === seg.key;
          return (
            <button
              key={seg.key}
              type="button"
              disabled={!seg.interactive}
              onClick={() => {
                if (seg.interactive && onSelectSegment) {
                  onSelectSegment(
                    activeFilter === seg.key ? 'all' : (seg.key as RibbonSegmentKey)
                  );
                }
              }}
              className={`inline-flex items-center gap-1.5 transition-colors ${
                seg.interactive ? 'cursor-pointer hover:text-[var(--ink-primary)]' : 'cursor-default'
              } ${selected ? 'text-[var(--ink-primary)] font-semibold' : 'text-[var(--ink-secondary)]'}`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span>{seg.label}</span>
              <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                {formatBytes(seg.bytes)}
              </span>
            </button>
          );
        })}
        {drive && (
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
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
