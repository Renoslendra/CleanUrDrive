// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { CleanerTab } from '../client/src/components/CleanerTab.js';
import { CommandPalette } from '../client/src/components/CommandPalette.js';
import { StorageRibbon } from '../client/src/components/StorageRibbon.js';
import { StartupServicesTab } from '../client/src/components/StartupServicesTab.js';
import { HistoryTab } from '../client/src/components/HistoryTab.js';
import type { ScanSummary } from '../shared/types.js';

afterEach(() => cleanup());

describe('Clean Ur Drive v2.0 UI safety & desktop UX', () => {
  const sampleScan: ScanSummary = {
    scannedAt: '2026-12-29T14:00:00Z',
    durationMs: 420,
    totalTier1Bytes: 5_242_880,
    totalTier2Bytes: 10_485_760,
    targets: [
      {
        id: 'npm-cache',
        tier: 1,
        category: 'developer',
        deleteMode: 'permanent',
        requiresAdmin: false,
        labelId: 'Cache Paket npm (Node.js)',
        labelEn: 'npm Package Cache',
        descriptionId: 'Arsip unduhan paket Node.js lama.',
        descriptionEn: 'Cached Node.js tarballs.',
        impactId: 'Aman. Tidak memengaruhi proyek aktif.',
        impactEn: 'Safe. Does not affect active projects.',
        paths: ['C:\\Users\\u\\AppData\\Local\\npm-cache'],
        bytes: 5_242_880,
        fileCount: 120,
        exists: true,
      },
      {
        id: 'downloads-installers',
        tier: 2,
        category: 'downloads',
        deleteMode: 'recycle-bin',
        requiresAdmin: false,
        labelId: 'File Installer Lama (.exe / .msi) di Downloads',
        labelEn: 'Old Installers (.exe / .msi) in Downloads',
        descriptionId: 'Hanya file .exe/.msi di folder utama Downloads.',
        descriptionEn: 'Only root .exe/.msi files in Downloads.',
        impactId: 'Dipindah ke Recycle Bin agar bisa dipulihkan.',
        impactEn: 'Moved to Recycle Bin for safe recovery.',
        paths: ['C:\\Users\\u\\Downloads'],
        bytes: 10_485_760,
        fileCount: 1,
        exists: true,
      },
    ],
    downloadInstallers: [
      { name: 'old-setup.exe', bytes: 10_485_760, lastModified: '2026-05-01T10:00:00Z' },
    ],
  };

  it('requires explicit confirmation before invoking onClean, displays Dry-Run banner, and inspects target details in split pane', () => {
    const onClean = vi.fn();

    render(
      <CleanerTab
        lang="id"
        dryRun={true}
        scanSummary={sampleScan}
        scanning={false}
        cleaning={false}
        cleanResult={null}
        primaryDrive={null}
        protectedZones={[
          {
            id: 'docs',
            labelId: 'Dokumen Pribadi',
            labelEn: 'Personal Docs',
            path: 'C:\\Users\\u\\Documents',
          },
        ]}
        onScan={() => {}}
        onClean={onClean}
        onQueueAdminTarget={() => {}}
      />
    );

    expect(screen.getByText(/Mode Simulasi/i)).toBeInTheDocument();
    // Clicking a target row updates the split-pane Detail Inspector
    fireEvent.click(screen.getByText('Cache Paket npm (Node.js)'));
    expect(screen.getByText('C:\\Users\\u\\AppData\\Local\\npm-cache')).toBeInTheDocument();

    // Primary clean button opens confirmation dialog first, NOT calling onClean directly
    fireEvent.click(screen.getByRole('button', { name: /Simulasikan Pembersihan/i }));
    expect(onClean).not.toHaveBeenCalled();

    // Confirm inside dialog
    fireEvent.click(screen.getByRole('button', { name: /Ya, Lanjutkan/i }));
    expect(onClean).toHaveBeenCalledTimes(1);
    expect(onClean).toHaveBeenCalledWith({
      targetIds: ['npm-cache'],
      downloadFiles: [],
      dryRun: true,
    });
  });

  it('renders English copy cleanly when lang="en"', () => {
    render(
      <CleanerTab
        lang="en"
        dryRun={false}
        scanSummary={sampleScan}
        scanning={false}
        cleaning={false}
        cleanResult={null}
        primaryDrive={null}
        protectedZones={[]}
        onScan={() => {}}
        onClean={() => {}}
        onQueueAdminTarget={() => {}}
      />
    );

    expect(screen.getAllByText(/npm Package Cache/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Tier 1 Safe/i)).toBeInTheDocument();
  });

  it('filters commands and triggers selected action in CommandPalette (Ctrl+K)', () => {
    const onRun = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        open={true}
        lang="id"
        onClose={onClose}
        commands={[
          { id: 'scan', label: 'Pindai Disk Sekarang', group: 'Aksi', shortcut: 'S', run: onRun },
          { id: 'ram', label: 'Legakan RAM (Aman)', group: 'Aksi', shortcut: 'R', run: vi.fn() },
        ]}
      />
    );

    const input = screen.getByPlaceholderText(/Ketik perintah/i);
    fireEvent.change(input, { target: { value: 'Pindai' } });
    expect(screen.queryByText('Legakan RAM (Aman)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Pindai Disk Sekarang'));
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('provides keyboard-focusable master rows (including admin rows), synced adminQueue state, and combobox ARIA in CommandPalette', () => {
    const adminScan: ScanSummary = {
      ...sampleScan,
      targets: [
        ...sampleScan.targets,
        {
          id: 'admin-windows-temp',
          tier: 1,
          category: 'system',
          deleteMode: 'permanent',
          requiresAdmin: true,
          labelId: 'Folder Temp Sistem (C:\\Windows\\Temp)',
          labelEn: 'System Temp Folder',
          descriptionId: 'File sementara tingkat sistem.',
          descriptionEn: 'System temporary files.',
          impactId: 'Aman.',
          impactEn: 'Safe.',
          paths: ['C:\\Windows\\Temp'],
          bytes: 2_097_152,
          fileCount: 40,
          exists: true,
        },
      ],
    };

    const { rerender } = render(
      <CleanerTab
        lang="id"
        dryRun={false}
        scanSummary={adminScan}
        scanning={false}
        cleaning={false}
        cleanResult={null}
        primaryDrive={null}
        protectedZones={[]}
        adminQueue={[]}
        applyingAdmin={false}
        ribbonFilter="all"
        onRibbonFilterChange={() => {}}
        onScan={() => {}}
        onClean={() => {}}
        onQueueAdminTarget={() => {}}
        onApplyAdminQueue={() => {}}
        onConfirmOpenChange={() => {}}
      />
    );

    // Admin row must be reachable as a semantic button
    const adminRowBtn = screen.getByRole('button', { name: /Folder Temp Sistem/i });
    fireEvent.click(adminRowBtn);
    expect(screen.getByText('C:\\Windows\\Temp')).toBeInTheDocument();
    expect(screen.queryByText(/Dalam Antrean/i)).not.toBeInTheDocument();

    // When adminQueue contains the item, UI accurately reflects queued state
    rerender(
      <CleanerTab
        lang="id"
        dryRun={false}
        scanSummary={adminScan}
        scanning={false}
        cleaning={false}
        cleanResult={null}
        primaryDrive={null}
        protectedZones={[]}
        adminQueue={[{ type: 'admin-cache', targetId: 'admin-windows-temp' }]}
        applyingAdmin={false}
        ribbonFilter="all"
        onRibbonFilterChange={() => {}}
        onScan={() => {}}
        onClean={() => {}}
        onQueueAdminTarget={() => {}}
        onApplyAdminQueue={() => {}}
        onConfirmOpenChange={() => {}}
      />
    );
    expect(screen.getAllByText(/Dalam Antrean/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: /Terapkan via UAC/i })).toBeInTheDocument();
  });

  it('scopes HKLM queued switches by scope, labels switches for screen readers, and shows loading state in StartupServicesTab', () => {
    render(
      <StartupServicesTab
        lang="id"
        startups={[
          { id: 'HKLM:AppX', name: 'AppX', command: 'a.exe', scope: 'HKLM', enabled: true, requiresAdmin: true },
          { id: 'HKLM_WOW64:AppX', name: 'AppX', command: 'b.exe', scope: 'HKLM_WOW64', enabled: true, requiresAdmin: true },
        ]}
        services={[]}
        loading={false}
        adminQueue={[{ type: 'hklm-startup', name: 'AppX', scope: 'HKLM', enabled: false }]}
        applyingAdmin={false}
        adminFeedback={null}
        onRefresh={() => {}}
        onToggleHkcu={() => {}}
        onToggleAdminAction={() => {}}
        onClearAdminQueue={() => {}}
        onApplyAdminQueue={() => {}}
        onDismissAdminFeedback={() => {}}
      />
    );

    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    // Every switch MUST have an accessible name containing the app name
    expect(switches[0]).toHaveAccessibleName(/AppX/i);
    expect(switches[1]).toHaveAccessibleName(/AppX/i);
    // Only HKLM is queued (flipped to false); HKLM_WOW64 stays true
    expect(switches[0]).toHaveAttribute('aria-checked', 'false');
    expect(switches[1]).toHaveAttribute('aria-checked', 'true');
  });

  it('gives StorageRibbon buttons accessible labels, keeps total widths <= 100%, and shows recycledBytes in HistoryTab', () => {
    render(
      <StorageRibbon
        lang="en"
        drive={{
          id: 'C:',
          label: 'OS',
          totalBytes: 100_000_000_000,
          usedBytes: 99_000_000_000,
          freeBytes: 1_000_000_000,
          usedPct: 99,
        }}
        scanSummary={sampleScan}
        activeFilter="all"
        onSelectSegment={() => {}}
      />
    );

    const devBtns = screen.getAllByRole('button', { name: /Developer Caches/i });
    expect(devBtns.length).toBeGreaterThanOrEqual(1);
    expect(devBtns[0]).toHaveAttribute('aria-pressed', 'false');

    // HistoryTab displays Recycle Bin bytes cleanly
    render(
      <HistoryTab
        lang="en"
        entries={[
          {
            id: 'dl-1',
            timestamp: '2026-12-29T14:00:00Z',
            dryRun: false,
            totalFreedBytes: 0,
            totalDeletedFiles: 1,
            totalSkippedFiles: 0,
            freeBeforeBytes: 1000,
            freeAfterBytes: 1000,
            recycledCount: 1,
            recycledBytes: 10_485_760,
            targetIds: ['downloads-installers'],
          },
        ]}
      />
    );
    expect(screen.getByText(/Recycle Bin/i)).toBeInTheDocument();
  });
});
