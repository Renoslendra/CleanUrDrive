import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ArrowUpDown,
  HardDrive,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { Language, ScanSummary, SystemSnapshot } from '../../../shared/types.js';
import { formatBytes, formatUptime } from '../lib/format.js';
import { getText } from '../lib/i18n.js';
import { StorageRibbon, type RibbonSegmentKey } from './StorageRibbon.js';

type SortColumn = 'workingSetMB' | 'commitMB' | 'cpuSeconds' | 'instances';

interface DashboardTabProps {
  lang: Language;
  metrics: SystemSnapshot | null;
  scanSummary: ScanSummary | null;
  cpuHistory: number[];
  ramHistory: number[];
  trimmingRam: boolean;
  onTrimRam: () => void;
  onStartSafeScan: () => void;
  onSelectRibbonSegment: (seg: RibbonSegmentKey) => void;
}

function buildPolyline(values: number[], width: number, height: number): string {
  const safe = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
  const step = width / (safe.length - 1);
  return safe
    .map((raw, i) => {
      const v = Number.isFinite(raw) ? raw : 0;
      const clamped = Math.max(0, Math.min(100, v));
      const x = i * step;
      const y = height - (clamped / 100) * (height - 10) - 5;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  lang,
  metrics,
  scanSummary,
  cpuHistory,
  ramHistory,
  trimmingRam,
  onTrimRam,
  onStartSafeScan,
  onSelectRibbonSegment,
}) => {
  const t = getText(lang);
  const [procQuery, setProcQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortColumn>('workingSetMB');

  const primaryDrive = metrics?.drives?.[0] ?? null;

  const filteredProcesses = useMemo(() => {
    const q = procQuery.trim().toLowerCase();
    return [...(metrics?.topProcesses ?? [])]
      .filter((p) => (!q ? true : p.name.toLowerCase().includes(q)))
      .sort((a, b) => b[sortBy] - a[sortBy]);
  }, [metrics?.topProcesses, procQuery, sortBy]);

  const maxProcRam = useMemo(
    () => Math.max(1, ...filteredProcesses.map((p) => p.workingSetMB)),
    [filteredProcesses]
  );

  const chartW = 560;
  const chartH = 148;
  const baselineY = chartH - 5;
  const hasChartSamples = cpuHistory.length > 0 || ramHistory.length > 0;
  const cpuPath = buildPolyline(cpuHistory, chartW, chartH);
  const ramPath = buildPolyline(ramHistory, chartW, chartH);

  const score = metrics?.healthScore ?? null;
  const healthBadge =
    score === null
      ? null
      : score >= 80
        ? {
            color: 'var(--tier-safe)',
            bg: 'var(--tier-safe-soft)',
            text: `${score}/100 · ${t.healthGood}`,
          }
        : score >= 60
          ? {
              color: 'var(--tier-review)',
              bg: 'var(--tier-review-soft)',
              text: `${score}/100 · ${t.healthWarn}`,
            }
          : {
              color: 'var(--tier-locked)',
              bg: 'var(--tier-locked-soft)',
              text: `${score}/100 · ${t.healthCrit}`,
            };

  return (
    <div className="space-y-4 cud-animate-in">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight">{t.dashTitle}</h1>
            {healthBadge && (
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold"
                style={{ background: healthBadge.bg, color: healthBadge.color }}
              >
                {healthBadge.text}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">{t.dashSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={onStartSafeScan}
          className="cud-cta inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.scanSafeCta}</span>
        </button>
      </div>

      {/* Storage Ribbon directly integrated — clicking a segment jumps to Cleaner WITH that segment filter active */}
      <StorageRibbon
        lang={lang}
        drive={primaryDrive}
        scanSummary={scanSummary}
        onSelectSegment={(seg) => onSelectRibbonSegment(seg)}
      />

      {/* Unified Dual-Axis Telemetry Chart + System Specs Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 cud-panel rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t.telemetryTitle}</h2>
            <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 rounded-full"
                  style={{ background: 'var(--tier-safe)' }}
                />
                <span className="text-[var(--ink-muted)]">{t.cpuLabel}</span>
                <strong>{metrics ? `${metrics.cpuLoadPct.toFixed(0)}%` : '—'}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 rounded-full"
                  style={{ background: 'var(--series-ram)' }}
                />
                <span className="text-[var(--ink-muted)]">{t.ramLabel}</span>
                <strong>{metrics ? `${metrics.ramUsedPct.toFixed(1)}%` : '—'}</strong>
              </span>
            </div>
          </div>

          <div
            className="rounded-lg p-3"
            style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
          >
            {!hasChartSamples ? (
              <div className="h-36 flex items-center justify-center text-xs font-mono text-[var(--ink-muted)]">
                {t.telemetryWaiting}
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                role="img"
                aria-label={t.telemetryChartAria}
                className="w-full h-36 overflow-visible"
              >
                {[25, 50, 75].map((pct) => {
                  const y = chartH - (pct / 100) * (chartH - 10) - 5;
                  return (
                    <g key={pct}>
                      <line
                        x1="0"
                        y1={y}
                        x2={chartW}
                        y2={y}
                        stroke="currentColor"
                        className="text-slate-500/20"
                        strokeDasharray="3 4"
                      />
                      <text
                        x="2"
                        y={y - 3}
                        fontSize="9"
                        fill="currentColor"
                        className="text-[var(--ink-muted)] font-mono"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}
                <path
                  d={`${ramPath} L ${chartW} ${baselineY} L 0 ${baselineY} Z`}
                  style={{ fill: 'var(--series-ram-fill)' }}
                />
                <path
                  d={ramPath}
                  fill="none"
                  style={{ stroke: 'var(--series-ram)' }}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={cpuPath}
                  fill="none"
                  style={{ stroke: 'var(--tier-safe)' }}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">{t.ramLabel}</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5">
                {metrics
                  ? `${formatBytes(metrics.ramUsedBytes)} / ${formatBytes(metrics.ramTotalBytes)}`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">{t.commitLabel}</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5">
                {metrics ? formatBytes(metrics.commitUsedBytes) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">{t.pagefileLabel}</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5">
                {metrics ? formatBytes(metrics.pagefileAllocatedMB * 1024 * 1024) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">{t.uptimeLabel}</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5">
                {metrics ? formatUptime(metrics.uptimeSeconds, lang) : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Diagnostics & Drives */}
        <div className="lg:col-span-4 space-y-4">
          {/* Actionable Alerts */}
          <div className="cud-panel rounded-xl p-4 space-y-2.5">
            <h2 className="text-sm font-semibold">{t.alertsTitle}</h2>
            {metrics && metrics.alerts.length > 0 ? (
              <div className="space-y-2">
                {metrics.alerts.map((alert, idx) => (
                  <div
                    key={`${alert.code}-${idx}`}
                    className="p-2.5 rounded-lg text-xs leading-relaxed space-y-2"
                    style={{
                      background:
                        alert.severity === 'critical'
                          ? 'var(--tier-locked-soft)'
                          : 'var(--tier-review-soft)',
                      color:
                        alert.severity === 'critical'
                          ? 'var(--tier-locked)'
                          : 'var(--tier-review)',
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{lang === 'id' ? alert.messageId : alert.messageEn}</span>
                    </div>
                    {alert.code === 'HIGH_RAM' && (
                      <button
                        type="button"
                        onClick={onTrimRam}
                        disabled={trimmingRam}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--bg-surface)] text-[var(--ink-primary)] text-[11px] font-semibold cursor-pointer"
                      >
                        <Zap className="w-3 h-3" aria-hidden="true" />
                        <span>{t.trimRamCta}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div
                className="flex items-center gap-2 p-3 rounded-lg text-xs"
                style={{ background: 'var(--tier-safe-soft)', color: 'var(--tier-safe)' }}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.allHealthy}</span>
              </div>
            )}
          </div>

          {/* All Drives Breakdown */}
          <div className="cud-panel rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <HardDrive className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
              <span>{t.storageTitle}</span>
            </div>
            {metrics && metrics.drives.length > 0 ? (
              <div className="space-y-3">
                {metrics.drives.map((d) => (
                  <div key={d.id} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium">
                        {d.id} <span className="text-[var(--ink-muted)]">({d.label})</span>
                      </span>
                      <span className="font-mono tabular-nums text-[var(--ink-secondary)]">
                        {formatBytes(d.freeBytes)} {t.freeSpace}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, d.usedPct)}%`,
                          background:
                            d.usedPct >= 85
                              ? 'var(--tier-locked)'
                              : d.usedPct >= 75
                                ? 'var(--series-review)'
                                : 'var(--tier-safe)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">{t.noDrives}</p>
            )}
            {metrics && (
              <div
                className="pt-2 border-t text-[11px] text-[var(--ink-muted)] truncate"
                title={metrics.cpuName}
              >
                {metrics.cpuName}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Searchable & Sortable Task Manager Table */}
      <div className="cud-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-rail)]">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">{t.topProcessesTitle}</h2>
            <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--tier-safe)]">
              {t.liveBadge}
            </span>
          </div>

          <div className="cud-input-wrap flex items-center gap-2 px-2.5 py-1.5 rounded-lg w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
            <input
              type="text"
              aria-label={t.filterProcessesAria}
              value={procQuery}
              onChange={(e) => setProcQuery(e.target.value)}
              placeholder={t.filterProcessesPlaceholder}
              className="w-full bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-[11px] uppercase tracking-wider text-[var(--ink-muted)] bg-[var(--bg-inset)]">
              <tr>
                <th className="py-2.5 px-4 font-medium">{t.colApp}</th>
                {(
                  [
                    ['instances', t.colProcs],
                    ['workingSetMB', t.colRam],
                    ['commitMB', t.colCommit],
                    ['cpuSeconds', t.colCpu],
                  ] as Array<[SortColumn, string]>
                ).map(([col, label]) => (
                  <th
                    key={col}
                    aria-sort={sortBy === col ? 'descending' : 'none'}
                    className="py-2.5 px-4 font-medium text-right"
                  >
                    <button
                      type="button"
                      onClick={() => setSortBy(col)}
                      className={`inline-flex items-center gap-1 cursor-pointer hover:text-[var(--ink-primary)] ${
                        sortBy === col ? 'text-[var(--ink-primary)] font-semibold' : ''
                      }`}
                    >
                      <span>{label}</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {!metrics ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-xs text-[var(--ink-muted)]">
                    {t.processesLoading}
                  </td>
                </tr>
              ) : filteredProcesses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-xs text-[var(--ink-muted)]">
                    {t.processesEmpty}
                  </td>
                </tr>
              ) : (
                filteredProcesses.map((proc) => {
                  const heavy = proc.workingSetMB >= 500;
                  const barWidth = Math.max(3, (proc.workingSetMB / maxProcRam) * 100);
                  return (
                    <tr
                      key={proc.name}
                      className="hover:bg-[var(--bg-elevated)]/70 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            aria-hidden="true"
                            style={{
                              background: heavy ? 'var(--series-review)' : 'var(--series-ram)',
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-[var(--ink-primary)] truncate">
                              {proc.name}
                            </div>
                            <div className="h-0.5 mt-1 w-28 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${barWidth}%`,
                                  background: heavy ? 'var(--series-review)' : 'var(--series-ram)',
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {proc.instances}
                      </td>
                      <td
                        className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold"
                        style={{ color: heavy ? 'var(--tier-review)' : 'var(--ink-primary)' }}
                      >
                        {proc.workingSetMB.toFixed(1)} MB
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {proc.commitMB.toFixed(1)} MB
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--ink-muted)]">
                        {proc.cpuSeconds.toFixed(1)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
