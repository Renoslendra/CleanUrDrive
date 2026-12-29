import React from 'react';
import {
  Power,
  Shield,
  RotateCcw,
  KeyRound,
  RefreshCw,
  CheckCircle2,
  X,
} from 'lucide-react';
import type {
  AdminAction,
  AdminApplyResponse,
  Language,
  ServiceCatalogItem,
  StartupEntry,
} from '../../../shared/types.js';
import { getText } from '../lib/i18n.js';

interface StartupServicesTabProps {
  lang: Language;
  startups: StartupEntry[];
  services: ServiceCatalogItem[];
  loading: boolean;
  adminQueue: AdminAction[];
  applyingAdmin: boolean;
  adminFeedback: AdminApplyResponse | null;
  onRefresh: () => void;
  onToggleHkcu: (name: string, enabled: boolean) => void;
  onQueueAdminAction: (action: AdminAction) => void;
  onClearAdminQueue: () => void;
  onApplyAdminQueue: () => void;
}

export const StartupServicesTab: React.FC<StartupServicesTabProps> = ({
  lang,
  startups,
  services,
  loading,
  adminQueue,
  applyingAdmin,
  adminFeedback,
  onRefresh,
  onToggleHkcu,
  onQueueAdminAction,
  onClearAdminQueue,
  onApplyAdminQueue,
}) => {
  const t = getText(lang);

  const isServiceQueued = (name: string) =>
    adminQueue.some(
      (a) => (a.type === 'service-manual' || a.type === 'service-restore') && a.serviceName === name
    );

  const isHklmQueued = (name: string) =>
    adminQueue.some((a) => a.type === 'hklm-startup' && a.name === name);

  return (
    <div className="space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.startupTitle}</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">{t.startupSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {adminFeedback && (
        <div
          className={`p-4 rounded-2xl border text-sm space-y-1 ${
            adminFeedback.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {adminFeedback.cancelled
                ? 'Konfirmasi UAC dibatalkan oleh pengguna.'
                : adminFeedback.ok
                  ? 'Seluruh perubahan Administrator berhasil diterapkan.'
                  : 'Sebagian perubahan selesai dengan catatan.'}
            </span>
          </div>
          {adminFeedback.results.map((r, i) => (
            <div key={i} className="text-xs font-mono opacity-90">
              • {r.status.toUpperCase()}: {r.message}
            </div>
          ))}
        </div>
      )}

      {/* Startup Apps */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Power className="w-4 h-4 text-teal-600" />
          <h2 className="text-base font-bold">{t.startupAppsHeading}</h2>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {startups.length === 0 ? (
            <div className="p-6 text-sm text-[var(--ink-secondary)]">{t.startupEmpty}</div>
          ) : (
            startups.map((entry) => {
              const queued = entry.requiresAdmin && isHklmQueued(entry.name);
              return (
                <div
                  key={entry.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{entry.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          entry.requiresAdmin
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                        }`}
                      >
                        {entry.requiresAdmin ? t.hklmBadge : t.hkcuBadge}
                      </span>
                      {queued && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          {t.queuedBadge}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[var(--ink-secondary)] truncate" title={entry.command}>
                      {entry.command}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        entry.enabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {entry.enabled ? t.enabledText : t.disabledText}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={entry.enabled}
                      onClick={() => {
                        if (!entry.requiresAdmin) {
                          onToggleHkcu(entry.name, !entry.enabled);
                        } else if (entry.scope === 'HKLM' || entry.scope === 'HKLM_WOW64') {
                          onQueueAdminAction({
                            type: 'hklm-startup',
                            name: entry.name,
                            scope: entry.scope,
                            enabled: !entry.enabled,
                          });
                        }
                      }}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
                        entry.enabled
                          ? 'bg-teal-600 justify-end'
                          : 'bg-slate-300 dark:bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Curated Known-Safe Services */}
      <section className="space-y-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-600" />
            <h2 className="text-base font-bold">{t.servicesHeading}</h2>
          </div>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">{t.servicesSub}</p>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {services.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--ink-secondary)]">
              {t.servicesEmpty}
            </div>
          ) : (
            services.map((svc) => {
              const queued = isServiceQueued(svc.name);
              const isManual = svc.startMode.toLowerCase() === 'manual';
              return (
                <div
                  key={svc.name}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{svc.displayName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                        {svc.startMode} • {svc.status}
                      </span>
                      {queued && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          {t.queuedBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {lang === 'id' ? svc.descriptionId : svc.descriptionEn}
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      {lang === 'id' ? svc.impactId : svc.impactEn}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isManual ? (
                      <button
                        type="button"
                        onClick={() =>
                          onQueueAdminAction({ type: 'service-manual', serviceName: svc.name })
                        }
                        className="px-3.5 py-2 rounded-xl border border-amber-400/70 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-semibold cursor-pointer"
                      >
                        {t.setManualBtn}
                      </button>
                    ) : svc.canRestore ? (
                      <button
                        type="button"
                        onClick={() =>
                          onQueueAdminAction({ type: 'service-restore', serviceName: svc.name })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.restoreBtn}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 px-2">
                        Manual ✓
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Floating Admin UAC Batch Action Bar */}
      {adminQueue.length > 0 && (
        <div className="fixed bottom-5 right-5 left-5 md:left-72 z-40 max-w-4xl mx-auto">
          <div className="rounded-2xl bg-slate-900 dark:bg-teal-950 text-white border border-slate-700 dark:border-teal-700 px-5 py-3.5 shadow-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium">{t.floatingAdminText(adminQueue.length)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearAdminQueue}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t.clearQueueBtn}</span>
              </button>
              <button
                type="button"
                disabled={applyingAdmin}
                onClick={onApplyAdminQueue}
                className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {applyingAdmin ? t.applyingAdmin : t.applyAdminBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
