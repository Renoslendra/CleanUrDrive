import React from 'react';
import {
  Cpu,
  MemoryStick,
  HardDrive,
  Sparkles,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import type { Language, SystemSnapshot } from '../../../shared/types.js';
import { formatBytes, formatUptime } from '../lib/format.js';
import { getText } from '../lib/i18n.js';
import { Sparkline } from './Sparkline.js';

interface DashboardTabProps {
  lang: Language;
  metrics: SystemSnapshot | null;
  cpuHistory: number[];
  ramHistory: number[];
  trimmingRam: boolean;
  ramToast: string | null;
  onTrimRam: () => void;
  onStartSafeScan: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  lang,
  metrics,
  cpuHistory,
  ramHistory,
  trimmingRam,
  ramToast,
  onTrimRam,
  onStartSafeScan,
}) => {
  const t = getText(lang);
  const score = metrics?.healthScore ?? 85;
  const circumference = 2 * Math.PI * 38;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const scoreTone =
    score >= 80
      ? { ring: '#059669', badge: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300', label: t.healthGood }
      : score >= 60
        ? { ring: '#d97706', badge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300', label: t.healthWarn }
        : { ring: '#e11d48', badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300', label: t.healthCrit };

  return (
    <div className="space-y-6">
      {/* Header + Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.dashTitle}</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">{t.dashSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onTrimRam}
            disabled={trimmingRam}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <Zap className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>{trimmingRam ? t.trimmingRam : t.trimRamCta}</span>
          </button>
          <button
            type="button"
            onClick={onStartSafeScan}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm shadow-teal-600/25 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t.scanSafeCta}</span>
          </button>
        </div>
      </div>

      {ramToast && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{ramToast}</span>
        </div>
      )}

      {/* Signature Health & Live Telemetry Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Health Score Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex items-center gap-5">
          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 92 92" className="w-24 h-24 -rotate-90">
              <circle
                cx="46"
                cy="46"
                r="38"
                fill="none"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="8"
              />
              <circle
                cx="46"
                cy="46"
                r="38"
                fill="none"
                stroke={scoreTone.ring}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold font-mono tabular-nums">{score}</span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">/100</span>
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-medium text-[var(--ink-secondary)]">{t.healthScore}</div>
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${scoreTone.badge}`}>
              {scoreTone.label}
            </span>
            {metrics && (
              <div className="text-xs text-[var(--ink-secondary)] pt-1 space-y-0.5">
                <div className="truncate font-medium text-[var(--ink-primary)]">{metrics.osCaption}</div>
                <div className="flex items-center gap-1 font-mono text-[11px]">
                  <Clock className="w-3 h-3" />
                  <span>
                    {t.uptimeLabel}: {formatUptime(metrics.uptimeSeconds, lang)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CPU Live Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                <Cpu className="w-3.5 h-3.5 text-teal-600" />
                <span>{t.cpuLabel}</span>
              </div>
              <div className="text-xs text-[var(--ink-secondary)] truncate mt-0.5" title={metrics?.cpuName}>
                {metrics?.cpuName ?? '—'}
              </div>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {metrics ? `${metrics.cpuLoadPct.toFixed(0)}%` : '—'}
            </div>
          </div>
          <Sparkline
            values={cpuHistory}
            strokeColor="#0d9488"
            fillColor="rgba(13, 148, 136, 0.12)"
          />
        </div>

        {/* RAM Live Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                <MemoryStick className="w-3.5 h-3.5 text-indigo-500" />
                <span>{t.ramLabel}</span>
              </div>
              <div className="text-xs text-[var(--ink-secondary)] font-mono tabular-nums mt-0.5">
                {metrics
                  ? `${formatBytes(metrics.ramUsedBytes)} / ${formatBytes(metrics.ramTotalBytes)}`
                  : '—'}
              </div>
            </div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                (metrics?.ramUsedPct ?? 0) >= 80 ? 'text-amber-600 dark:text-amber-400' : ''
              }`}
            >
              {metrics ? `${metrics.ramUsedPct.toFixed(1)}%` : '—'}
            </div>
          </div>
          <Sparkline
            values={ramHistory}
            strokeColor={(metrics?.ramUsedPct ?? 0) >= 80 ? '#d97706' : '#4f46e5'}
            fillColor={
              (metrics?.ramUsedPct ?? 0) >= 80
                ? 'rgba(217, 119, 6, 0.12)'
                : 'rgba(79, 70, 229, 0.12)'
            }
          />
          {metrics && (
            <div className="text-[11px] font-mono tabular-nums text-[var(--ink-secondary)] flex justify-between">
              <span>
                {t.commitLabel}: {formatBytes(metrics.commitUsedBytes)}
              </span>
              <span>Pagefile: {(metrics.pagefileAllocatedMB / 1024).toFixed(1)} GB</span>
            </div>
          )}
        </div>
      </div>

      {/* Automatic Alerts & Drive Storage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Drive Storage */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <HardDrive className="w-4 h-4 text-teal-600" />
            <span>{t.storageTitle}</span>
          </div>
          <div className="space-y-4">
            {(metrics?.drives ?? []).map((drive) => {
              const barColor =
                drive.usedPct >= 85
                  ? 'bg-rose-500'
                  : drive.usedPct >= 75
                    ? 'bg-amber-500'
                    : 'bg-teal-600';
              return (
                <div key={drive.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold">
                      {drive.id}{' '}
                      <span className="font-normal text-[var(--ink-secondary)]">({drive.label})</span>
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
                      <strong className="text-[var(--ink-primary)]">{formatBytes(drive.freeBytes)}</strong>{' '}
                      {t.freeSpace} • {drive.usedPct.toFixed(1)}% {t.usedSpace}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.min(100, drive.usedPct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
                    {formatBytes(drive.usedBytes)} / {formatBytes(drive.totalBytes)}
                  </div>
                </div>
              );
            })}
            {(!metrics || metrics.drives.length === 0) && (
              <div className="text-sm text-[var(--ink-secondary)]">Memuat kapasitas drive...</div>
            )}
          </div>
        </div>

        {/* Automatic Health Alerts */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="text-sm font-semibold">{t.alertsTitle}</div>
          {metrics && metrics.alerts.length > 0 ? (
            <div className="space-y-2.5">
              {metrics.alerts.map((alert, i) => (
                <div
                  key={`${alert.code}-${i}`}
                  className={`flex items-start gap-2.5 p-3 rounded-xl text-xs leading-relaxed border ${
                    alert.severity === 'critical'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-900 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lang === 'id' ? alert.messageId : alert.messageEn}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{t.allHealthy}</span>
            </div>
          )}
        </div>
      </div>

      {/* Grouped Top Processes (Task Manager Style) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-sm font-semibold">{t.topProcessesTitle}</h2>
          <span className="text-[11px] font-mono text-[var(--ink-secondary)]">LIVE • 2.5s</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--bg-canvas)] text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
              <tr>
                <th className="py-2.5 px-5 font-medium">{t.colApp}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.colProcs}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t.colRam}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t.colCommit}</th>
                <th className="py-2.5 px-5 font-medium text-right">{t.colCpu}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(metrics?.topProcesses ?? []).map((proc) => {
                const heavy = proc.workingSetMB >= 500;
                return (
                  <tr key={proc.name} className="hover:bg-[var(--bg-canvas)]/60 transition-colors">
                    <td className="py-2.5 px-5 font-medium flex items-center gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          heavy ? 'bg-amber-500' : 'bg-teal-500/70'
                        }`}
                      />
                      <span>{proc.name}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                      {proc.instances}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                        heavy ? 'text-amber-600 dark:text-amber-400' : ''
                      }`}
                    >
                      {proc.workingSetMB.toFixed(1)} MB
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                      {proc.commitMB.toFixed(1)} MB
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                      {proc.cpuSeconds.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
