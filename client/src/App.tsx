import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type {
  ActivityLogEntry,
  AdminAction,
  AdminApplyResponse,
  BootstrapInfo,
  CleanRequest,
  CleanResult,
  Language,
  ScanSummary,
  ServiceCatalogItem,
  StartupEntry,
  SystemSnapshot,
} from '../../shared/types.js';
import { api, initSessionToken } from './lib/api.js';
import { formatBytes } from './lib/format.js';
import { getText } from './lib/i18n.js';
import { Layout, type TabId } from './components/Layout.js';
import { DashboardTab } from './components/DashboardTab.js';
import { CleanerTab } from './components/CleanerTab.js';
import { StartupServicesTab } from './components/StartupServicesTab.js';
import { HistoryTab } from './components/HistoryTab.js';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette.js';
import type { RibbonSegmentKey } from './components/StorageRibbon.js';

function actionKey(a: AdminAction): string {
  if (a.type === 'admin-cache') return `cache:${a.targetId}`;
  if (a.type === 'hklm-startup') return `hklm:${a.scope}:${a.name}`;
  return `svc:${a.serviceName}`;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('cleaner');
  const [lang, setLang] = useState<Language>(() =>
    localStorage.getItem('cud_lang') === 'en' ? 'en' : 'id'
  );
  // Default to Obsidian Dark theme unless explicitly switched to light
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem('cud_theme') !== 'light');
  const [dryRun, setDryRun] = useState<boolean>(false);
  const [connected, setConnected] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState<boolean>(false);
  const [ribbonFilter, setRibbonFilter] = useState<RibbonSegmentKey>('all');

  const [bootstrap, setBootstrap] = useState<BootstrapInfo | null>(null);
  const [metrics, setMetrics] = useState<SystemSnapshot | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [ramHistory, setRamHistory] = useState<number[]>([]);

  const [trimmingRam, setTrimmingRam] = useState(false);
  const [ramToastData, setRamToastData] = useState<{
    freedMB: number;
    trimmedProcesses: number;
  } | null>(null);

  const [scanSummary, setScanSummary] = useState<ScanSummary | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanResult, setCleanResult] = useState<CleanResult | null>(null);

  const [startups, setStartups] = useState<StartupEntry[]>([]);
  const [services, setServices] = useState<ServiceCatalogItem[]>([]);
  const [loadingStartup, setLoadingStartup] = useState(false);
  const [togglingStartupIds, setTogglingStartupIds] = useState<Set<string>>(new Set());
  const [adminQueue, setAdminQueue] = useState<AdminAction[]>([]);
  const [applyingAdmin, setApplyingAdmin] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<AdminApplyResponse | null>(null);

  const [history, setHistory] = useState<ActivityLogEntry[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Request sequence guards to prevent stale async responses overwriting newer state
  const scanSeqRef = useRef(0);
  const startupSeqRef = useRef(0);
  const historySeqRef = useRef(0);
  const langRef = useRef(lang);
  langRef.current = lang;

  const t = getText(lang);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('cud_theme', dark ? 'dark' : 'light');
  }, [dark]);

  // WCAG 3.1.1: Sync <html lang> dynamically whenever language changes
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('cud_lang', lang);
  }, [lang]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette (blocked while Confirm Dialog is open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (confirmModalOpen) return;
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmModalOpen]);

  const loadHistory = useCallback(async () => {
    const seq = ++historySeqRef.current;
    try {
      const res = await api.getHistory();
      if (seq === historySeqRef.current) {
        setHistory(res.entries);
      }
    } catch {
      if (seq === historySeqRef.current) {
        setErrorBanner(getText(langRef.current).errHistoryLoad);
      }
    }
  }, []);

  const loadStartupAndServices = useCallback(async () => {
    const seq = ++startupSeqRef.current;
    setLoadingStartup(true);
    try {
      const res = await api.getStartupAndServices();
      if (seq === startupSeqRef.current) {
        setStartups(res.startups);
        setServices(res.services);
      }
    } catch (e: any) {
      if (seq === startupSeqRef.current) {
        setErrorBanner(e?.message || getText(langRef.current).errStartupLoad);
      }
    } finally {
      if (seq === startupSeqRef.current) {
        setLoadingStartup(false);
      }
    }
  }, []);

  const handleScan = useCallback(async () => {
    const seq = ++scanSeqRef.current;
    setScanning(true);
    setCleanResult(null);
    setErrorBanner(null);
    try {
      const res = await api.scanDisk();
      if (seq === scanSeqRef.current) {
        setScanSummary(res);
      }
    } catch (e: any) {
      if (seq === scanSeqRef.current) {
        setErrorBanner(e?.message || getText(langRef.current).errScanFailed);
      }
    } finally {
      if (seq === scanSeqRef.current) {
        setScanning(false);
      }
    }
  }, []);

  // Bootstrap, initial read-only scan, & SSE subscription (pauses on document.hidden)
  useEffect(() => {
    let active = true;
    initSessionToken();

    void api
      .bootstrap()
      .then((info) => {
        if (active) setBootstrap(info);
      })
      .catch((e) => {
        if (active) setErrorBanner(e?.message || getText(langRef.current).errServerConnect);
      });

    void loadHistory();
    void loadStartupAndServices();
    void handleScan();

    let unsubscribe: (() => void) | null = null;
    let hiddenAt: number | null = null;

    const connectSse = () => {
      unsubscribe?.();
      unsubscribe = api.subscribeMetrics(
        (snap) => {
          if (!active) return;
          setMetrics(snap);
          setCpuHistory((prev) => [...prev.slice(-23), snap.cpuLoadPct]);
          setRamHistory((prev) => [...prev.slice(-23), snap.ramUsedPct]);
        },
        (isUp) => {
          if (active) setConnected(isUp);
        }
      );
    };

    connectSse();

    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        unsubscribe?.();
        unsubscribe = null;
      } else {
        // Avoid stitching stale pre-sleep telemetry directly onto resumed timeline
        if (hiddenAt !== null && Date.now() - hiddenAt > 15_000) {
          setCpuHistory([]);
          setRamHistory([]);
        }
        hiddenAt = null;
        connectSse();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      unsubscribe?.();
    };
  }, [loadHistory, loadStartupAndServices, handleScan]);

  const handleTrimRam = useCallback(async () => {
    setTrimmingRam(true);
    setRamToastData(null);
    setErrorBanner(null);
    try {
      const res = await api.trimRam();
      setRamToastData({ freedMB: res.freedMB, trimmedProcesses: res.trimmedProcesses });
      const fresh = await api.metrics();
      setMetrics(fresh);
      setCpuHistory((prev) => [...prev.slice(-23), fresh.cpuLoadPct]);
      setRamHistory((prev) => [...prev.slice(-23), fresh.ramUsedPct]);
    } catch (e: any) {
      setErrorBanner(e?.message || getText(langRef.current).errTrimRam);
    } finally {
      setTrimmingRam(false);
    }
  }, []);

  const handleClean = async (req: CleanRequest) => {
    setCleaning(true);
    setErrorBanner(null);
    try {
      const res = await api.cleanDisk(req);
      setCleanResult(res);
      await loadHistory();
      if (!req.dryRun) {
        const refreshed = await api.scanDisk();
        setScanSummary(refreshed);
      }
    } catch (e: any) {
      setErrorBanner(e?.message || getText(langRef.current).errCleanFailed);
    } finally {
      setCleaning(false);
    }
  };

  const handleToggleHkcu = async (name: string, enabled: boolean) => {
    const entryId = `HKCU:${name}`;
    if (togglingStartupIds.has(entryId)) return;
    setErrorBanner(null);
    setTogglingStartupIds((prev) => new Set(prev).add(entryId));
    try {
      const updated = await api.toggleHkcuStartup(name, enabled);
      setStartups((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (e: any) {
      setErrorBanner(e?.message || getText(langRef.current).errToggleStartup);
    } finally {
      setTogglingStartupIds((prev) => {
        const next = new Set(prev);
        next.delete(entryId);
        return next;
      });
    }
  };

  const toggleAdminAction = useCallback((action: AdminAction) => {
    setAdminQueue((prev) => {
      const key = actionKey(action);
      const exists = prev.some((a) => actionKey(a) === key);
      if (exists) {
        return prev.filter((a) => actionKey(a) !== key);
      }
      return [...prev, action];
    });
  }, []);

  const handleApplyAdminQueue = useCallback(async () => {
    if (adminQueue.length === 0 || applyingAdmin) return;
    const snapshot = [...adminQueue];
    const submittedKeys = new Set(snapshot.map(actionKey));
    setApplyingAdmin(true);
    setAdminFeedback(null);
    setErrorBanner(null);
    try {
      const res = await api.applyAdminActions(snapshot);
      setAdminFeedback(res);
      if (res.ok) {
        // Remove only the submitted keys so any concurrent additions stay intact
        setAdminQueue((prev) => prev.filter((a) => !submittedKeys.has(actionKey(a))));
      } else if (!res.cancelled && res.results.length > 0) {
        const failedKeys = new Set(
          res.results.filter((r) => r.status === 'error').map((r) => actionKey(r.action))
        );
        setAdminQueue((prev) =>
          prev.filter((a) => !submittedKeys.has(actionKey(a)) || failedKeys.has(actionKey(a)))
        );
      }

      const cleanedAdminCache = res.results.some(
        (r) => r.action.type === 'admin-cache' && r.status === 'ok'
      );
      await Promise.all([
        loadStartupAndServices(),
        cleanedAdminCache ? handleScan() : Promise.resolve(),
      ]);
    } catch (e: any) {
      setErrorBanner(e?.message || getText(langRef.current).errAdminApply);
    } finally {
      setApplyingAdmin(false);
    }
  }, [adminQueue, applyingAdmin, loadStartupAndServices, handleScan]);

  const commands: PaletteCommand[] = useMemo(
    () => [
      {
        id: 'act-scan',
        label: t.scanNow,
        group: lang === 'id' ? 'Aksi' : 'Action',
        run: () => {
          setActiveTab('cleaner');
          void handleScan();
        },
      },
      {
        id: 'act-ram',
        label: t.trimRamCta,
        group: lang === 'id' ? 'Aksi' : 'Action',
        run: () => void handleTrimRam(),
      },
      {
        id: 'nav-cleaner',
        label: t.navCleaner,
        group: lang === 'id' ? 'Navigasi' : 'Navigate',
        run: () => setActiveTab('cleaner'),
      },
      {
        id: 'nav-dashboard',
        label: t.navDashboard,
        group: lang === 'id' ? 'Navigasi' : 'Navigate',
        run: () => setActiveTab('dashboard'),
      },
      {
        id: 'nav-startup',
        label: t.navStartup,
        group: lang === 'id' ? 'Navigasi' : 'Navigate',
        run: () => setActiveTab('startup'),
      },
      {
        id: 'nav-history',
        label: t.navHistory,
        group: lang === 'id' ? 'Navigasi' : 'Navigate',
        run: () => setActiveTab('history'),
      },
      {
        id: 'pref-dryrun',
        label: `${t.dryRunLabel} (${dryRun ? t.dryRunOff : t.dryRunOn})`,
        group: lang === 'id' ? 'Preferensi' : 'Settings',
        run: () => setDryRun((v) => !v),
      },
      {
        id: 'pref-theme',
        label: dark ? t.lightMode : t.darkMode,
        group: lang === 'id' ? 'Preferensi' : 'Settings',
        run: () => setDark((d) => !d),
      },
      {
        id: 'pref-lang',
        label: lang === 'id' ? 'Switch to English (EN)' : 'Ganti ke Bahasa Indonesia (ID)',
        group: lang === 'id' ? 'Preferensi' : 'Settings',
        run: () => setLang((l) => (l === 'id' ? 'en' : 'id')),
      },
    ],
    [t, lang, dryRun, dark, handleScan, handleTrimRam]
  );

  const reclaimableLabel =
    scanSummary && scanSummary.totalTier1Bytes > 0
      ? formatBytes(scanSummary.totalTier1Bytes)
      : undefined;

  const primaryDrive = metrics?.drives?.[0] ?? null;

  return (
    <>
      <Layout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'id' ? 'en' : 'id'))}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        dryRun={dryRun}
        onToggleDryRun={() => setDryRun((v) => !v)}
        connected={connected}
        metrics={metrics}
        trimmingRam={trimmingRam}
        onTrimRam={() => void handleTrimRam()}
        onOpenCommandPalette={() => {
          if (!confirmModalOpen) setPaletteOpen(true);
        }}
        pendingAdminCount={adminQueue.length}
        reclaimableLabel={reclaimableLabel}
      >
        {errorBanner && (
          <div
            role="alert"
            className="mb-4 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2"
            style={{
              background: 'var(--tier-locked-soft)',
              border: '1px solid var(--tier-locked)',
              color: 'var(--tier-locked)',
            }}
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              {t.closeText}
            </button>
          </div>
        )}

        {/* Global Dismissible & Language-Reactive RAM Trim Toast (visible on ALL tabs!) */}
        {ramToastData && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2.5 cud-animate-in"
            style={{
              background: 'var(--tier-safe-soft)',
              border: '1px solid var(--tier-safe)',
              color: 'var(--tier-safe)',
            }}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t.ramTrimmedToast(ramToastData.freedMB, ramToastData.trimmedProcesses)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setRamToastData(null)}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              {t.closeText}
            </button>
          </div>
        )}

        {activeTab === 'cleaner' && (
          <CleanerTab
            lang={lang}
            dryRun={dryRun}
            scanSummary={scanSummary}
            scanning={scanning}
            cleaning={cleaning}
            cleanResult={cleanResult}
            primaryDrive={primaryDrive}
            protectedZones={bootstrap?.protectedZones ?? []}
            adminQueue={adminQueue}
            applyingAdmin={applyingAdmin}
            ribbonFilter={ribbonFilter}
            onRibbonFilterChange={setRibbonFilter}
            onScan={() => void handleScan()}
            onClean={handleClean}
            onQueueAdminTarget={(targetId) =>
              toggleAdminAction({ type: 'admin-cache', targetId })
            }
            onApplyAdminQueue={() => void handleApplyAdminQueue()}
            onConfirmOpenChange={setConfirmModalOpen}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardTab
            lang={lang}
            metrics={metrics}
            scanSummary={scanSummary}
            cpuHistory={cpuHistory}
            ramHistory={ramHistory}
            trimmingRam={trimmingRam}
            onTrimRam={() => void handleTrimRam()}
            onStartSafeScan={() => setActiveTab('cleaner')}
            onSelectRibbonSegment={(seg) => {
              setRibbonFilter(seg);
              setActiveTab('cleaner');
            }}
          />
        )}

        {activeTab === 'startup' && (
          <StartupServicesTab
            lang={lang}
            startups={startups}
            services={services}
            loading={loadingStartup}
            adminQueue={adminQueue}
            applyingAdmin={applyingAdmin}
            adminFeedback={adminFeedback}
            togglingStartupIds={togglingStartupIds}
            onRefresh={() => void loadStartupAndServices()}
            onToggleHkcu={handleToggleHkcu}
            onToggleAdminAction={toggleAdminAction}
            onClearAdminQueue={() => setAdminQueue([])}
            onApplyAdminQueue={() => void handleApplyAdminQueue()}
            onDismissAdminFeedback={() => setAdminFeedback(null)}
          />
        )}

        {activeTab === 'history' && <HistoryTab lang={lang} entries={history} />}
      </Layout>

      <CommandPalette
        open={paletteOpen && !confirmModalOpen}
        lang={lang}
        commands={commands}
        onClose={() => setPaletteOpen(false)}
      />
    </>
  );
};
