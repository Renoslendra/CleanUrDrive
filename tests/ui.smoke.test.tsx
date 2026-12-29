// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { CleanerTab } from '../client/src/components/CleanerTab.js';
import { CommandPalette } from '../client/src/components/CommandPalette.js';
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
        onToggleDryRun={() => {}}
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
        onToggleDryRun={() => {}}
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
});
