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
  KeyRound,
  FolderLock,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';
import type {
  CleanRequest,
  CleanResult,
  DiskDriveMetric,
  Language,
  ProtectedZone,
  ScanSummary,
  ScanTargetResult,
} from '../../../shared/types.js';
import { formatBytes } from '../lib/format.js';
import { getText } from '../lib/i18n.js';
import { StorageRibbon, type RibbonSegmentKey } from './StorageRibbon.js';

type FilterTab = 'all' | 'tier1' | 'tier2' | 'admin';

interface CleanerTabProps {
  lang: Language;
  dryRun: boolean;
  onToggleDryRun: () => void;
  scanSummary: ScanSummary | null;
  scanning: boolean;
  cleaning: boolean;
  cleanResult: CleanResult | null;
  primaryDrive: DiskDriveMetric | null;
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
  primaryDrive,
  protectedZones,
  onScan,
  onClean,
  onQueueAdminTarget,
}) => {
  const t = getText(lang);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedDownloads, setSelectedDownloads] = useState<Set<string>>(new Set());
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [ribbonFilter, setRibbonFilter] = useState<RibbonSegmentKey>('all');
  const [query, setQuery] = useState('');
  const [showProtected, setShowProtected] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [queuedNoticeId, setQueuedNoticeId] = useState<string | null>(null);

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

    const sorted = [...scanSummary.targets].sort((a, b) => b.bytes - a.bytes);
    const firstNonEmpty = sorted.find((x) => x.bytes > 0) ?? sorted[0] ?? null;
    setInspectedId(firstNonEmpty?.id ?? null);
  }, [scanSummary]);

  // Escape key closes confirmation dialog
  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen]);

  const filteredTargets = useMemo(() => {
    if (!scanSummary) return [];
    const q = query.trim().toLowerCase();
    return [...scanSummary.targets]
      .filter((item) => {
        if (filterTab === 'tier1' && item.tier !== 1) return false;
        if (filterTab === 'tier2' && item.tier !== 2) return false;
        if (filterTab === 'admin' && !item.requiresAdmin) return false;
        if (ribbonFilter === 'browser' && !(item.tier === 1 && item.category === 'browser')) return false;
        if (
          ribbonFilter === 'gpu-app' &&
          !(item.tier === 1 && (item.category === 'gpu' || item.category === 'app' || item.category === 'system'))
        ) {
          return false;
        }
        if (ribbonFilter === 'dev' && !(item.tier === 1 && item.category === 'developer')) return false;
        if (ribbonFilter === 'tier2' && item.tier !== 2) return false;
        if (q) {
          const label = (lang === 'id' ? item.labelId : item.labelEn).toLowerCase();
          const desc = (lang === 'id' ? item.descriptionId : item.descriptionEn).toLowerCase();
          return label.includes(q) || desc.includes(q) || item.id.includes(q);
        }
        return true;
      })
      .sort((a, b) => b.bytes - a.bytes || a.tier - b.tier);
  }, [scanSummary, filterTab, ribbonFilter, query, lang]);

  const maxTargetBytes = useMemo(
    () => Math.max(1, ...filteredTargets.map((x) => x.bytes)),
    [filteredTargets]
  );

  const inspectedTarget = useMemo(() => {
    if (!scanSummary) return null;
    return (
      scanSummary.targets.find((x) => x.id === inspectedId) ??
      filteredTargets[0] ??
      scanSummary.targets[0] ??
      null
    );
  }, [scanSummary, inspectedId, filteredTargets]);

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
      }
    }
    setSelectedIds(next);
    setInspectedId(item.id);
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

  const { immediateBytes, recycleBinBytes } = useMemo(() => {
    if (!scanSummary) return { immediateBytes: 0, recycleBinBytes: 0 };
    let direct = 0;
    let recycled = 0;
    for (const item of selectedTargetsList) {
      if (item.id === 'downloads-installers') {
        for (const dl of scanSummary.downloadInstallers) {
          if (selectedDownloads.has(dl.name)) recycled += dl.bytes;
        }
      } else {
        direct += item.bytes;
      }
    }
    return { immediateBytes: direct, recycleBinBytes: recycled };
  }, [scanSummary, selectedTargetsList, selectedDownloads]);

  const selectAllTier1 = () => {
    if (!scanSummary) return;
    const next = new Set(selectedIds);
    for (const item of scanSummary.targets) {
      if (item.tier === 1 && !item.requiresAdmin && item.bytes > 0) next.add(item.id);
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

  const categoryDotColor = (item: ScanTargetResult) => {
    if (item.tier === 2) return '#fbbf24';
    if (item.category === 'browser') return '#38bdf8';
    if (item.category === 'developer') return '#a78bfa';
    return '#34d399';
  };

  return (
    <div className="space-y-4 pb-24 cud-animate-in">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t.cleanerTitle}</h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{t.cleanerSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={onScan}
          disabled={scanning}
          className="cud-cta inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          <Search className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          <span>{scanning ? t.scanning : t.scanNow}</span>
        </button>
      </div>

      {/* Interactive Storage Ribbon */}
      <StorageRibbon
        lang={lang}
        drive={primaryDrive}
        scanSummary={scanSummary}
        activeFilter={ribbonFilter}
        onSelectSegment={(seg) => {
          setRibbonFilter(seg);
          setFilterTab('all');
        }}
      />

      {/* Dry-Run Banner */}
      {dryRun && (
        <div
          className="flex items-center gap-3 px-4 py-3 rounded-xl text-xs"
          style={{
            background: 'var(--tier-review-soft)',
            border: '1px solid var(--tier-review)',
            color: 'var(--tier-review)',
          }}
        >
          <FlaskConical className="w-4 h-4 shrink-0" />
          <div>
            <strong className="font-semibold">{t.dryRunBannerTitle}</strong> — {t.dryRunBannerDesc}
          </div>
        </div>
      )}

      {/* Cleanup Result Strip */}
      {cleanResult && (
        <div
          className="rounded-xl p-4 space-y-3 cud-animate-in"
          style={{
            background: 'var(--tier-safe-soft)',
            border: '1px solid var(--tier-safe)',
          }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--tier-safe)]">
            <CheckCircle2 className="w-4 h-4" />
            <span>{cleanResult.dryRun ? t.resultSimTitle : t.resultTitle}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-lg p-2.5 bg-[var(--bg-surface)] border">
              <div className="text-[var(--ink-muted)]">{t.resultFreed}</div>
              <div className="text-base font-bold font-mono tabular-nums text-[var(--tier-safe)] mt-0.5">
                {formatBytes(cleanResult.totalFreedBytes)}
              </div>
            </div>
            <div className="rounded-lg p-2.5 bg-[var(--bg-surface)] border">
              <div className="text-[var(--ink-muted)]">{t.resultDeleted}</div>
              <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                {cleanResult.totalDeletedFiles.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg p-2.5 bg-[var(--bg-surface)] border">
              <div className="text-[var(--ink-muted)]">{t.resultSkipped}</div>
              <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                {cleanResult.totalSkippedFiles.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg p-2.5 bg-[var(--bg-surface)] border">
              <div className="text-[var(--ink-muted)]">{t.resultRecycled}</div>
              <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                {cleanResult.recycledCount}
                {cleanResult.recycledBytes > 0 ? ` (${formatBytes(cleanResult.recycledBytes)})` : ''}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Master-Detail Workspace */}
      {!scanSummary ? (
        <div className="cud-panel rounded-xl p-10 text-center space-y-3">
          <div
            className="w-11 h-11 rounded-xl mx-auto flex items-center justify-center"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}
          >
            <Search className="w-5 h-5 text-[var(--ink-secondary)]" />
          </div>
          <h2 className="text-base font-semibold">{t.emptyPromptTitle}</h2>
          <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto leading-relaxed">
            {t.emptyPromptDesc}
          </p>
          <button
            type="button"
            onClick={onScan}
            disabled={scanning}
            className="cud-cta mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{scanning ? t.scanning : t.scanNow}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Dense Size-Sorted Master List */}
          <div className="lg:col-span-7 cud-panel rounded-xl overflow-hidden flex flex-col">
            {/* Filter & Search Bar */}
            <div className="p-3 border-b space-y-2.5 bg-[var(--bg-rail)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['all', t.filterAll],
                      ['tier1', t.filterTier1],
                      ['tier2', t.filterTier2],
                      ['admin', t.filterAdmin],
                    ] as Array<[FilterTab, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setFilterTab(id);
                        setRibbonFilter('all');
                      }}
                      className="px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer"
                      style={{
                        background: filterTab === id && ribbonFilter === 'all' ? 'var(--bg-elevated)' : 'transparent',
                        color: filterTab === id && ribbonFilter === 'all' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        border:
                          filterTab === id && ribbonFilter === 'all'
                            ? '1px solid var(--border-strong)'
                            : '1px solid transparent',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={selectAllTier1}
                    className="text-[var(--tier-safe)] hover:underline font-medium cursor-pointer"
                  >
                    {t.selectAllSafe}
                  </button>
                  <span className="text-[var(--border-strong)]">·</span>
                  <button
                    type="button"
                    onClick={clearAllSelection}
                    className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    {t.clearSelection}
                  </button>
                </div>
              </div>

              <div
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg"
                style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
              >
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.filterSearchPlaceholder}
                  className="w-full bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
              </div>
            </div>

            {/* Rows */}
            <div className="divide-y max-h-[500px] overflow-y-auto">
              {filteredTargets.map((item) => {
                const checked = selectedIds.has(item.id);
                const isInspected = inspectedTarget?.id === item.id;
                const label = lang === 'id' ? item.labelId : item.labelEn;
                const barPct = item.bytes > 0 ? Math.max(3, (item.bytes / maxTargetBytes) * 100) : 0;

                return (
                  <div
                    key={item.id}
                    onClick={() => setInspectedId(item.id)}
                    className="px-3.5 py-2.5 flex items-center gap-3 cursor-pointer transition-colors"
                    style={{
                      background: isInspected ? 'var(--bg-elevated)' : 'transparent',
                    }}
                  >
                    {!item.requiresAdmin ? (
                      <input
                        type="checkbox"
                        aria-label={label}
                        checked={checked}
                        disabled={item.bytes === 0 && item.deleteMode !== 'command'}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleTarget(item)}
                        className="w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer disabled:opacity-35 shrink-0"
                      />
                    ) : (
                      <KeyRound className="w-3.5 h-3.5 text-[var(--tier-review)] shrink-0" />
                    )}

                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: categoryDotColor(item) }}
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium truncate">{label}</span>
                        <span
                          className="font-mono text-xs tabular-nums font-semibold shrink-0"
                          style={{
                            color:
                              item.bytes === 0
                                ? 'var(--ink-muted)'
                                : item.tier === 1
                                  ? 'var(--ink-primary)'
                                  : 'var(--tier-review)',
                          }}
                        >
                          {formatBytes(item.bytes)}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-3">
                        <div className="flex-1 h-1 rounded-full bg-[var(--bg-inset)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${barPct}%`,
                              backgroundColor: categoryDotColor(item),
                              opacity: checked ? 1 : 0.45,
                            }}
                          />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 text-[10.5px] font-mono text-[var(--ink-muted)]">
                          {item.deleteMode === 'recycle-bin' && (
                            <span className="text-sky-400">{t.recycleBinNote}</span>
                          )}
                          {item.requiresAdmin && (
                            <span className="text-[var(--tier-review)]">{t.adminBadge}</span>
                          )}
                          {item.fileCount > 0 && (
                            <span>
                              {item.fileCount.toLocaleString()} {t.filesUnit}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT PANE: Safety & Path Inspector */}
          <div className="lg:col-span-5 space-y-3">
            <div className="cud-panel rounded-xl p-5 space-y-4">
              {inspectedTarget ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                      style={{
                        background:
                          inspectedTarget.tier === 1
                            ? 'var(--tier-safe-soft)'
                            : 'var(--tier-review-soft)',
                        color:
                          inspectedTarget.tier === 1
                            ? 'var(--tier-safe)'
                            : 'var(--tier-review)',
                      }}
                    >
                      {inspectedTarget.tier === 1 ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )}
                      {inspectedTarget.tier === 1 ? t.tier1Badge : t.tier2Badge}
                    </span>

                    <span className="font-mono text-sm font-bold tabular-nums">
                      {formatBytes(inspectedTarget.bytes)}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold">
                      {lang === 'id' ? inspectedTarget.labelId : inspectedTarget.labelEn}
                    </h3>
                    <div className="mt-2.5 space-y-2.5 text-xs">
                      <div>
                        <div className="text-[var(--ink-muted)] font-medium mb-0.5">
                          {t.inspectorWhatIsIt}
                        </div>
                        <p className="text-[var(--ink-secondary)] leading-relaxed">
                          {lang === 'id'
                            ? inspectedTarget.descriptionId
                            : inspectedTarget.descriptionEn}
                        </p>
                      </div>
                      <div>
                        <div className="text-[var(--ink-muted)] font-medium mb-0.5">
                          {t.inspectorImpact}
                        </div>
                        <p className="text-[var(--tier-safe)] leading-relaxed font-medium">
                          {lang === 'id' ? inspectedTarget.impactId : inspectedTarget.impactEn}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Paths box */}
                  {inspectedTarget.paths.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                        {t.inspectorPaths}
                      </div>
                      <div
                        className="rounded-lg p-2.5 max-h-28 overflow-y-auto space-y-1 font-mono text-[11px] text-[var(--ink-secondary)]"
                        style={{
                          background: 'var(--bg-inset)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      >
                        {inspectedTarget.paths.map((p) => (
                          <div key={p} className="truncate" title={p}>
                            {p}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Admin Queue Action (keeps user in Cleaner tab!) */}
                  {inspectedTarget.requiresAdmin && inspectedTarget.bytes > 0 && (
                    <div className="pt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onQueueAdminTarget(inspectedTarget.id);
                          setQueuedNoticeId(inspectedTarget.id);
                        }}
                        className="cud-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[var(--tier-review)]" />
                        <span>{t.queueAdminBtn}</span>
                      </button>
                      {queuedNoticeId === inspectedTarget.id && (
                        <span className="text-[11px] text-[var(--tier-safe)] font-medium">
                          ✓ {t.queuedBadge}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Per-file Downloads Installer Selector inside Inspector */}
                  {inspectedTarget.id === 'downloads-installers' &&
                    scanSummary.downloadInstallers.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-sky-400">
                            <Recycle className="w-3.5 h-3.5" />
                            {selectedDownloads.size}/{scanSummary.downloadInstallers.length} (.exe/.msi)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedDownloads.size === scanSummary.downloadInstallers.length) {
                                setSelectedDownloads(new Set());
                                const next = new Set(selectedIds);
                                next.delete('downloads-installers');
                                setSelectedIds(next);
                              } else {
                                setSelectedDownloads(
                                  new Set(scanSummary.downloadInstallers.map((d) => d.name))
                                );
                                const next = new Set(selectedIds);
                                next.add('downloads-installers');
                                setSelectedIds(next);
                              }
                            }}
                            className="text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                          >
                            {selectedDownloads.size === scanSummary.downloadInstallers.length
                              ? t.clearSelection
                              : t.filterAll}
                          </button>
                        </div>

                        <div
                          className="max-h-48 overflow-y-auto rounded-lg divide-y"
                          style={{
                            background: 'var(--bg-inset)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          {scanSummary.downloadInstallers.map((dl) => (
                            <label
                              key={dl.name}
                              className="flex items-center justify-between gap-2.5 px-2.5 py-2 text-[11.5px] hover:bg-[var(--bg-elevated)] cursor-pointer"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={selectedDownloads.has(dl.name)}
                                  onChange={() => toggleDownloadFile(dl.name)}
                                  className="accent-amber-500"
                                />
                                <span className="font-mono truncate">{dl.name}</span>
                              </span>
                              <span className="font-mono tabular-nums text-[var(--ink-muted)] shrink-0">
                                {formatBytes(dl.bytes)}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                </>
              ) : (
                <p className="text-xs text-[var(--ink-muted)]">{t.inspectorSelectPrompt}</p>
              )}
            </div>

            {/* Compact Tier 3 Vault Reassurance Card */}
            <div className="cud-panel rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowProtected((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-[var(--tier-locked)]">
                  <FolderLock className="w-4 h-4 shrink-0" />
                  <span>
                    {t.tier3Button} ({protectedZones.length})
                  </span>
                </span>
                {showProtected ? (
                  <ChevronUp className="w-4 h-4 text-[var(--ink-muted)]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                )}
              </button>

              {showProtected && (
                <div className="px-4 pb-4 pt-1 border-t space-y-2 text-xs">
                  <p className="text-[11.5px] text-[var(--ink-secondary)]">{t.tier3Desc}</p>
                  <div className="space-y-1.5">
                    {protectedZones.map((zone) => (
                      <div
                        key={zone.id}
                        className="flex items-start gap-2 p-2 rounded-lg"
                        style={{
                          background: 'var(--bg-inset)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      >
                        <Lock className="w-3 h-3 mt-0.5 text-[var(--tier-locked)] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--ink-primary)] text-[11.5px]">
                            {lang === 'id' ? zone.labelId : zone.labelEn}
                          </div>
                          <div className="font-mono text-[10.5px] text-[var(--ink-muted)] truncate">
                            {zone.path}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DaisyDisk-Inspired Bottom Collector Dock */}
      {scanSummary && (
        <div className="fixed bottom-4 left-4 right-4 md:left-[264px] z-30 max-w-6xl mx-auto">
          <div
            className="rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
            style={{
              background: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
              border: '1px solid var(--border-strong)',
              boxShadow: '0 16px 40px rgba(0,0,0,0.4), var(--specular-top)',
            }}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
              <div>
                <span className="text-[var(--ink-muted)]">{t.selectedSummary}: </span>
                <strong className="font-mono tabular-nums text-sm text-[var(--tier-safe)]">
                  {formatBytes(immediateBytes)}
                </strong>
              </div>
              {recycleBinBytes > 0 && (
                <div>
                  <span className="text-[var(--ink-muted)]">{t.recycledSummary}: </span>
                  <strong className="font-mono tabular-nums text-sm text-[var(--tier-review)]">
                    {formatBytes(recycleBinBytes)}
                  </strong>
                </div>
              )}
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                ({selectedTargetsList.length})
              </span>
            </div>

            <button
              type="button"
              disabled={cleaning || selectedTargetsList.length === 0}
              onClick={() => setConfirmOpen(true)}
              className="cud-cta inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-35"
            >
              {dryRun ? <FlaskConical className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{cleaning ? t.cleaning : dryRun ? t.simulateCta : t.cleanCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Precision Confirmation Dialog */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cud-confirm-title"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl p-6 space-y-4 cud-animate-in"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              boxShadow: '0 24px 64px rgba(0,0,0,0.6), var(--specular-top)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="cud-confirm-title" className="text-base font-semibold">
                {dryRun ? t.modalSimTitle : t.modalTitle}
              </h3>
              <span className="cud-kbd">ESC</span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">{t.modalDesc}</p>

            <ul
              className="max-h-52 overflow-y-auto divide-y rounded-xl"
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {selectedTargetsList.map((item) => (
                <li
                  key={item.id}
                  className="px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
                >
                  <span className="font-medium truncate">
                    {lang === 'id' ? item.labelId : item.labelEn}
                  </span>
                  <span className="font-mono tabular-nums font-semibold shrink-0">
                    {item.id === 'downloads-installers'
                      ? `${selectedDownloads.size} ${t.filesUnit} (${formatBytes(recycleBinBytes)})`
                      : formatBytes(item.bytes)}
                  </span>
                </li>
              ))}
            </ul>

            {selectedIds.has('downloads-installers') && (
              <p
                className="text-xs p-3 rounded-xl"
                style={{
                  background: 'var(--tier-review-soft)',
                  color: 'var(--tier-review)',
                }}
              >
                {t.modalRecycleWarning}
              </p>
            )}

            <div className="flex items-center justify-between pt-3 border-t">
              <div className="text-xs text-[var(--ink-secondary)]">
                {t.selectedSummary}:{' '}
                <strong className="font-mono tabular-nums text-sm text-[var(--tier-safe)]">
                  {formatBytes(immediateBytes)}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="cud-btn-secondary px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
                >
                  {t.modalCancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClean}
                  className="cud-cta px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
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
