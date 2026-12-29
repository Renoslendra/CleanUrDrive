import React from 'react';
import {
  Activity,
  HardDrive,
  SlidersHorizontal,
  History,
  ShieldCheck,
  Sun,
  Moon,
  FlaskConical,
  Languages,
  Search,
  Zap,
} from 'lucide-react';
import type { Language, SystemSnapshot } from '../../../shared/types.js';
import { formatBytes } from '../lib/format.js';
import { getText } from '../lib/i18n.js';

export type TabId = 'dashboard' | 'cleaner' | 'startup' | 'history';

interface LayoutProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  lang: Language;
  onToggleLang: () => void;
  dark: boolean;
  onToggleDark: () => void;
  dryRun: boolean;
  onToggleDryRun: () => void;
  connected: boolean;
  metrics: SystemSnapshot | null;
  trimmingRam: boolean;
  onTrimRam: () => void;
  onOpenCommandPalette: () => void;
  pendingAdminCount: number;
  reclaimableLabel?: string;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  lang,
  onToggleLang,
  dark,
  onToggleDark,
  dryRun,
  onToggleDryRun,
  connected,
  metrics,
  trimmingRam,
  onTrimRam,
  onOpenCommandPalette,
  pendingAdminCount,
  reclaimableLabel,
  children,
}) => {
  const t = getText(lang);
  const primaryDrive = metrics?.drives?.[0] ?? null;

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeTone?: 'safe' | 'warn';
  }> = [
    { id: 'cleaner', label: t.navCleaner, icon: HardDrive, badge: reclaimableLabel, badgeTone: 'safe' },
    {
      id: 'dashboard',
      label: t.navDashboard,
      icon: Activity,
      badge: metrics ? `${Math.round(metrics.ramUsedPct)}%` : undefined,
      badgeTone: (metrics?.ramUsedPct ?? 0) >= 80 ? 'warn' : undefined,
    },
    {
      id: 'startup',
      label: t.navStartup,
      icon: SlidersHorizontal,
      badge: pendingAdminCount > 0 ? `${pendingAdminCount}` : undefined,
      badgeTone: 'warn',
    },
    { id: 'history', label: t.navHistory, icon: History },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Precision Desktop Rail */}
      <aside
        className="w-full md:w-60 shrink-0 border-b md:border-b-0 md:border-r flex flex-col justify-between p-3.5 gap-4"
        style={{ background: 'var(--bg-rail)' }}
      >
        <div className="space-y-4">
          {/* Brand Lockup */}
          <div className="flex items-center gap-2.5 px-1.5 pt-0.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--specular-top)',
              }}
            >
              <ShieldCheck className="w-4 h-4 text-[var(--tier-safe)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[13.5px] leading-tight tracking-tight truncate">
                Clean Ur Drive
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] truncate">{t.appTagline}</div>
            </div>
          </div>

          {/* Raycast-style Command Palette Trigger */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.commandTrigger}</span>
            </span>
            <span className="cud-kbd shrink-0">Ctrl K</span>
          </button>

          {/* Navigation */}
          <nav className="grid grid-cols-2 md:grid-cols-1 gap-1" aria-label={t.primaryNavAria}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer"
                  style={{
                    background: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    fontWeight: active ? 600 : 500,
                    boxShadow: active ? 'var(--specular-top)' : 'none',
                    border: active ? '1px solid var(--border-hairline)' : '1px solid transparent',
                  }}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className="px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums rounded"
                      style={{
                        background:
                          item.badgeTone === 'safe'
                            ? 'var(--tier-safe-soft)'
                            : item.badgeTone === 'warn'
                              ? 'var(--tier-review-soft)'
                              : 'var(--bg-inset)',
                        color:
                          item.badgeTone === 'safe'
                            ? 'var(--tier-safe)'
                            : item.badgeTone === 'warn'
                              ? 'var(--tier-review)'
                              : 'var(--ink-secondary)',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Rail Controls */}
        <div className="space-y-2.5 pt-3 border-t">
          <button
            type="button"
            onClick={onToggleDryRun}
            aria-pressed={dryRun}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
            style={{
              background: dryRun ? 'var(--tier-review-soft)' : 'var(--bg-surface)',
              border: `1px solid ${dryRun ? 'var(--tier-review)' : 'var(--border-hairline)'}`,
              color: dryRun ? 'var(--tier-review)' : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2 min-w-0">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium truncate">{t.dryRunLabel}</span>
            </span>
            <span
              className="w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors shrink-0"
              style={{
                background: dryRun ? 'var(--tier-review)' : 'var(--border-strong)',
                justifyContent: dryRun ? 'flex-end' : 'flex-start',
              }}
            >
              <span
                className="w-3.5 h-3.5 rounded-full"
                style={{
                  background: dryRun ? 'var(--switch-knob-active)' : 'var(--switch-knob-off)',
                }}
              />
            </span>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={t.langSwitchAria}
              className="cud-btn-secondary flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
              <span>{lang.toUpperCase()}</span>
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              className="cud-btn-secondary flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer"
            >
              {dark ? (
                <Sun className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
              )}
              <span>{dark ? t.lightMode : t.darkMode}</span>
            </button>
          </div>

          <div
            className="flex items-center gap-2 px-1.5 pt-0.5 text-[11px] text-[var(--ink-muted)]"
            title={connected ? t.statusConnected : t.statusReconnecting}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              aria-hidden="true"
              style={{
                background: connected ? 'var(--tier-safe)' : 'var(--tier-review)',
              }}
            />
            <span className="font-mono truncate">
              {connected ? t.offlineBadge : t.statusReconnecting}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Column: Top Live Telemetry Strip + Workspace */}
      <div className="flex-1 min-w-0 flex flex-col md:min-h-screen">
        <header
          className="sticky top-0 z-30 border-b px-4 md:px-7 py-2.5 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
          style={{ background: 'color-mix(in srgb, var(--bg-rail) 88%, transparent)' }}
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums">
            <div className="flex items-center gap-2">
              <span className="text-[var(--ink-muted)]">{t.stripCpu}</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {metrics ? `${metrics.cpuLoadPct.toFixed(0)}%` : '—'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[var(--ink-muted)]">{t.stripRam}</span>
              <span
                className="font-semibold"
                style={{
                  color:
                    (metrics?.ramUsedPct ?? 0) >= 80
                      ? 'var(--tier-review)'
                      : 'var(--series-ram)',
                }}
              >
                {metrics
                  ? `${formatBytes(metrics.ramUsedBytes)} / ${formatBytes(metrics.ramTotalBytes)} (${metrics.ramUsedPct.toFixed(0)}%)`
                  : '—'}
              </span>
            </div>
            {primaryDrive && (
              <div className="flex items-center gap-2">
                <span className="text-[var(--ink-muted)]">
                  {primaryDrive.id} {t.stripFreeUnit}
                </span>
                <span
                  className="font-semibold"
                  style={{
                    color:
                      primaryDrive.usedPct >= 85
                        ? 'var(--tier-locked)'
                        : 'var(--tier-safe)',
                  }}
                >
                  {formatBytes(primaryDrive.freeBytes)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTrimRam}
              disabled={trimmingRam}
              className="cud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5 text-[var(--series-ram)]" aria-hidden="true" />
              <span>{trimmingRam ? t.stripTrimming : t.stripTrimRam}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-4 md:p-7">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
};
