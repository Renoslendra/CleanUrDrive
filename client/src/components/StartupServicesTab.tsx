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
  onToggleAdminAction: (action: AdminAction) => void;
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
  onToggleAdminAction,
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
    <div className="space-y-5 pb-24 cud-animate-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t.startupTitle}</h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{t.startupSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="cud-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {adminFeedback && (
        <div
          className="p-4 rounded-xl text-xs space-y-1.5"
          style={{
            background: adminFeedback.ok ? 'var(--tier-safe-soft)' : 'var(--tier-review-soft)',
            border: `1px solid ${adminFeedback.ok ? 'var(--tier-safe)' : 'var(--tier-review)'}`,
            color: adminFeedback.ok ? 'var(--tier-safe)' : 'var(--tier-review)',
          }}
        >
          <div className="font-semibold flex items-center gap-2 text-sm">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {adminFeedback.cancelled
                ? t.adminCancelled
                : adminFeedback.ok
                  ? t.adminSuccess
                  : t.adminPartial}
            </span>
          </div>
          {adminFeedback.results.map((r, i) => (
            <div key={i} className="font-mono opacity-90">
              • {r.status.toUpperCase()}: {r.message}
            </div>
          ))}
        </div>
      )}

      {/* Startup Apps Panel */}
      <section className="cud-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b bg-[var(--bg-rail)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Power className="w-4 h-4 text-[var(--series-ram)]" />
            <h2 className="text-sm font-semibold">{t.startupAppsHeading}</h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">{startups.length}</span>
        </div>

        <div className="divide-y">
          {startups.length === 0 ? (
            <div className="p-5 text-xs text-[var(--ink-muted)]">{t.startupEmpty}</div>
          ) : (
            startups.map((entry) => {
              const queued = entry.requiresAdmin && isHklmQueued(entry.name);
              const displayedEnabled = queued ? !entry.enabled : entry.enabled;

              return (
                <div
                  key={entry.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[13px]">{entry.name}</span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                        style={{
                          background: entry.requiresAdmin
                            ? 'var(--tier-review-soft)'
                            : 'var(--tier-safe-soft)',
                          color: entry.requiresAdmin
                            ? 'var(--tier-review)'
                            : 'var(--tier-safe)',
                        }}
                      >
                        {entry.requiresAdmin ? t.hklmBadge : t.hkcuBadge}
                      </span>
                      {queued && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-400">
                          {t.queuedBadge}
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11px] font-mono text-[var(--ink-muted)] truncate"
                      title={entry.command}
                    >
                      {entry.command}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className="text-xs font-medium"
                      style={{
                        color: displayedEnabled ? 'var(--tier-safe)' : 'var(--ink-muted)',
                      }}
                    >
                      {displayedEnabled ? t.enabledText : t.disabledText}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={displayedEnabled}
                      onClick={() => {
                        if (!entry.requiresAdmin) {
                          onToggleHkcu(entry.name, !entry.enabled);
                        } else if (entry.scope === 'HKLM' || entry.scope === 'HKLM_WOW64') {
                          onToggleAdminAction({
                            type: 'hklm-startup',
                            name: entry.name,
                            scope: entry.scope,
                            enabled: !entry.enabled,
                          });
                        }
                      }}
                      className="w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer flex items-center"
                      style={{
                        background: displayedEnabled ? 'var(--tier-safe)' : 'var(--border-strong)',
                        justifyContent: displayedEnabled ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Curated Services Panel */}
      <section className="cud-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b bg-[var(--bg-rail)] space-y-0.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--tier-safe)]" />
              <h2 className="text-sm font-semibold">{t.servicesHeading}</h2>
            </div>
            <span className="font-mono text-[11px] text-[var(--ink-muted)]">{services.length}</span>
          </div>
          <p className="text-[11.5px] text-[var(--ink-secondary)]">{t.servicesSub}</p>
        </div>

        <div className="divide-y">
          {services.length === 0 ? (
            <div className="p-5 text-xs text-[var(--ink-muted)]">{t.servicesEmpty}</div>
          ) : (
            services.map((svc) => {
              const queued = isServiceQueued(svc.name);
              const isManual = svc.startMode.toLowerCase() === 'manual';
              return (
                <div
                  key={svc.name}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[13px]">{svc.displayName}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10.5px] font-mono bg-[var(--bg-inset)] text-[var(--ink-secondary)] border">
                        {svc.startMode} · {svc.status}
                      </span>
                      {queued && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-400">
                          {t.queuedBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {lang === 'id' ? svc.descriptionId : svc.descriptionEn}
                    </p>
                    <p className="text-[11.5px] text-[var(--tier-safe)]">
                      {lang === 'id' ? svc.impactId : svc.impactEn}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {!isManual ? (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleAdminAction({ type: 'service-manual', serviceName: svc.name })
                        }
                        className="cud-btn-secondary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                        style={
                          queued
                            ? { borderColor: 'var(--tier-review)', color: 'var(--tier-review)' }
                            : undefined
                        }
                      >
                        {queued ? `${t.queuedBadge} ✓` : t.setManualBtn}
                      </button>
                    ) : svc.canRestore ? (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleAdminAction({ type: 'service-restore', serviceName: svc.name })
                        }
                        className="cud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.restoreBtn}</span>
                      </button>
                    ) : (
                      <span className="font-mono text-xs text-[var(--tier-safe)]">Manual ✓</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Floating Admin UAC Deck */}
      {adminQueue.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 md:left-[264px] z-40 max-w-6xl mx-auto cud-animate-in">
          <div
            className="rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
            style={{
              background: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
              border: '1px solid var(--tier-review)',
              boxShadow: '0 16px 40px rgba(0,0,0,0.45), var(--specular-top)',
            }}
          >
            <div className="flex items-center gap-2.5 text-xs font-medium">
              <KeyRound className="w-4 h-4 text-[var(--tier-review)] shrink-0" />
              <span>{t.floatingAdminText(adminQueue.length)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearAdminQueue}
                className="cud-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t.clearQueueBtn}</span>
              </button>
              <button
                type="button"
                disabled={applyingAdmin}
                onClick={onApplyAdminQueue}
                className="cud-cta px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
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
