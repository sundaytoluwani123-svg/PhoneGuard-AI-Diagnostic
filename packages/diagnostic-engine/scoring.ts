import type {
  DiagnosticConfidence,
  DiagnosticIssue,
  DiagnosticThresholds,
  HealthCategory,
  ScanReport,
  SensorResultRecord,
  TelemetrySnapshot,
} from '../shared-types/index';

export const DEFAULT_THRESHOLDS: DiagnosticThresholds = {
  storageWarningPercent: 85,
  storageCriticalPercent: 95,
  performanceDropAlertPercent: 20,
  batteryFastDrainPerHour: 15,
  thermalWarningCelsius: 41,
};

export interface ScoreComputationResult {
  overallScore: number | null;
  category: HealthCategory;
  dataCoveragePercent: number;
  confidence: DiagnosticConfidence;
  measurementsUsed: string[];
  unsupportedTests: string[];
  detectedIssues: DiagnosticIssue[];
  recommendations: string[];
}

export function categorizeHealthScore(score: number | null): HealthCategory {
  if (score === null || Number.isNaN(score)) return 'Incomplete Assessment';
  if (score >= 90) return 'Excellent';
  if (score >= 75) return 'Good';
  if (score >= 50) return 'Fair';
  if (score >= 25) return 'Poor';
  return 'Critical';
}

export function calculateHealthScore(
  telemetry: TelemetrySnapshot,
  sensors: SensorResultRecord[] = [],
  thresholds: DiagnosticThresholds = DEFAULT_THRESHOLDS,
): ScoreComputationResult {
  const weightedSubsystems: Array<{ weight: number; score: number; label: string }> = [];
  const measurementsUsed: string[] = [];
  const unsupportedTests: string[] = [];
  const detectedIssues: DiagnosticIssue[] = [];
  const recommendations: string[] = [];

  // 1. Battery subsystem (do not confuse charge % with battery health/capacity)
  if (telemetry.battery.supported) {
    let batteryScore = 92;
    const evidenceParts: string[] = [];
    if (telemetry.battery.levelPercent !== null) {
      evidenceParts.push(`Charge level: ${telemetry.battery.levelPercent}%`);
      if (telemetry.battery.levelPercent <= 15 && !telemetry.battery.isCharging) {
        batteryScore -= 14;
        detectedIssues.push({
          id: 'bat-low-charge',
          subsystem: 'battery',
          title: 'Low remaining battery charge',
          severity: 'Low risk',
          possibleCauses: ['Extended usage since last charge', 'High screen brightness or background sync'],
          recommendedSolutions: ['Connect your charger soon to avoid unexpected shutdowns'],
          evidenceLabel: `Measured charge: ${telemetry.battery.levelPercent}%`,
        });
      }
    }
    if (telemetry.battery.drainRatePerHour !== null) {
      evidenceParts.push(`Drain rate: ${telemetry.battery.drainRatePerHour.toFixed(1)}%/hr`);
      if (telemetry.battery.drainRatePerHour >= thresholds.batteryFastDrainPerHour) {
        batteryScore -= 22;
        detectedIssues.push({
          id: 'bat-fast-drain',
          subsystem: 'battery',
          title: 'Elevated battery drain rate observed',
          severity: 'Moderate risk',
          possibleCauses: [
            'Background applications consuming wake locks',
            'Weak cellular signal increasing modem power',
            'Potential battery cell aging (requires native cycle/capacity check)',
          ],
          recommendedSolutions: [
            'Check top battery-consuming apps in system settings',
            'Reduce screen brightness and disable unused radios',
          ],
          evidenceLabel: `Session drain rate: ${telemetry.battery.drainRatePerHour.toFixed(1)}%/hr`,
        });
      }
    }
    if (
      telemetry.battery.temperatureCelsius !== null &&
      telemetry.battery.temperatureCelsius >= thresholds.thermalWarningCelsius
    ) {
      batteryScore -= 25;
      detectedIssues.push({
        id: 'bat-temp-high',
        subsystem: 'battery',
        title: 'Elevated battery temperature reported',
        severity: 'High risk',
        possibleCauses: ['Heavy gaming or charging in warm ambient environment', 'Damaged charger or cable'],
        recommendedSolutions: ['Unplug charger, remove thick case, and allow device to cool in shade'],
        evidenceLabel: `Reported temperature: ${telemetry.battery.temperatureCelsius.toFixed(1)}°C`,
      });
    }
    if (telemetry.battery.healthStatus === 'Overheat' || telemetry.battery.healthStatus === 'Dead') {
      batteryScore -= 40;
    }

    weightedSubsystems.push({
      weight: 22,
      score: Math.max(15, batteryScore),
      label: 'Battery Telemetry',
    });
    measurementsUsed.push(`Battery (${evidenceParts.join(', ') || 'status supported'})`);
  } else {
    unsupportedTests.push('Battery Telemetry API (unavailable on this browser/platform)');
  }

  // 2. Storage subsystem
  if (telemetry.storage.supported && telemetry.storage.usedPercent !== null) {
    const usedPct = telemetry.storage.usedPercent;
    let storageScore = 96;
    if (usedPct >= thresholds.storageCriticalPercent) {
      storageScore = 32;
      detectedIssues.push({
        id: 'storage-critical',
        subsystem: 'storage',
        title:
          telemetry.storage.scope === 'browser-quota'
            ? 'Browser storage quota nearly full'
            : 'Device storage critically full',
        severity: 'High risk',
        possibleCauses: ['Large cached media, offline downloads, or uncleaned temporary files'],
        recommendedSolutions: [
          'Review large videos, downloads, or cached app data manually',
          'Back up photos before deleting local copies',
        ],
        evidenceLabel: `${usedPct.toFixed(1)}% utilized (${telemetry.storage.scope})`,
      });
    } else if (usedPct >= thresholds.storageWarningPercent) {
      storageScore = 62;
      detectedIssues.push({
        id: 'storage-warning',
        subsystem: 'storage',
        title:
          telemetry.storage.scope === 'browser-quota'
            ? 'Browser storage quota above warning threshold'
            : 'Low available device storage',
        severity: 'Moderate risk',
        possibleCauses: ['Accumulated downloads, media files, or application cache'],
        recommendedSolutions: ['Keep at least 15% storage free to maintain smooth system updates and indexing'],
        evidenceLabel: `${usedPct.toFixed(1)}% utilized (${telemetry.storage.scope})`,
      });
    } else if (usedPct >= 70) {
      storageScore = 82;
    }

    weightedSubsystems.push({ weight: 20, score: storageScore, label: 'Storage' });
    measurementsUsed.push(
      `Storage (${usedPct.toFixed(1)}% used, scope: ${
        telemetry.storage.scope === 'browser-quota' ? 'Browser Quota' : 'Device Storage'
      })`,
    );
  } else {
    unsupportedTests.push('Storage Utilization Estimate');
  }

  // 3. Performance subsystem (FPS & frame responsiveness — never claim FPS alone proves hardware failure)
  if (telemetry.performance.supported && telemetry.performance.fps !== null) {
    const fps = telemetry.performance.fps;
    let perfScore = 94;
    if (fps < 24) {
      perfScore = 46;
      detectedIssues.push({
        id: 'perf-low-fps',
        subsystem: 'performance',
        title: 'Reduced UI frame rate detected during benchmark',
        severity: 'Moderate risk',
        possibleCauses: [
          'Heavy background browser tabs or apps',
          'Power-saving mode limiting frame rate (e.g., 30Hz/battery saver)',
          'Temporary thermal throttling or software animation contention',
        ],
        recommendedSolutions: [
          'Close unused background apps or tabs and re-test',
          'Disable Low Power / Battery Saver mode during diagnostics',
        ],
        evidenceLabel: `Measured render rate: ${fps} FPS (software/UI responsiveness indicator)`,
      });
    } else if (fps < 45) {
      perfScore = 72;
    }
    if (telemetry.performance.benchmarkScore !== null) {
      perfScore = Math.round(perfScore * 0.6 + telemetry.performance.benchmarkScore * 0.4);
    }

    weightedSubsystems.push({ weight: 22, score: perfScore, label: 'Performance' });
    measurementsUsed.push(`Rendering Performance (${fps} FPS, benchmark ${telemetry.performance.benchmarkScore ?? 'N/A'}/100)`);
  } else {
    unsupportedTests.push('UI Frame-Rate Benchmark');
  }

  // 4. Memory subsystem
  if (telemetry.memory.supported) {
    let memScore = 90;
    if (telemetry.memory.memoryPressure === 'High') {
      memScore = 52;
      detectedIssues.push({
        id: 'mem-pressure-high',
        subsystem: 'memory',
        title: 'Elevated memory pressure detected',
        severity: 'Moderate risk',
        possibleCauses: ['Multiple memory-intensive apps or browser tabs open simultaneously'],
        recommendedSolutions: ['Close unused apps/tabs and restart the device periodically to clear cached heaps'],
        evidenceLabel: `Memory pressure: High (${telemetry.memory.jsHeapUsedMb ?? '?'} MB heap)`,
      });
    } else if (telemetry.memory.memoryPressure === 'Moderate') {
      memScore = 76;
    }
    weightedSubsystems.push({ weight: 14, score: memScore, label: 'Memory' });
    measurementsUsed.push(
      `Memory (${telemetry.memory.totalRamGb ? `${telemetry.memory.totalRamGb} GB RAM hint` : 'JS Heap telemetry'})`,
    );
  } else {
    unsupportedTests.push('Device RAM / Heap Memory API');
  }

  // 5. Thermal subsystem
  if (telemetry.thermal.supported && telemetry.thermal.thermalState !== 'Unavailable') {
    let thermalScore = 95;
    if (telemetry.thermal.thermalState === 'Critical') {
      thermalScore = 28;
    } else if (telemetry.thermal.thermalState === 'Serious') {
      thermalScore = 52;
    } else if (telemetry.thermal.thermalState === 'Fair') {
      thermalScore = 78;
    }
    weightedSubsystems.push({ weight: 10, score: thermalScore, label: 'Thermal' });
    measurementsUsed.push(`Thermal State (${telemetry.thermal.thermalState})`);
  } else {
    unsupportedTests.push('Hardware Thermal Sensor (restricted by OS/browser sandbox)');
  }

  // 6. Network subsystem
  if (telemetry.network.supported) {
    let netScore = 92;
    if (!telemetry.network.online) {
      netScore = 45;
    } else if (telemetry.network.latencyMs !== null && telemetry.network.latencyMs > 300) {
      netScore = 64;
      detectedIssues.push({
        id: 'net-high-latency',
        subsystem: 'network',
        title: 'High network latency detected',
        severity: 'Low risk',
        possibleCauses: ['Congested Wi-Fi router or weak cellular reception (connectivity issue, not phone hardware)'],
        recommendedSolutions: ['Switch between Wi-Fi and mobile data to isolate external network congestion'],
        evidenceLabel: `Measured latency: ${telemetry.network.latencyMs} ms`,
      });
    }
    weightedSubsystems.push({ weight: 12, score: netScore, label: 'Network' });
    measurementsUsed.push(
      `Network (${telemetry.network.online ? `${telemetry.network.connectionType}, ${telemetry.network.latencyMs ?? 'N/A'} ms` : 'Offline'})`,
    );
  } else {
    unsupportedTests.push('Network Quality Telemetry');
  }

  // Optional sensor tests penalty if user logged potential issues
  const testedSensors = sensors.filter((s) => s.status === 'Passed' || s.status === 'Potential issue');
  const sensorIssues = sensors.filter((s) => s.status === 'Potential issue');
  if (testedSensors.length > 0) {
    const sensorPassRate = ((testedSensors.length - sensorIssues.length) / testedSensors.length) * 100;
    weightedSubsystems.push({ weight: 10, score: Math.round(sensorPassRate), label: 'Interactive Sensors' });
    measurementsUsed.push(`Interactive Sensors (${testedSensors.length} tested, ${sensorIssues.length} flagged)`);
    sensorIssues.forEach((s) => {
      detectedIssues.push({
        id: `sensor-${s.sensorId}`,
        subsystem: 'sensors',
        title: `Potential issue reported on ${s.name}`,
        severity: 'Moderate risk',
        possibleCauses: ['Screen protector interference, physical obstruction, or component wear'],
        recommendedSolutions: [`Re-run ${s.name} test cleanly and inspect for physical debris or moisture`],
        evidenceLabel: s.detail,
      });
    });
  }

  const totalPossibleSubsystems = 6;
  const supportedCoreCount = [
    telemetry.battery.supported,
    telemetry.storage.supported,
    telemetry.performance.supported,
    telemetry.memory.supported,
    telemetry.thermal.supported && telemetry.thermal.thermalState !== 'Unavailable',
    telemetry.network.supported,
  ].filter(Boolean).length;

  const dataCoveragePercent = Math.round((supportedCoreCount / totalPossibleSubsystems) * 100);

  let confidence: DiagnosticConfidence = 'Limited';
  if (dataCoveragePercent >= 75) confidence = 'High';
  else if (dataCoveragePercent >= 40) confidence = 'Moderate';

  // Insufficient data rule: require at least 2 supported core subsystems
  if (supportedCoreCount < 2 || weightedSubsystems.length === 0) {
    return {
      overallScore: null,
      category: 'Incomplete Assessment',
      dataCoveragePercent,
      confidence: 'Limited',
      measurementsUsed,
      unsupportedTests,
      detectedIssues,
      recommendations: [
        'Insufficient hardware telemetry is exposed in this environment for a complete score.',
        'Run interactive sensor checks in Live Sensors Lab or use the native mobile build for deeper battery & thermal readings.',
      ],
    };
  }

  const totalWeight = weightedSubsystems.reduce((sum, item) => sum + item.weight, 0);
  const overallScore = Math.round(
    weightedSubsystems.reduce((sum, item) => sum + item.score * item.weight, 0) / totalWeight,
  );

  // Add default preventive recommendations
  if (detectedIssues.length === 0) {
    recommendations.push('All measured indicators are within normal ranges. Run a deep scan weekly to track long-term baselines.');
  } else {
    detectedIssues.forEach((issue) => {
      if (issue.recommendedSolutions[0]) {
        recommendations.push(issue.recommendedSolutions[0]);
      }
    });
  }
  recommendations.push('Keep at least 15% storage free and avoid charging in high-heat environments.');

  return {
    overallScore,
    category: categorizeHealthScore(overallScore),
    dataCoveragePercent,
    confidence,
    measurementsUsed,
    unsupportedTests,
    detectedIssues: detectedIssues.slice(0, 8),
    recommendations: Array.from(new Set(recommendations)).slice(0, 5),
  };
}

export function buildScanReport(
  id: string,
  scanType: 'deep' | 'quick',
  telemetry: TelemetrySnapshot,
  sensors: SensorResultRecord[],
  thresholds: DiagnosticThresholds = DEFAULT_THRESHOLDS,
): ScanReport {
  const computed = calculateHealthScore(telemetry, sensors, thresholds);
  return {
    id,
    scanType,
    createdAt: telemetry.capturedAt,
    overallScore: computed.overallScore,
    category: computed.category,
    dataCoveragePercent: computed.dataCoveragePercent,
    confidence: computed.confidence,
    telemetry,
    detectedIssues: computed.detectedIssues,
    measurementsUsed: computed.measurementsUsed,
    unsupportedTests: computed.unsupportedTests,
    sensorSummary: sensors.filter((s) => s.status !== 'Not tested'),
    recommendations: computed.recommendations,
    isSimulated: false,
  };
}
