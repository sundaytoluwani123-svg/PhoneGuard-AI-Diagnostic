import type {
  DiagnosticThresholds,
  PredictiveWarning,
  ScanReport,
  SensorResultRecord,
} from '../shared-types/index';
import { DEFAULT_THRESHOLDS } from './scoring';

const PREDICTIVE_DISCLAIMER =
  'Potential issue identified from statistical trend analysis; not a guaranteed prediction of hardware failure.';

export function analyzePredictiveTrends(
  history: ScanReport[],
  sensors: SensorResultRecord[] = [],
  thresholds: DiagnosticThresholds = DEFAULT_THRESHOLDS,
): PredictiveWarning[] {
  // Strictly exclude any simulated data from genuine predictive history
  const genuineScans = history
    .filter((scan) => !scan.isSimulated)
    .slice()
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (genuineScans.length === 0) {
    return [];
  }

  const warnings: PredictiveWarning[] = [];
  const latest = genuineScans[genuineScans.length - 1];
  const nowIso = new Date().toISOString();

  // 1. Sustained performance drop (> threshold % vs baseline of prior scans)
  const perfScans = genuineScans.filter(
    (s) => s.telemetry.performance.supported && s.telemetry.performance.fps !== null,
  );
  if (perfScans.length >= 3) {
    const baselineSlice = perfScans.slice(0, -1);
    const baselineAvgFps =
      baselineSlice.reduce((acc, s) => acc + (s.telemetry.performance.fps ?? 0), 0) / baselineSlice.length;
    const recentFps = perfScans[perfScans.length - 1].telemetry.performance.fps ?? 0;

    if (baselineAvgFps > 0) {
      const dropPercent = ((baselineAvgFps - recentFps) / baselineAvgFps) * 100;
      if (dropPercent >= thresholds.performanceDropAlertPercent) {
        warnings.push({
          id: 'pred-perf-drop',
          title: 'Sustained Rendering Performance Drop',
          description: `Recent UI frame rate (${recentFps} FPS) is ${dropPercent.toFixed(
            0,
          )}% lower than your established baseline (${baselineAvgFps.toFixed(0)} FPS).`,
          riskLevel: dropPercent >= 35 ? 'High risk' : 'Moderate risk',
          subsystem: 'performance',
          basis: `Compared ${perfScans.length} genuine diagnostic sessions`,
          disclaimer: PREDICTIVE_DISCLAIMER,
          recommendedAction:
            'Check for background processes, disable battery saver, and re-run Deep Scan after a reboot.',
          isSimulated: false,
          detectedAt: nowIso,
        });
      }
    }
  }

  // 2. Battery drain trend across sessions
  const drainValues = genuineScans
    .map((s) => s.telemetry.battery.drainRatePerHour)
    .filter((v): v is number => v !== null);
  if (drainValues.length >= 2) {
    const latestDrain = drainValues[drainValues.length - 1];
    if (latestDrain >= thresholds.batteryFastDrainPerHour) {
      warnings.push({
        id: 'pred-battery-drain',
        title: 'Faster-Than-Usual Battery Drain Trend',
        description: `Measured session drain rate reached ${latestDrain.toFixed(
          1,
        )}%/hr across recent checks, exceeding your ${thresholds.batteryFastDrainPerHour}%/hr threshold.`,
        riskLevel: latestDrain >= 25 ? 'High risk' : 'Moderate risk',
        subsystem: 'battery',
        basis: `${drainValues.length} battery sessions compared`,
        disclaimer: PREDICTIVE_DISCLAIMER,
        recommendedAction: 'Audit high-drain background apps, screen brightness, and charging cable condition.',
        isSimulated: false,
        detectedAt: nowIso,
      });
    }
  }

  // 3. Storage growth / high utilization
  if (latest.telemetry.storage.supported && latest.telemetry.storage.usedPercent !== null) {
    const pct = latest.telemetry.storage.usedPercent;
    if (pct >= thresholds.storageCriticalPercent) {
      warnings.push({
        id: 'pred-storage-critical',
        title: 'Storage Exhaustion Risk',
        description: `${
          latest.telemetry.storage.scope === 'browser-quota' ? 'Browser quota' : 'Device storage'
        } is at ${pct.toFixed(1)}% capacity, which may cause app crashes or failed updates.`,
        riskLevel: 'Critical',
        subsystem: 'storage',
        basis: 'Latest storage telemetry threshold check',
        disclaimer: PREDICTIVE_DISCLAIMER,
        recommendedAction: 'Free up at least 15% capacity by archiving large media or clearing app caches.',
        isSimulated: false,
        detectedAt: nowIso,
      });
    } else if (pct >= thresholds.storageWarningPercent) {
      warnings.push({
        id: 'pred-storage-warn',
        title: 'Storage Approaching Threshold',
        description: `Storage utilization reached ${pct.toFixed(1)}% (warning threshold ${
          thresholds.storageWarningPercent
        }%).`,
        riskLevel: 'Low risk',
        subsystem: 'storage',
        basis: 'Latest storage telemetry threshold check',
        disclaimer: PREDICTIVE_DISCLAIMER,
        recommendedAction: 'Monitor large downloads and back up photos before space becomes critical.',
        isSimulated: false,
        detectedAt: nowIso,
      });
    }
  }

  // 4. Repeated thermal warnings
  const thermalWarnings = genuineScans.filter(
    (s) =>
      s.telemetry.thermal.thermalState === 'Serious' ||
      s.telemetry.thermal.thermalState === 'Critical' ||
      (s.telemetry.battery.temperatureCelsius !== null &&
        s.telemetry.battery.temperatureCelsius >= thresholds.thermalWarningCelsius),
  );
  if (thermalWarnings.length >= 2) {
    warnings.push({
      id: 'pred-thermal-repeat',
      title: 'Repeated Thermal Elevation Observed',
      description: `${thermalWarnings.length} recent scans recorded elevated device or battery thermal states.`,
      riskLevel: 'High risk',
      subsystem: 'thermal',
      basis: `${thermalWarnings.length} thermal events in scan history`,
      disclaimer: PREDICTIVE_DISCLAIMER,
      recommendedAction: 'Avoid fast charging during heavy gaming/video and inspect charger/cable quality.',
      isSimulated: false,
      detectedAt: nowIso,
    });
  }

  // 5. Repeated sensor test failures
  const flaggedSensors = sensors.filter((s) => s.status === 'Potential issue');
  if (flaggedSensors.length > 0) {
    warnings.push({
      id: 'pred-sensor-flagged',
      title: 'Hardware Sensor Test Needs Attention',
      description: `${flaggedSensors.map((s) => s.name).join(', ')} reported potential issues during interactive testing.`,
      riskLevel: 'Moderate risk',
      subsystem: 'sensors',
      basis: 'Live Sensors Lab test results',
      disclaimer: PREDICTIVE_DISCLAIMER,
      recommendedAction: 'Re-test in a clean environment without screen cases or obstructions before seeking service.',
      isSimulated: false,
      detectedAt: nowIso,
    });
  }

  return warnings;
}

export function getSimulatedCriticalWarnings(): PredictiveWarning[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'sim-prefailure-perf',
      title: 'Pre-Failure Warning (Simulated Demo)',
      description:
        'Simulated telemetry: Device rendering performance dropped by 24% compared to last week alongside elevated battery drain (-18% in 2 hours).',
      riskLevel: 'Critical',
      subsystem: 'performance',
      basis: 'Demonstration Mode — Simulated telemetry (isolated from real history)',
      disclaimer: 'SIMULATED DEMO DATA: Used strictly to preview critical early-warning workflows.',
      recommendedAction: 'Run Deep Scan to inspect full diagnostics or disable Demo Mode in Settings.',
      isSimulated: true,
      detectedAt: nowIso,
    },
  ];
}
