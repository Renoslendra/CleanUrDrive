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
} from 'lucide-react';
import type { Language } from '../../../shared/types.js';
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
  pendingAdminCount,
  reclaimableLabel,
  children,
}) => {
  const t = getText(lang);

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'dashboard', label: t.navDashboard, icon: Activity },
    { id: 'cleaner', label: t.navCleaner, icon: HardDrive, badge: reclaimableLabel },
    {
      id: 'startup',
      label: t.navStartup,
      icon: SlidersHorizontal,
      badge: pendingAdminCount > 0 ? `${pendingAdminCount}` : undefined,
    },
    { id: 'history', label: t.navHistory, icon: History },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Utility Sidebar */}
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between p-4 gap-5">
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-3 px-1">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shadow-teal-600/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base leading-tight tracking-tight">Clean Ur Drive</div>
              <div className="text-xs text-[var(--ink-secondary)]">{t.appTagline}</div>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="grid grid-cols-2 md:grid-cols-1 gap-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 ${
                    active
                      ? 'bg-teal-600/12 text-teal-700 dark:text-teal-300 font-semibold'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-600 dark:text-teal-400' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-full bg-teal-600 text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Controls */}
        <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
          {/* Dry-Run Toggle */}
          <button
            type="button"
            onClick={onToggleDryRun}
            aria-pressed={dryRun}
            className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
              dryRun
                ? 'border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <FlaskConical className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{t.dryRunLabel}</div>
                <div className="text-[10px] opacity-80 truncate">{t.dryRunHint}</div>
              </div>
            </div>
            <span
              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                dryRun ? 'bg-amber-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
            </span>
          </button>

          {/* Language & Theme */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLang}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? 'ID' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{dark ? t.lightMode : t.darkMode}</span>
            </button>
          </div>

          {/* Local Offline Status */}
          <div className="flex items-center gap-2 px-2 text-[11px] text-[var(--ink-secondary)]">
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
              }`}
            />
            <span className="font-mono truncate">{t.offlineBadge}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-8">
        <div className="max-w-5xl mx-auto">{children}</div>
      </main>
    </div>
  );
};
