export type ManufacturerId =
  | 'samsung'
  | 'tecno'
  | 'infinix'
  | 'xiaomi'
  | 'redmi'
  | 'oppo'
  | 'vivo'
  | 'motorola'
  | 'pixel';

export type NavigationTab =
  | 'overview'
  | 'diagnostic'
  | 'repair'
  | 'system'
  | 'recovery'
  | 'terminal'
  | 'verification'
  | 'assistant'
  | 'kotlin';

export type CapabilityRequirement =
  | 'WIRELESS_ADB'
  | 'USB_ONLY'
  | 'ROOT_REQUIRED'
  | 'OEM_TOOL'
  | 'MANUAL_STEP'
  | 'BLOCKED';

export type RiskLevel = 'safe' | 'confirm' | 'restricted' | 'blocked';

export type IssueCategory =
  | 'Hardware'
  | 'Software'
  | 'Application'
  | 'Performance'
  | 'Network'
  | 'Operating System';

export type IssueSeverity = 'critical' | 'warning' | 'info' | 'nominal';

export interface CommandValidationResult {
  raw: string;
  normalized: string;
  argv: string[];
  allowed: boolean;
  requiresConfirmation: boolean;
  riskLevel: RiskLevel;
  requirement: CapabilityRequirement;
  category: string;
  reason: string;
  plainExplanation: string;
}

export interface AdbDeviceInfo {
  serial: string;
  state: string;
  model?: string;
  device?: string;
  product?: string;
  transportId?: string;
  connectionType: 'wireless' | 'usb' | 'unknown';
}

export interface BridgeStatus {
  adbAvailable: boolean;
  adbVersion: string | null;
  hostMessage: string;
  devices: AdbDeviceInfo[];
  authorized: boolean;
  activeSerial: string | null;
}

export interface DeviceSnapshot {
  id: string;
  capturedAt: string;
  source: 'live-adb' | 'pasted-output';
  manufacturer: string;
  model: string;
  androidVersion: string;
  securityPatch: string;
  buildId: string;
  batteryLevel: number | null;
  batteryTempC: number | null;
  batteryHealth: string;
  batteryVoltageMv: number | null;
  ramTotalMb: number | null;
  ramAvailableMb: number | null;
  storageTotalGb: number | null;
  storageFreeGb: number | null;
  storageUsedPct: number | null;
  wifiSsid: string;
  wifiRssi: number | null;
  ipAddress: string;
  packageCount: number | null;
  crashCount: number;
  anrCount: number;
  errorLines: string[];
  rawSummary: string;
}

export interface DiagnosticFinding {
  id: string;
  category: IssueCategory;
  severity: IssueSeverity;
  title: string;
  plainSummary: string;
  technicalEvidence: string;
  requirement: CapabilityRequirement;
  possibleFix: string;
  suggestedCommand: string;
  stepByStep: string[];
  validation?: CommandValidationResult;
}

export interface DiagnosticReport {
  id: string;
  generatedAt: string;
  manufacturer: string;
  deviceSummary: string;
  overallStatus: 'healthy' | 'attention' | 'critical';
  executiveSummary: string;
  findings: DiagnosticFinding[];
  limitationsNote: string;
}

export interface RepairQueueItem {
  id: string;
  findingId?: string;
  title: string;
  category: IssueCategory;
  command: string;
  plainExplanation: string;
  requirement: CapabilityRequirement;
  validation: CommandValidationResult;
  status: 'pending' | 'authorized' | 'executed' | 'failed' | 'blocked';
  output?: string;
  executedAt?: string;
}

export interface TerminalEntry {
  id: string;
  timestamp: string;
  command: string;
  output: string;
  status: 'ok' | 'error' | 'blocked' | 'info';
  requirement?: CapabilityRequirement;
}

export interface RecoveryPlanResult {
  manufacturer: string;
  symptom: string;
  likelyCauses: string[];
  severity: 'software-recoverable' | 'advanced-recovery' | 'service-center';
  canWirelessAdbHelp: boolean;
  wirelessRealityCheck: string;
  orderedSteps: Array<{
    step: number;
    title: string;
    instruction: string;
    requirement: CapabilityRequirement;
    warning?: string;
  }>;
  dataSafetyWarning: string;
  whenToVisitServiceCenter: string;
}

export interface VerificationMetricDiff {
  label: string;
  unit: string;
  before: number | null;
  after: number | null;
  delta: number | null;
  outcome: 'improved' | 'unchanged' | 'worsened' | 'unavailable';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface ManufacturerProfile {
  id: ManufacturerId;
  name: string;
  uiSkin: string;
  wirelessDebugPath: string;
  recoveryKeyCombo: string;
  fastbootOrDownloadCombo: string;
  safeModeSteps: string;
  officialOemTool: string;
  oemToolNote: string;
  bootloaderNote: string;
  commonQuirks: string[];
}
