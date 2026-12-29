export type Language = 'id' | 'en';

export type RiskTier = 1 | 2;

export type DeleteMode = 'permanent' | 'recycle-bin' | 'command' | 'empty-recycle-bin';

export interface ProcessGroupMetric {
  name: string;
  instances: number;
  workingSetMB: number;
  commitMB: number;
  cpuSeconds: number;
}

export interface DiskDriveMetric {
  id: string;
  label: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  usedPct: number;
}

export interface HealthAlert {
  code: 'HIGH_RAM' | 'HIGH_CPU' | 'HIGH_DISK' | 'HIGH_PAGEFILE';
  severity: 'warning' | 'critical';
  messageId: string;
  messageEn: string;
}

export interface SystemSnapshot {
  timestamp: string;
  osCaption: string;
  osBuild: string;
  cpuName: string;
  cpuLoadPct: number;
  ramTotalBytes: number;
  ramUsedBytes: number;
  ramFreeBytes: number;
  ramUsedPct: number;
  commitUsedBytes: number;
  commitTotalBytes: number;
  pagefileAllocatedMB: number;
  pagefileCurrentMB: number;
  uptimeSeconds: number;
  drives: DiskDriveMetric[];
  topProcesses: ProcessGroupMetric[];
  alerts: HealthAlert[];
  healthScore: number;
}

export interface TrimRamResult {
  beforeFreeMB: number;
  afterFreeMB: number;
  freedMB: number;
  trimmedProcesses: number;
}

export interface DiskTargetDescriptor {
  id: string;
  tier: RiskTier;
  category: 'browser' | 'developer' | 'gpu' | 'app' | 'system' | 'downloads';
  deleteMode: DeleteMode;
  requiresAdmin: boolean;
  removeRoot?: boolean;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  descriptionEn: string;
  impactId: string;
  impactEn: string;
  paths: string[];
}

export interface DownloadInstallerItem {
  name: string;
  bytes: number;
  lastModified: string;
}

export interface ScanTargetResult extends DiskTargetDescriptor {
  bytes: number;
  fileCount: number;
  exists: boolean;
}

export interface ScanSummary {
  scannedAt: string;
  durationMs: number;
  totalTier1Bytes: number;
  totalTier2Bytes: number;
  targets: ScanTargetResult[];
  downloadInstallers: DownloadInstallerItem[];
}

export interface CleanRequest {
  targetIds: string[];
  downloadFiles?: string[];
  dryRun: boolean;
}

export interface CleanTargetOutcome {
  targetId: string;
  labelId: string;
  labelEn: string;
  deleteMode: DeleteMode;
  status: 'cleaned' | 'simulated' | 'skipped-empty' | 'requires-admin' | 'error';
  freedBytes: number;
  deletedFiles: number;
  skippedFiles: number;
  note?: string;
}

export interface CleanResult {
  runId: string;
  timestamp: string;
  dryRun: boolean;
  totalFreedBytes: number;
  totalDeletedFiles: number;
  totalSkippedFiles: number;
  freeBeforeBytes: number;
  freeAfterBytes: number;
  recycledCount: number;
  recycledBytes: number;
  outcomes: CleanTargetOutcome[];
}

export interface StartupEntry {
  id: string;
  name: string;
  command: string;
  scope: 'HKCU' | 'HKLM' | 'HKLM_WOW64';
  enabled: boolean;
  requiresAdmin: boolean;
  publisherHint?: string;
}

export interface ServiceCatalogItem {
  name: string;
  displayName: string;
  category: 'bloatware' | 'vendor-extra' | 'developer' | 'updater';
  descriptionId: string;
  descriptionEn: string;
  impactId: string;
  impactEn: string;
  installed: boolean;
  status: 'Running' | 'Stopped' | 'Unknown';
  startMode: string;
  originalStartMode?: string;
  canRestore: boolean;
}

export type AdminAction =
  | { type: 'service-manual'; serviceName: string }
  | { type: 'service-restore'; serviceName: string }
  | { type: 'hklm-startup'; name: string; scope: 'HKLM' | 'HKLM_WOW64'; enabled: boolean }
  | { type: 'admin-cache'; targetId: string };

export interface AdminActionResult {
  action: AdminAction;
  status: 'ok' | 'skipped' | 'error';
  message: string;
}

export interface AdminApplyResponse {
  ok: boolean;
  cancelled?: boolean;
  results: AdminActionResult[];
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  dryRun: boolean;
  totalFreedBytes: number;
  totalDeletedFiles: number;
  totalSkippedFiles: number;
  freeBeforeBytes: number;
  freeAfterBytes: number;
  recycledCount?: number;
  recycledBytes?: number;
  targetIds: string[];
}

export interface ServiceBackupRecord {
  serviceName: string;
  originalStartMode: string;
  savedAt: string;
}

export interface ProtectedZone {
  id: string;
  labelId: string;
  labelEn: string;
  path: string;
}

export interface BootstrapInfo {
  appVersion: string;
  osCaption: string;
  isAdmin: boolean;
  protectedZones: ProtectedZone[];
}
