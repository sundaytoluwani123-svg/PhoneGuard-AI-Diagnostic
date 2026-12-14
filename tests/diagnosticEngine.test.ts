import test from 'node:test';
import assert from 'node:assert/strict';
import type { ScanReport, TelemetrySnapshot } from '../packages/shared-types/index';
import {
  analyzePredictiveTrends,
  buildScanReport,
  calculateHealthScore,
  categorizeHealthScore,
  getSimulatedCriticalWarnings,
  runRuleBasedTroubleshooting,
} from '../packages/diagnostic-engine/index';

function makeHealthyTelemetry(overrides: Partial<TelemetrySnapshot> = {}): TelemetrySnapshot {
  return {
    capturedAt: '2026-12-12T09:41:00.000Z',
    battery: {
      supported: true,
      levelPercent: 84,
      isCharging: false,
      chargingSource: 'Battery',
      temperatureCelsius: 31,
      voltageMv: 4100,
      healthStatus: 'Good',
      drainRatePerHour: 6,
      estimatedRemainingMinutes: 480,
      note: 'Supported',
    },
    storage: {
      supported: true,
      scope: 'browser-quota',
      totalBytes: 100_000_000,
      usedBytes: 40_000_000,
      availableBytes: 60_000_000,
      usedPercent: 40,
      note: 'Browser quota',
    },
    performance: {
      supported: true,
      fps: 58,
      frameJitterMs: 1.5,
      benchmarkScore: 94,
      responsivenessLabel: 'Smooth',
      cpuLoadHint: 'Normal',
      note: '60Hz nominal',
    },
    memory: {
      supported: true,
      totalRamGb: 8,
      jsHeapUsedMb: 42,
      jsHeapLimitMb: 2048,
      memoryPressure: 'Low',
      note: 'Nominal',
    },
    thermal: {
      supported: true,
      thermalState: 'Nominal',
      batteryTempCelsius: 31,
      note: 'Nominal',
    },
    network: {
      supported: true,
      online: true,
      connectionType: 'wifi',
      effectiveType: '4g',
      latencyMs: 32,
      downlinkMbps: 45,
      qualityLabel: 'Excellent',
      note: 'Online',
    },
    ...overrides,
  };
}

test('categorizeHealthScore maps thresholds accurately', () => {
  assert.equal(categorizeHealthScore(null), 'Incomplete Assessment');
  assert.equal(categorizeHealthScore(95), 'Excellent');
  assert.equal(categorizeHealthScore(87), 'Good');
  assert.equal(categorizeHealthScore(62), 'Fair');
  assert.equal(categorizeHealthScore(35), 'Poor');
  assert.equal(categorizeHealthScore(12), 'Critical');
});

test('calculateHealthScore returns Incomplete Assessment when fewer than 2 core subsystems are supported', () => {
  const sparse = makeHealthyTelemetry({
    battery: { ...makeHealthyTelemetry().battery, supported: false },
    storage: { ...makeHealthyTelemetry().storage, supported: false },
    performance: { ...makeHealthyTelemetry().performance, supported: false },
    memory: { ...makeHealthyTelemetry().memory, supported: false },
    thermal: { ...makeHealthyTelemetry().thermal, supported: false, thermalState: 'Unavailable' },
    network: { ...makeHealthyTelemetry().network, supported: true },
  });

  const result = calculateHealthScore(sparse);
  assert.equal(result.overallScore, null);
  assert.equal(result.category, 'Incomplete Assessment');
  assert.equal(result.confidence, 'Limited');
  assert.ok(result.unsupportedTests.length >= 4);
});

test('calculateHealthScore flags storage >95% and fast battery drain honestly', () => {
  const stressed = makeHealthyTelemetry({
    battery: { ...makeHealthyTelemetry().battery, drainRatePerHour: 24 },
    storage: { ...makeHealthyTelemetry().storage, usedPercent: 96.5 },
  });
  const result = calculateHealthScore(stressed);
  assert.ok(result.overallScore !== null && result.overallScore < 85);
  assert.ok(result.detectedIssues.some((i) => i.id === 'storage-critical'));
  assert.ok(result.detectedIssues.some((i) => i.id === 'bat-fast-drain'));
});

test('analyzePredictiveTrends detects >20% performance drop and ignores simulated scans', () => {
  const base1 = buildScanReport('s1', 'deep', makeHealthyTelemetry({ capturedAt: '2026-12-08T10:00:00Z' }), []);
  const base2 = buildScanReport('s2', 'deep', makeHealthyTelemetry({ capturedAt: '2026-12-09T10:00:00Z' }), []);
  const droppedTelemetry = makeHealthyTelemetry({
    capturedAt: '2026-12-10T10:00:00Z',
    performance: {
      ...makeHealthyTelemetry().performance,
      fps: 34, // ~41% drop from 58 FPS baseline
      benchmarkScore: 55,
    },
  });
  const dropped = buildScanReport('s3', 'deep', droppedTelemetry, []);

  // Inject a simulated scan with crazy numbers that should be ignored by genuine trend logic
  const simulatedScan: ScanReport = {
    ...base1,
    id: 'sim-1',
    isSimulated: true,
    createdAt: '2026-12-11T10:00:00Z',
  };

  const warnings = analyzePredictiveTrends([base1, base2, dropped, simulatedScan]);
  assert.ok(warnings.some((w) => w.id === 'pred-perf-drop' && !w.isSimulated));

  const simWarnings = getSimulatedCriticalWarnings();
  assert.equal(simWarnings[0].isSimulated, true);
});

test('runRuleBasedTroubleshooting prioritizes safety warning on liquid exposure', () => {
  const res = runRuleBasedTroubleshooting('My phone fell inside water and wont turn on', makeHealthyTelemetry());
  assert.equal(res.classification, 'Safety Priority');
  assert.equal(res.severity, 'Critical');
  assert.ok(res.safetyAlert && res.safetyAlert.includes('Do NOT plug the phone into a charger'));
  assert.ok(res.measuredObservations.length >= 1);
});
