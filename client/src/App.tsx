import React, { useCallback, useEffect, useState } from 'react';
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

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [lang, setLang] = useState<Language>(() =>
    localStorage.getItem('cud_lang') === 'en' ? 'en' : 'id'
  );
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem('cud_theme') === 'dark');
  const [dryRun, setDryRun] = useState<boolean>(false);
  const [connected, setConnected] = useState<boolean>(false);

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

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('cud_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('cud_lang', lang);
  }, [lang]);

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
      setErrorBanner(e?.message || 'Gagal memuat daftar Startup & Services');
    } finally {
      setLoadingStartup(false);
    }
  }, []);

  // Bootstrap & SSE subscription (pauses automatically when window is hidden)
  useEffect(() => {
    initSessionToken();

    void api
      .bootstrap()
      .then((info) => setBootstrap(info))
      .catch((e) => setErrorBanner(e?.message || 'Gagal terhubung ke server lokal'));

    void loadHistory();
    void loadStartupAndServices();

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
  }, [loadHistory, loadStartupAndServices]);

  const handleTrimRam = async () => {
    setTrimmingRam(true);
    setRamToast(null);
    setErrorBanner(null);
    try {
      const res = await api.trimRam();
      const t = getText(lang);
      setRamToast(t.ramTrimmedToast(res.freedMB, res.trimmedProcesses));
      const fresh = await api.metrics();
      setMetrics(fresh);
    } catch (e: any) {
      setErrorBanner(e?.message || 'Gagal merapikan RAM');
    } finally {
      setTrimmingRam(false);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    setCleanResult(null);
    setErrorBanner(null);
    try {
      const res = await api.scanDisk();
      setScanSummary(res);
    } catch (e: any) {
      setErrorBanner(e?.message || 'Gagal memindai disk');
    } finally {
      setScanning(false);
    }
  };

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
      setErrorBanner(e?.message || 'Gagal membersihkan target terpilih');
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
      setErrorBanner(e?.message || 'Gagal mengubah status startup');
    }
  };

  const enqueueAdminAction = (action: AdminAction) => {
    setAdminQueue((prev) => {
      const filtered = prev.filter((a) => {
        if (a.type === 'admin-cache' && action.type === 'admin-cache') {
          return a.targetId !== action.targetId;
        }
        if (
          (a.type === 'service-manual' || a.type === 'service-restore') &&
          (action.type === 'service-manual' || action.type === 'service-restore')
        ) {
          return a.serviceName !== action.serviceName;
        }
        if (a.type === 'hklm-startup' && action.type === 'hklm-startup') {
          return a.name !== action.name;
        }
        return true;
      });
      return [...filtered, action];
    });
  };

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
      }
      await loadStartupAndServices();
    } catch (e: any) {
      setErrorBanner(e?.message || 'Gagal menerapkan perubahan Administrator');
    } finally {
      setApplyingAdmin(false);
    }
  };

  const reclaimableLabel =
    scanSummary && scanSummary.totalTier1Bytes > 0
      ? formatBytes(scanSummary.totalTier1Bytes)
      : undefined;

  return (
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
      pendingAdminCount={adminQueue.length}
      reclaimableLabel={reclaimableLabel}
    >
      {errorBanner && (
        <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200 text-sm flex items-center justify-between gap-2">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <DashboardTab
          lang={lang}
          metrics={metrics}
          cpuHistory={cpuHistory}
          ramHistory={ramHistory}
          trimmingRam={trimmingRam}
          ramToast={ramToast}
          onTrimRam={handleTrimRam}
          onStartSafeScan={() => {
            setActiveTab('cleaner');
            if (!scanSummary && !scanning) {
              void handleScan();
            }
          }}
        />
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
          protectedZones={bootstrap?.protectedZones ?? []}
          onScan={handleScan}
          onClean={handleClean}
          onQueueAdminTarget={(targetId) => {
            enqueueAdminAction({ type: 'admin-cache', targetId });
            setActiveTab('startup');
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
          onRefresh={loadStartupAndServices}
          onToggleHkcu={handleToggleHkcu}
          onQueueAdminAction={enqueueAdminAction}
          onClearAdminQueue={() => setAdminQueue([])}
          onApplyAdminQueue={handleApplyAdminQueue}
        />
      )}

      {activeTab === 'history' && <HistoryTab lang={lang} entries={history} />}
    </Layout>
  );
};
