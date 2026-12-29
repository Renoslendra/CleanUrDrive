import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Trash2,
  FlaskConical,
  CheckCircle2,
  Recycle,
  ChevronDown,
  ChevronUp,
  KeyRound,
} from 'lucide-react';
import type {
  CleanRequest,
  CleanResult,
  Language,
  ProtectedZone,
  ScanSummary,
  ScanTargetResult,
} from '../../../shared/types.js';
import { formatBytes } from '../lib/format.js';
import { getText } from '../lib/i18n.js';

interface CleanerTabProps {
  lang: Language;
  dryRun: boolean;
  onToggleDryRun: () => void;
  scanSummary: ScanSummary | null;
  scanning: boolean;
  cleaning: boolean;
  cleanResult: CleanResult | null;
  protectedZones: ProtectedZone[];
  onScan: () => void;
  onClean: (req: CleanRequest) => void;
  onQueueAdminTarget: (targetId: string) => void;
}

export const CleanerTab: React.FC<CleanerTabProps> = ({
  lang,
  dryRun,
  scanSummary,
  scanning,
  cleaning,
  cleanResult,
  protectedZones,
  onScan,
  onClean,
  onQueueAdminTarget,
}) => {
  const t = getText(lang);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedDownloads, setSelectedDownloads] = useState<Set<string>>(new Set());
  const [showDownloadsList, setShowDownloadsList] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Auto-select ONLY non-admin Tier 1 safe items with bytes > 0 after a fresh scan
  useEffect(() => {
    if (!scanSummary) return;
    const safeDefaults = new Set<string>();
    for (const item of scanSummary.targets) {
      if (item.tier === 1 && !item.requiresAdmin && item.bytes > 0) {
        safeDefaults.add(item.id);
      }
    }
    setSelectedIds(safeDefaults);
    setSelectedDownloads(new Set());
  }, [scanSummary]);

  const tier1Targets = useMemo(
    () => (scanSummary?.targets ?? []).filter((x) => x.tier === 1),
    [scanSummary]
  );
  const tier2Targets = useMemo(
    () => (scanSummary?.targets ?? []).filter((x) => x.tier === 2),
    [scanSummary]
  );

  const toggleTarget = (item: ScanTargetResult) => {
    if (item.requiresAdmin) return;
    const next = new Set(selectedIds);
    if (next.has(item.id)) {
      next.delete(item.id);
      if (item.id === 'downloads-installers') {
        setSelectedDownloads(new Set());
      }
    } else {
      next.add(item.id);
      if (item.id === 'downloads-installers' && scanSummary) {
        setSelectedDownloads(new Set(scanSummary.downloadInstallers.map((d) => d.name)));
        setShowDownloadsList(true);
      }
    }
    setSelectedIds(next);
  };

  const toggleDownloadFile = (fileName: string) => {
    const nextFiles = new Set(selectedDownloads);
    if (nextFiles.has(fileName)) {
      nextFiles.delete(fileName);
    } else {
      nextFiles.add(fileName);
    }
    setSelectedDownloads(nextFiles);

    const nextIds = new Set(selectedIds);
    if (nextFiles.size > 0) {
      nextIds.add('downloads-installers');
    } else {
      nextIds.delete('downloads-installers');
    }
    setSelectedIds(nextIds);
  };

  const selectedTargetsList = useMemo(() => {
    if (!scanSummary) return [];
    return scanSummary.targets.filter((item) => selectedIds.has(item.id) && !item.requiresAdmin);
  }, [scanSummary, selectedIds]);

  const selectedBytes = useMemo(() => {
    if (!scanSummary) return 0;
    let sum = 0;
    for (const item of selectedTargetsList) {
      if (item.id === 'downloads-installers') {
        for (const dl of scanSummary.downloadInstallers) {
          if (selectedDownloads.has(dl.name)) sum += dl.bytes;
        }
      } else {
        sum += item.bytes;
      }
    }
    return sum;
  }, [scanSummary, selectedTargetsList, selectedDownloads]);

  const selectAllTier1 = () => {
    const next = new Set(selectedIds);
    for (const item of tier1Targets) {
      if (!item.requiresAdmin && item.bytes > 0) next.add(item.id);
    }
    setSelectedIds(next);
  };

  const clearAllSelection = () => {
    setSelectedIds(new Set());
    setSelectedDownloads(new Set());
  };

  const handleConfirmClean = () => {
    setConfirmOpen(false);
    onClean({
      targetIds: selectedTargetsList.map((x) => x.id),
      downloadFiles: Array.from(selectedDownloads),
      dryRun,
    });
  };

  const renderCard = (item: ScanTargetResult) => {
    const checked = selectedIds.has(item.id);
    const label = lang === 'id' ? item.labelId : item.labelEn;
    const desc = lang === 'id' ? item.descriptionId : item.descriptionEn;
    const impact = lang === 'id' ? item.impactId : item.impactEn;
    const isDownloads = item.id === 'downloads-installers';

    return (
      <div
        key={item.id}
        className={`rounded-2xl border p-4 transition-colors ${
          checked
            ? 'border-teal-500/60 bg-teal-50/40 dark:bg-teal-950/20'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="flex items-start gap-3.5">
          {!item.requiresAdmin ? (
            <input
              type="checkbox"
              aria-label={label}
              checked={checked}
              onChange={() => toggleTarget(item)}
              disabled={item.bytes === 0 && item.deleteMode !== 'command'}
              className="mt-1 w-4 h-4 accent-teal-600 rounded cursor-pointer disabled:opacity-40"
            />
          ) : (
            <KeyRound className="w-4 h-4 mt-1 text-amber-600 shrink-0" />
          )}

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm">{label}</span>
                {item.requiresAdmin && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {t.adminBadge}
                  </span>
                )}
                {item.deleteMode === 'recycle-bin' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/12 text-sky-700 dark:text-sky-300">
                    <Recycle className="w-3 h-3" />
                    {t.recycleBinNote}
                  </span>
                )}
              </div>

              <div className="text-right shrink-0">
                <span className="font-mono tabular-nums font-bold text-sm">
                  {formatBytes(item.bytes)}
                </span>
                {item.fileCount > 0 && (
                  <span className="ml-2 text-xs font-mono text-[var(--ink-secondary)]">
                    ({item.fileCount.toLocaleString()} {t.filesUnit})
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{desc}</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{impact}</p>

            {item.requiresAdmin && item.bytes > 0 && (
              <div className="pt-1.5">
                <button
                  type="button"
                  onClick={() => onQueueAdminTarget(item.id)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-amber-400/70 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
                >
                  {t.queueAdminBtn}
                </button>
              </div>
            )}

            {isDownloads && scanSummary && scanSummary.downloadInstallers.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowDownloadsList((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {showDownloadsList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>
                    {selectedDownloads.size}/{scanSummary.downloadInstallers.length} installer (.exe/.msi)
                  </span>
                </button>

                {showDownloadsList && (
                  <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
                    {scanSummary.downloadInstallers.map((dl) => (
                      <label
                        key={dl.name}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-[var(--bg-surface)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedDownloads.has(dl.name)}
                            onChange={() => toggleDownloadFile(dl.name)}
                            className="accent-teal-600"
                          />
                          <span className="font-mono truncate">{dl.name}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[var(--ink-secondary)] shrink-0">
                          {formatBytes(dl.bytes)}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.cleanerTitle}</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">{t.cleanerSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onScan}
          disabled={scanning}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm shadow-teal-600/20 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Search className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
          <span>{scanning ? t.scanning : t.scanNow}</span>
        </button>
      </div>

      {/* Dry-Run Notice Banner */}
      {dryRun && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-800/60 text-amber-950 dark:text-amber-200">
          <FlaskConical className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
          <div className="text-sm">
            <div className="font-semibold">{t.dryRunBannerTitle}</div>
            <div className="text-xs opacity-90 mt-0.5">{t.dryRunBannerDesc}</div>
          </div>
        </div>
      )}

      {/* Result Banner */}
      {cleanResult && (
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/90 dark:bg-emerald-950/30 p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200 font-bold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>{cleanResult.dryRun ? t.resultSimTitle : t.resultTitle}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/50">
              <div className="text-[var(--ink-secondary)]">{t.resultFreed}</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatBytes(cleanResult.totalFreedBytes)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/50">
              <div className="text-[var(--ink-secondary)]">{t.resultDeleted}</div>
              <div className="text-lg font-bold font-mono tabular-nums">
                {cleanResult.totalDeletedFiles.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/50">
              <div className="text-[var(--ink-secondary)]">{t.resultSkipped}</div>
              <div className="text-lg font-bold font-mono tabular-nums">
                {cleanResult.totalSkippedFiles.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/50">
              <div className="text-[var(--ink-secondary)]">{t.resultRecycled}</div>
              <div className="text-lg font-bold font-mono tabular-nums">
                {cleanResult.recycledCount}
                {cleanResult.recycledBytes > 0 ? ` (${formatBytes(cleanResult.recycledBytes)})` : ''}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Empty State Before First Scan */}
      {!scanSummary ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-600/12 text-teal-600 mx-auto flex items-center justify-center">
            <Search className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold">{t.emptyPromptTitle}</h2>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">{t.emptyPromptDesc}</p>
          <button
            type="button"
            onClick={onScan}
            disabled={scanning}
            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>{scanning ? t.scanning : t.scanNow}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Quick Selection Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={selectAllTier1}
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {t.selectAllSafe}
              </button>
              <span className="text-[var(--border-subtle)]">|</span>
              <button
                type="button"
                onClick={clearAllSelection}
                className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                {t.clearSelection}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-xs text-[var(--ink-secondary)]">
                {t.selectedSummary}:{' '}
                <strong className="font-mono tabular-nums text-sm text-[var(--ink-primary)]">
                  {formatBytes(selectedBytes)}
                </strong>
              </div>
              <button
                type="button"
                disabled={cleaning || selectedTargetsList.length === 0}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                {dryRun ? <FlaskConical className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                <span>{cleaning ? t.cleaning : dryRun ? t.simulateCta : t.cleanCta}</span>
              </button>
            </div>
          </div>

          {/* Tier 1 Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold">{t.tier1Title}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  {t.tier1Badge}
                </span>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatBytes(scanSummary.totalTier1Bytes)}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3">{tier1Targets.map(renderCard)}</div>
          </section>

          {/* Tier 2 Section */}
          <section className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-600" />
                <h2 className="text-base font-bold">{t.tier2Title}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
                  {t.tier2Badge}
                </span>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {formatBytes(scanSummary.totalTier2Bytes)}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3">{tier2Targets.map(renderCard)}</div>
          </section>
        </>
      )}

      {/* Tier 3 Protected Zones Panel (Always visible reassurance) */}
      <section className="rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-5 space-y-3">
        <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300">
          <Lock className="w-4 h-4" />
          <h2 className="text-sm font-bold">{t.tier3Title}</h2>
        </div>
        <p className="text-xs text-rose-900/80 dark:text-rose-200/80">{t.tier3Desc}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {protectedZones.map((zone) => (
            <div
              key={zone.id}
              className="flex items-start gap-2 p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/50 border border-rose-200/60 dark:border-rose-900/40 text-xs"
            >
              <Lock className="w-3.5 h-3.5 mt-0.5 text-rose-600 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-[var(--ink-primary)]">
                  {lang === 'id' ? zone.labelId : zone.labelEn}
                </div>
                <div className="font-mono text-[11px] text-[var(--ink-secondary)] truncate">
                  {zone.path}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Explicit Confirmation Modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold">{dryRun ? t.modalSimTitle : t.modalTitle}</h3>
            <p className="text-sm text-[var(--ink-secondary)]">{t.modalDesc}</p>

            <ul className="max-h-52 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              {selectedTargetsList.map((item) => (
                <li key={item.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs gap-2">
                  <span className="font-medium truncate">
                    {lang === 'id' ? item.labelId : item.labelEn}
                  </span>
                  <span className="font-mono tabular-nums font-semibold shrink-0">
                    {item.id === 'downloads-installers'
                      ? `${selectedDownloads.size} file`
                      : formatBytes(item.bytes)}
                  </span>
                </li>
              ))}
            </ul>

            {selectedIds.has('downloads-installers') && (
              <p className="text-xs p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200">
                {t.modalRecycleWarning}
              </p>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
              <div className="text-sm">
                Total:{' '}
                <strong className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {formatBytes(selectedBytes)}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {t.modalCancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClean}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {t.modalConfirm}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
