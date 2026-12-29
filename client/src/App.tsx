import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

  const [bootstrap, setBootstrap] = useState<BootstrapInfo | null>(null);
  const [metrics, setMetrics] = useState<SystemSnapshot | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);
  const [ramHistory, setRamHistory] = useState<number[]>([]);

  const [trimmingRam, setTrimmingRam] = useState(false);
  const [ramToast, setRamToast] = useState<string | null>(null);

  const [scanSummary, setScanSummary] = useState<ScanSummary | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanResult, setCleanResult] = useState<CleanResult | null>(null);

  const [startups, setStartups] = useState<StartupEntry[]>([]);
  const [services, setServices] = useState<ServiceCatalogItem[]>([]);
  const [loadingStartup, setLoadingStartup] = useState(false);
  const [adminQueue, setAdminQueue] = useState<AdminAction[]>([]);
  const [applyingAdmin, setApplyingAdmin] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<AdminApplyResponse | null>(null);

  const [history, setHistory] = useState<ActivityLogEntry[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const t = getText(lang);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('cud_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('cud_lang', lang);
  }, [lang]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.getHistory();
      setHistory(res.entries);
    } catch {
      // ignore transient error
    }
  }, []);

  const loadStartupAndServices = useCallback(async () => {
    setLoadingStartup(true);
    try {
      const res = await api.getStartupAndServices();
      setStartups(res.startups);
      setServices(res.services);
    } catch (e: any) {
      setErrorBanner(e?.message || 'Failed to load Startup & Services');
    } finally {
      setLoadingStartup(false);
    }
  }, []);

  const handleScan = useCallback(async () => {
    setScanning(true);
    setCleanResult(null);
    setErrorBanner(null);
    try {
      const res = await api.scanDisk();
      setScanSummary(res);
    } catch (e: any) {
      setErrorBanner(e?.message || 'Disk scan failed');
    } finally {
      setScanning(false);
    }
  }, []);

  // Bootstrap, initial read-only scan, & SSE subscription (pauses on document.hidden)
  useEffect(() => {
    initSessionToken();

    void api
      .bootstrap()
      .then((info) => setBootstrap(info))
      .catch((e) => setErrorBanner(e?.message || 'Cannot connect to local server'));

    void loadHistory();
    void loadStartupAndServices();
    void handleScan();

    let unsubscribe: (() => void) | null = null;
    const connectSse = () => {
      unsubscribe?.();
      unsubscribe = api.subscribeMetrics(
        (snap) => {
          setMetrics(snap);
          setCpuHistory((prev) => [...prev.slice(-23), snap.cpuLoadPct]);
          setRamHistory((prev) => [...prev.slice(-23), snap.ramUsedPct]);
        },
        (isUp) => setConnected(isUp)
      );
    };

    connectSse();

    const handleVisibility = () => {
      if (document.hidden) {
        unsubscribe?.();
        unsubscribe = null;
      } else {
        connectSse();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      unsubscribe?.();
    };
  }, [loadHistory, loadStartupAndServices, handleScan]);

  const handleTrimRam = useCallback(async () => {
    setTrimmingRam(true);
    setRamToast(null);
    setErrorBanner(null);
    try {
      const res = await api.trimRam();
      setRamToast(getText(lang).ramTrimmedToast(res.freedMB, res.trimmedProcesses));
      const fresh = await api.metrics();
      setMetrics(fresh);
    } catch (e: any) {
      setErrorBanner(e?.message || 'Failed to trim RAM');
    } finally {
      setTrimmingRam(false);
    }
  }, [lang]);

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
      setErrorBanner(e?.message || 'Cleanup failed');
    } finally {
      setCleaning(false);
    }
  };

  const handleToggleHkcu = async (name: string, enabled: boolean) => {
    setErrorBanner(null);
    try {
      const updated = await api.toggleHkcuStartup(name, enabled);
      setStartups((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (e: any) {
      setErrorBanner(e?.message || 'Failed to toggle startup entry');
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

  const handleApplyAdminQueue = async () => {
    if (adminQueue.length === 0) return;
    setApplyingAdmin(true);
    setAdminFeedback(null);
    setErrorBanner(null);
    try {
      const res = await api.applyAdminActions(adminQueue);
      setAdminFeedback(res);
      if (res.ok) {
        setAdminQueue([]);
      } else if (!res.cancelled && res.results.length > 0) {
        // Keep only actions that failed so succeeded items are removed from queue
        const failedKeys = new Set(
          res.results.filter((r) => r.status === 'error').map((r) => actionKey(r.action))
        );
        setAdminQueue((prev) => prev.filter((a) => failedKeys.has(actionKey(a))));
      }
      await loadStartupAndServices();
    } catch (e: any) {
      setErrorBanner(e?.message || 'Failed to apply Administrator actions');
    } finally {
      setApplyingAdmin(false);
    }
  };

  const commands: PaletteCommand[] = useMemo(
    () => [
      {
        id: 'act-scan',
        label: t.scanNow,
        group: lang === 'id' ? 'Aksi' : 'Action',
        shortcut: 'S',
        run: () => {
          setActiveTab('cleaner');
          void handleScan();
        },
      },
      {
        id: 'act-ram',
        label: t.trimRamCta,
        group: lang === 'id' ? 'Aksi' : 'Action',
        shortcut: 'R',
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
        label: `${t.dryRunLabel} (${dryRun ? 'OFF' : 'ON'})`,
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
        onOpenCommandPalette={() => setPaletteOpen(true)}
        pendingAdminCount={adminQueue.length}
        reclaimableLabel={reclaimableLabel}
      >
        {errorBanner && (
          <div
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
              className="font-semibold underline cursor-pointer"
            >
              {t.closeText}
            </button>
          </div>
        )}

        {activeTab === 'cleaner' && (
          <CleanerTab
            lang={lang}
            dryRun={dryRun}
            onToggleDryRun={() => setDryRun((v) => !v)}
            scanSummary={scanSummary}
            scanning={scanning}
            cleaning={cleaning}
            cleanResult={cleanResult}
            primaryDrive={primaryDrive}
            protectedZones={bootstrap?.protectedZones ?? []}
            onScan={() => void handleScan()}
            onClean={handleClean}
            onQueueAdminTarget={(targetId) =>
              toggleAdminAction({ type: 'admin-cache', targetId })
            }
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
            ramToast={ramToast}
            onTrimRam={() => void handleTrimRam()}
            onStartSafeScan={() => setActiveTab('cleaner')}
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
            onRefresh={() => void loadStartupAndServices()}
            onToggleHkcu={handleToggleHkcu}
            onToggleAdminAction={toggleAdminAction}
            onClearAdminQueue={() => setAdminQueue([])}
            onApplyAdminQueue={() => void handleApplyAdminQueue()}
          />
        )}

        {activeTab === 'history' && <HistoryTab lang={lang} entries={history} />}
      </Layout>

      <CommandPalette
        open={paletteOpen}
        lang={lang}
        commands={commands}
        onClose={() => setPaletteOpen(false)}
      />
    </>
  );
};
