import test from 'node:test';
import assert from 'node:assert/strict';
import type { SensorResultRecord, TelemetrySnapshot } from '../packages/shared-types/index';
import {
  analyzePredictiveTrends,
  buildScanReport,
  runRuleBasedTroubleshooting,
  SYMPTOM_PRESETS,
} from '../packages/diagnostic-engine/index';

function makeTelemetry(overrides: Partial<TelemetrySnapshot> = {}): TelemetrySnapshot {
  return {
    capturedAt: '2026-12-12T08:00:00.000Z',
    battery: {
      supported: true,
      levelPercent: 78,
      isCharging: false,
      chargingSource: 'Battery',
      temperatureCelsius: 32,
      voltageMv: 4050,
      healthStatus: 'Good',
      drainRatePerHour: 7,
      estimatedRemainingMinutes: 420,
      note: 'Nominal',
    },
    storage: {
      supported: true,
      scope: 'device',
      totalBytes: 128_000_000_000,
      usedBytes: 64_000_000_000,
      availableBytes: 64_000_000_000,
      usedPercent: 50,
      note: 'Nominal',
    },
    performance: {
      supported: true,
      fps: 60,
      frameJitterMs: 1.2,
      benchmarkScore: 95,
      responsivenessLabel: 'Smooth',
      cpuLoadHint: 'Normal',
      note: 'Nominal',
    },
    memory: {
      supported: true,
      totalRamGb: 8,
      jsHeapUsedMb: 40,
      jsHeapLimitMb: 2048,
      memoryPressure: 'Low',
      note: 'Nominal',
    },
    thermal: {
      supported: true,
      thermalState: 'Nominal',
      batteryTempCelsius: 32,
      note: 'Nominal',
    },
    network: {
      supported: true,
      online: true,
      connectionType: 'wifi',
      effectiveType: '4g',
      latencyMs: 25,
      downlinkMbps: 60,
      qualityLabel: 'Excellent',
      note: 'Nominal',
    },
    ...overrides,
  };
}

test('all 9 core troubleshooting symptom presets return structured actionable guidance', () => {
  assert.equal(SYMPTOM_PRESETS.length, 9);
  for (const preset of SYMPTOM_PRESETS) {
    const out = runRuleBasedTroubleshooting(preset.prompt, makeTelemetry());
    assert.ok(out.safeSteps.length >= 2, `Expected steps for ${preset.id}`);
    assert.ok(out.inferredCauses.length >= 1, `Expected inferred causes for ${preset.id}`);
    assert.ok(out.followUpQuestions.length >= 1, `Expected follow-up questions for ${preset.id}`);
    assert.equal(out.source, 'offline-rules');
  }
});

test('predictive engine flags storage >85%, storage >95%, thermal repeats, and sensor issues', () => {
  const highStorage = buildScanReport(
    'scan-warn',
    'deep',
    makeTelemetry({
      capturedAt: '2026-12-10T10:00:00Z',
      storage: { ...makeTelemetry().storage, usedPercent: 88 },
      thermal: { ...makeTelemetry().thermal, thermalState: 'Serious' },
    }),
    [],
  );
  const criticalStorage = buildScanReport(
    'scan-crit',
    'deep',
    makeTelemetry({
      capturedAt: '2026-12-11T10:00:00Z',
      storage: { ...makeTelemetry().storage, usedPercent: 96.2 },
      thermal: { ...makeTelemetry().thermal, thermalState: 'Critical' },
    }),
    [],
  );

  const flaggedSensors: SensorResultRecord[] = [
    {
      sensorId: 'touchscreen',
      name: 'Touchscreen Digitizer',
      status: 'Potential issue',
      detail: 'Only 12/16 cells responded',
      testedAt: '2026-12-11T10:05:00Z',
    },
  ];

  const warnings = analyzePredictiveTrends([highStorage, criticalStorage], flaggedSensors);
  assert.ok(warnings.some((w) => w.id === 'pred-storage-critical' && w.riskLevel === 'Critical'));
  assert.ok(warnings.some((w) => w.id === 'pred-thermal-repeat' && w.riskLevel === 'High risk'));
  assert.ok(warnings.some((w) => w.id === 'pred-sensor-flagged'));
});
