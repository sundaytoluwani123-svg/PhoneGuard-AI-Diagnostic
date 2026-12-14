export type PlatformRuntime = 'web' | 'android' | 'ios';

export type HealthCategory =
  | 'Excellent'
  | 'Good'
  | 'Fair'
  | 'Poor'
  | 'Critical'
  | 'Incomplete Assessment';

export type DiagnosticConfidence = 'High' | 'Moderate' | 'Limited';

export type WarningRiskLevel =
  | 'Informational'
  | 'Low risk'
  | 'Moderate risk'
  | 'High risk'
  | 'Critical';

export type SensorTestStatus =
  | 'Passed'
  | 'Potential issue'
  | 'User confirmation required'
  | 'Unsupported'
  | 'Permission denied'
  | 'Not tested';

export interface DeviceIdentity {
  appDeviceId: string;
  deviceName: string;
  manufacturer: string;
  model: string;
  osName: string;
  osVersion: string;
  platform: PlatformRuntime;
  screenResolution: string;
  pixelRatio: number;
  logicalCores: number | null;
  deviceMemoryGb: number | null;
  userAgentSummary: string;
  isStandalonePwa: boolean;
}

export interface BatteryTelemetry {
  supported: boolean;
  levelPercent: number | null;
  isCharging: boolean | null;
  chargingSource: 'AC' | 'USB' | 'Wireless' | 'Unknown' | 'Battery' | null;
  temperatureCelsius: number | null;
  voltageMv: number | null;
  healthStatus: string | null; // Native Android only; never inferred from charge %
  drainRatePerHour: number | null;
  estimatedRemainingMinutes: number | null;
  note: string;
}

export interface StorageTelemetry {
  supported: boolean;
  scope: 'device' | 'browser-quota';
  totalBytes: number | null;
  usedBytes: number | null;
  availableBytes: number | null;
  usedPercent: number | null;
  note: string;
}

export interface PerformanceTelemetry {
  supported: boolean;
  fps: number | null;
  frameJitterMs: number | null;
  benchmarkScore: number | null; // Lightweight render/compute responsiveness 0-100
  responsivenessLabel: 'Smooth' | 'Moderate' | 'Sluggish' | 'Unavailable';
  cpuLoadHint: 'Normal' | 'Elevated' | 'High' | 'Unavailable';
  note: string;
}

export interface MemoryTelemetry {
  supported: boolean;
  totalRamGb: number | null;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
  memoryPressure: 'Low' | 'Moderate' | 'High' | 'Unavailable';
  note: string;
}

export interface ThermalTelemetry {
  supported: boolean;
  thermalState: 'Nominal' | 'Fair' | 'Serious' | 'Critical' | 'Unavailable';
  batteryTempCelsius: number | null;
  note: string;
}

export interface NetworkTelemetry {
  supported: boolean;
  online: boolean;
  connectionType: 'wifi' | 'cellular' | 'ethernet' | 'unknown' | 'offline';
  effectiveType: string | null; // e.g. 4g, 3g
  latencyMs: number | null;
  downlinkMbps: number | null;
  qualityLabel: 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Offline';
  note: string;
}

export interface TelemetrySnapshot {
  capturedAt: string;
  battery: BatteryTelemetry;
  storage: StorageTelemetry;
  performance: PerformanceTelemetry;
  memory: MemoryTelemetry;
  thermal: ThermalTelemetry;
  network: NetworkTelemetry;
}

export interface DiagnosticIssue {
  id: string;
  subsystem: 'battery' | 'storage' | 'performance' | 'memory' | 'thermal' | 'network' | 'sensors';
  title: string;
  severity: WarningRiskLevel;
  possibleCauses: string[];
  recommendedSolutions: string[];
  evidenceLabel: string;
}

export interface SensorResultRecord {
  sensorId: string;
  name: string;
  status: SensorTestStatus;
  detail: string;
  testedAt: string;
}

export interface DiagnosticThresholds {
  storageWarningPercent: number; // default 85
  storageCriticalPercent: number; // default 95
  performanceDropAlertPercent: number; // default 20
  batteryFastDrainPerHour: number; // default 15
  thermalWarningCelsius: number; // default 41
}

export interface ScanReport {
  id: string;
  scanType: 'deep' | 'quick';
  createdAt: string;
  overallScore: number | null;
  category: HealthCategory;
  dataCoveragePercent: number;
  confidence: DiagnosticConfidence;
  telemetry: TelemetrySnapshot;
  detectedIssues: DiagnosticIssue[];
  measurementsUsed: string[];
  unsupportedTests: string[];
  sensorSummary: SensorResultRecord[];
  recommendations: string[];
  isSimulated?: boolean;
}

export interface PredictiveWarning {
  id: string;
  title: string;
  description: string;
  riskLevel: WarningRiskLevel;
  subsystem: 'battery' | 'storage' | 'performance' | 'thermal' | 'sensors' | 'network';
  basis: string;
  disclaimer: string;
  recommendedAction: string;
  isSimulated: boolean;
  detectedAt: string;
}

export interface AppNotification {
  id: string;
  category: 'battery' | 'storage' | 'performance' | 'thermal' | 'reminder' | 'scan';
  title: string;
  message: string;
  severity: WarningRiskLevel;
  createdAt: string;
  read: boolean;
}

export interface UserSettings {
  theme: 'dark' | 'light';
  thresholds: DiagnosticThresholds;
  notificationsEnabled: boolean;
  scanReminderFrequency: 'off' | 'daily' | 'weekly';
  cloudSyncEnabled: boolean;
  demoSimulationEnabled: boolean;
  onboardingCompleted: boolean;
}

export interface TroubleshootingResponse {
  id: string;
  query: string;
  classification: 'Hardware' | 'Software' | 'Hardware or Software' | 'Connectivity' | 'Safety Priority';
  severity: WarningRiskLevel;
  safetyAlert?: string;
  measuredObservations: string[];
  reportedSymptoms: string[];
  inferredCauses: string[];
  safeSteps: string[];
  recommendedNextAction: string;
  whenToSeekRepair: string;
  followUpQuestions: string[];
  source: 'offline-rules' | 'gemini-ai';
}
