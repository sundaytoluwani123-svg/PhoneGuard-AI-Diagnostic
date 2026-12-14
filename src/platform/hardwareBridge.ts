import type {
  BatteryTelemetry,
  DeviceIdentity,
  MemoryTelemetry,
  NetworkTelemetry,
  PerformanceTelemetry,
  PlatformRuntime,
  StorageTelemetry,
  TelemetrySnapshot,
  ThermalTelemetry,
} from '../../packages/shared-types/index';

interface NativePluginBridge {
  getDeviceDiagnostics?: () => Promise<Partial<DeviceIdentity>>;
  getBatteryDiagnostics?: () => Promise<Partial<BatteryTelemetry>>;
  getStorageDiagnostics?: () => Promise<Partial<StorageTelemetry>>;
  getThermalDiagnostics?: () => Promise<Partial<ThermalTelemetry>>;
  triggerVibration?: (durationMs: number) => Promise<{ supported: boolean }>;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  dischargingTime: number;
  chargingTime: number;
}

function getNativeBridge(): NativePluginBridge | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
      Plugins?: { PhoneGuardHardware?: NativePluginBridge };
    };
  }).Capacitor;

  if (cap?.Plugins?.PhoneGuardHardware) {
    return cap.Plugins.PhoneGuardHardware;
  }
  return null;
}

export function detectPlatformRuntime(): PlatformRuntime {
  if (typeof window === 'undefined') return 'web';
  const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  const p = cap?.getPlatform?.();
  if (p === 'android') return 'android';
  if (p === 'ios') return 'ios';
  return 'web';
}

export function detectOperatingSystem(): { osName: string; osVersion: string; manufacturer: string; model: string } {
  if (typeof navigator === 'undefined') {
    return { osName: 'Unknown', osVersion: 'Unknown', manufacturer: 'Unknown', model: 'Browser Device' };
  }
  const ua = navigator.userAgent;

  if (/Android/i.test(ua)) {
    const verMatch = ua.match(/Android\s+([\d.]+)/i);
    const modelMatch = ua.match(/;\s*([^;)]+)\s*Build\//i);
    const model = modelMatch?.[1]?.trim() || 'Android Smartphone';
    let manufacturer = 'Android OEM';
    if (/SM-|Samsung/i.test(model) || /Samsung/i.test(ua)) manufacturer = 'Samsung';
    else if (/TECNO/i.test(model)) manufacturer = 'Tecno';
    else if (/Infinix/i.test(model)) manufacturer = 'Infinix';
    else if (/Redmi|M2\d|2\d{3}|Xiaomi|POCO/i.test(model)) manufacturer = 'Xiaomi';
    else if (/Pixel/i.test(model)) manufacturer = 'Google';

    return {
      osName: 'Android',
      osVersion: verMatch?.[1] ?? 'Unknown',
      manufacturer,
      model,
    };
  }

  if (/iPhone|iPad|iPod/i.test(ua)) {
    const verMatch = ua.match(/OS\s+([\d_]+)/i);
    const deviceType = /iPad/i.test(ua) ? 'iPad' : 'iPhone';
    return {
      osName: /iPad/i.test(ua) ? 'iPadOS' : 'iOS',
      osVersion: verMatch?.[1]?.replace(/_/g, '.') ?? 'Unknown',
      manufacturer: 'Apple',
      model: deviceType,
    };
  }

  if (/Mac OS X/i.test(ua)) {
    const verMatch = ua.match(/Mac OS X\s+([\d_]+)/i);
    return {
      osName: 'macOS',
      osVersion: verMatch?.[1]?.replace(/_/g, '.') ?? 'Desktop',
      manufacturer: 'Apple',
      model: 'Mac Desktop/Laptop',
    };
  }

  if (/Windows NT/i.test(ua)) {
    return {
      osName: 'Windows',
      osVersion: /Windows NT 10/i.test(ua) ? '10/11' : 'Desktop',
      manufacturer: 'PC Compatible',
      model: 'Windows Workstation',
    };
  }

  if (/Linux/i.test(ua)) {
    return {
      osName: 'Linux',
      osVersion: 'Desktop',
      manufacturer: 'Generic',
      model: 'Linux Host',
    };
  }

  return { osName: 'Web Platform', osVersion: 'Standard', manufacturer: 'Browser', model: 'Web Client' };
}

export async function getDeviceIdentity(appDeviceId: string): Promise<DeviceIdentity> {
  const bridge = getNativeBridge();
  const parsed = detectOperatingSystem();
  const platform = detectPlatformRuntime();
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  const base: DeviceIdentity = {
    appDeviceId,
    deviceName: `${parsed.manufacturer} ${parsed.model}`.trim(),
    manufacturer: parsed.manufacturer,
    model: parsed.model,
    osName: parsed.osName,
    osVersion: parsed.osVersion,
    platform,
    screenResolution:
      typeof window !== 'undefined'
        ? `${Math.round(window.screen.width * window.devicePixelRatio)} × ${Math.round(
            window.screen.height * window.devicePixelRatio,
          )} px`
        : 'Unavailable',
    pixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    logicalCores: typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : null,
    deviceMemoryGb:
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null
        : null,
    userAgentSummary: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : 'Node/SSR',
    isStandalonePwa: isStandalone,
  };

  if (bridge?.getDeviceDiagnostics) {
    try {
      const nativeInfo = await bridge.getDeviceDiagnostics();
      return { ...base, ...nativeInfo };
    } catch {
      return base;
    }
  }

  return base;
}

// Keep previous battery reading in memory to calculate session drain rate honestly
let lastBatterySample: { level: number; atMs: number; charging: boolean } | null = null;

export async function collectBatteryTelemetry(): Promise<BatteryTelemetry> {
  const bridge = getNativeBridge();
  if (bridge?.getBatteryDiagnostics) {
    try {
      const nativeBat = await bridge.getBatteryDiagnostics();
      return {
        supported: true,
        levelPercent: nativeBat.levelPercent ?? null,
        isCharging: nativeBat.isCharging ?? null,
        chargingSource: nativeBat.chargingSource ?? null,
        temperatureCelsius: nativeBat.temperatureCelsius ?? null,
        voltageMv: nativeBat.voltageMv ?? null,
        healthStatus: nativeBat.healthStatus ?? null,
        drainRatePerHour: nativeBat.drainRatePerHour ?? null,
        estimatedRemainingMinutes: nativeBat.estimatedRemainingMinutes ?? null,
        note: 'Measured via native device battery service.',
      };
    } catch {
      // Fallback to web Battery Status API
    }
  }

  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { getBattery?: () => Promise<BatteryManagerLike> }) : null;
  if (nav?.getBattery) {
    try {
      const bat = await nav.getBattery();
      const levelPercent = Math.round(bat.level * 100);
      const now = Date.now();
      let drainRatePerHour: number | null = null;

      if (lastBatterySample && !bat.charging && !lastBatterySample.charging) {
        const elapsedHours = (now - lastBatterySample.atMs) / (1000 * 60 * 60);
        const drop = lastBatterySample.level - levelPercent;
        if (elapsedHours >= 0.05 && drop >= 0) {
          drainRatePerHour = Number((drop / elapsedHours).toFixed(1));
        }
      }
      lastBatterySample = { level: levelPercent, atMs: now, charging: bat.charging };

      const remainingMinutes =
        !bat.charging && Number.isFinite(bat.dischargingTime) && bat.dischargingTime > 0
          ? Math.round(bat.dischargingTime / 60)
          : null;

      return {
        supported: true,
        levelPercent,
        isCharging: bat.charging,
        chargingSource: bat.charging ? 'Unknown' : 'Battery',
        temperatureCelsius: null,
        voltageMv: null,
        healthStatus: null,
        drainRatePerHour,
        estimatedRemainingMinutes: remainingMinutes,
        note: 'Web Battery API reports charge % and status. Temperature, voltage, and cell capacity require the native Android app.',
      };
    } catch {
      // Fall through to unsupported
    }
  }

  return {
    supported: false,
    levelPercent: null,
    isCharging: null,
    chargingSource: null,
    temperatureCelsius: null,
    voltageMv: null,
    healthStatus: null,
    drainRatePerHour: null,
    estimatedRemainingMinutes: null,
    note: 'Battery telemetry is restricted by this browser (e.g., Safari/iOS WebKit or Firefox). Use the native mobile app for battery hardware metrics.',
  };
}

export async function collectStorageTelemetry(): Promise<StorageTelemetry> {
  const bridge = getNativeBridge();
  if (bridge?.getStorageDiagnostics) {
    try {
      const nativeStorage = await bridge.getStorageDiagnostics();
      if (nativeStorage.totalBytes && nativeStorage.usedBytes !== undefined && nativeStorage.usedBytes !== null) {
        const pct = Number(((nativeStorage.usedBytes / nativeStorage.totalBytes) * 100).toFixed(1));
        return {
          supported: true,
          scope: 'device',
          totalBytes: nativeStorage.totalBytes,
          usedBytes: nativeStorage.usedBytes,
          availableBytes: nativeStorage.availableBytes ?? nativeStorage.totalBytes - nativeStorage.usedBytes,
          usedPercent: pct,
          note: 'Measured from device internal storage.',
        };
      }
    } catch {
      // Fallback to browser StorageManager
    }
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number' && est.quota > 0 && typeof est.usage === 'number') {
        const usedPercent = Number(((est.usage / est.quota) * 100).toFixed(1));
        return {
          supported: true,
          scope: 'browser-quota',
          totalBytes: est.quota,
          usedBytes: est.usage,
          availableBytes: Math.max(0, est.quota - est.usage),
          usedPercent,
          note: 'Browser Storage Quota (sandboxed origin storage estimate, separate from total phone storage).',
        };
      }
    } catch {
      // Fall through
    }
  }

  return {
    supported: false,
    scope: 'browser-quota',
    totalBytes: null,
    usedBytes: null,
    availableBytes: null,
    usedPercent: null,
    note: 'Storage estimate API unavailable on this platform.',
  };
}

export async function runPerformanceBenchmark(durationMs = 450): Promise<PerformanceTelemetry> {
  if (typeof window === 'undefined' || typeof performance === 'undefined') {
    return {
      supported: false,
      fps: null,
      frameJitterMs: null,
      benchmarkScore: null,
      responsivenessLabel: 'Unavailable',
      cpuLoadHint: 'Unavailable',
      note: 'Browser rendering loop unavailable.',
    };
  }

  const deltas: number[] = [];
  await new Promise<void>((resolve) => {
    const start = performance.now();
    let prev = start;
    const step = (now: number) => {
      deltas.push(now - prev);
      prev = now;
      if (now - start < durationMs) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  });

  // Skip the very first delta
  const valid = deltas.slice(1).filter((d) => d > 0 && d < 250);
  if (valid.length < 3) {
    return {
      supported: false,
      fps: null,
      frameJitterMs: null,
      benchmarkScore: null,
      responsivenessLabel: 'Unavailable',
      cpuLoadHint: 'Unavailable',
      note: 'Too few animation frames captured (tab may be backgrounded).',
    };
  }

  const avgDelta = valid.reduce((a, b) => a + b, 0) / valid.length;
  const fps = Math.min(120, Math.max(1, Math.round(1000 / avgDelta)));
  const variance = valid.reduce((acc, d) => acc + Math.pow(d - avgDelta, 2), 0) / valid.length;
  const frameJitterMs = Number(Math.sqrt(variance).toFixed(2));

  // Lightweight micro responsiveness check (non-stressful)
  const computeStart = performance.now();
  let checksum = 0;
  for (let i = 0; i < 60_000; i++) {
    checksum = (checksum + (i % 7)) & 0xffff;
  }
  const computeMs = performance.now() - computeStart + checksum * 0;

  const fpsRatio = Math.min(1, fps / 60);
  const jitterPenalty = Math.min(25, frameJitterMs * 1.4);
  const computePenalty = Math.min(20, Math.max(0, computeMs - 4) * 1.5);
  const benchmarkScore = Math.max(20, Math.min(100, Math.round(fpsRatio * 95 - jitterPenalty * 0.4 - computePenalty)));

  let responsivenessLabel: PerformanceTelemetry['responsivenessLabel'] = 'Smooth';
  if (fps < 28) responsivenessLabel = 'Sluggish';
  else if (fps < 48) responsivenessLabel = 'Moderate';

  let cpuLoadHint: PerformanceTelemetry['cpuLoadHint'] = 'Normal';
  if (computeMs > 18 || frameJitterMs > 12) cpuLoadHint = 'High';
  else if (computeMs > 9 || frameJitterMs > 6) cpuLoadHint = 'Elevated';

  return {
    supported: true,
    fps,
    frameJitterMs,
    benchmarkScore,
    responsivenessLabel,
    cpuLoadHint,
    note: 'Measures UI rendering cadence & responsiveness only; FPS alone never diagnoses CPU or motherboard hardware failure.',
  };
}

export function collectMemoryTelemetry(): MemoryTelemetry {
  if (typeof navigator === 'undefined') {
    return {
      supported: false,
      totalRamGb: null,
      jsHeapUsedMb: null,
      jsHeapLimitMb: null,
      memoryPressure: 'Unavailable',
      note: 'Memory telemetry unavailable.',
    };
  }

  const totalRamGb = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null;
  const perfMem = (performance as unknown as {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  }).memory;

  const jsHeapUsedMb = perfMem ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1)) : null;
  const jsHeapLimitMb = perfMem ? Number((perfMem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0)) : null;

  let memoryPressure: MemoryTelemetry['memoryPressure'] = 'Unavailable';
  if (perfMem && perfMem.jsHeapSizeLimit > 0) {
    const ratio = perfMem.usedJSHeapSize / perfMem.jsHeapSizeLimit;
    memoryPressure = ratio > 0.78 ? 'High' : ratio > 0.5 ? 'Moderate' : 'Low';
  } else if (totalRamGb !== null) {
    memoryPressure = totalRamGb <= 2 ? 'Moderate' : 'Low';
  }

  const supported = totalRamGb !== null || jsHeapUsedMb !== null;
  return {
    supported,
    totalRamGb,
    jsHeapUsedMb,
    jsHeapLimitMb,
    memoryPressure,
    note: supported
      ? 'Approximate RAM hint (navigator.deviceMemory) and browser JS heap usage.'
      : 'RAM and heap telemetry are not exposed by this browser.',
  };
}

export async function collectThermalTelemetry(batteryTempCelsius: number | null): Promise<ThermalTelemetry> {
  const bridge = getNativeBridge();
  if (bridge?.getThermalDiagnostics) {
    try {
      const nativeThermal = await bridge.getThermalDiagnostics();
      return {
        supported: true,
        thermalState: nativeThermal.thermalState ?? 'Nominal',
        batteryTempCelsius: nativeThermal.batteryTempCelsius ?? batteryTempCelsius,
        note: 'Measured via native OS thermal API.',
      };
    } catch {
      // Fallback below
    }
  }

  if (batteryTempCelsius !== null) {
    const state =
      batteryTempCelsius >= 45
        ? 'Critical'
        : batteryTempCelsius >= 41
        ? 'Serious'
        : batteryTempCelsius >= 37
        ? 'Fair'
        : 'Nominal';
    return {
      supported: true,
      thermalState: state,
      batteryTempCelsius,
      note: 'Derived from reported battery thermistor reading.',
    };
  }

  return {
    supported: false,
    thermalState: 'Unavailable',
    batteryTempCelsius: null,
    note: 'Direct hardware thermal sensors are restricted in web browsers; available in native Android/iOS builds.',
  };
}

export async function collectNetworkTelemetry(runConsentedSpeedTest = false): Promise<NetworkTelemetry> {
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const conn =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as {
          connection?: { type?: string; effectiveType?: string; downlink?: number; rtt?: number };
        }).connection
      : undefined;

  let connectionType: NetworkTelemetry['connectionType'] = 'unknown';
  if (!online) connectionType = 'offline';
  else if (conn?.type === 'wifi') connectionType = 'wifi';
  else if (conn?.type === 'cellular') connectionType = 'cellular';
  else if (conn?.type === 'ethernet') connectionType = 'ethernet';
  else if (conn?.effectiveType) connectionType = 'cellular';

  let latencyMs: number | null = typeof conn?.rtt === 'number' && conn.rtt > 0 ? conn.rtt : null;
  let downlinkMbps: number | null = typeof conn?.downlink === 'number' && conn.downlink > 0 ? conn.downlink : null;

  if (online) {
    try {
      const t0 = performance.now();
      const pingRes = await fetch('/api/network/ping', { cache: 'no-store' });
      if (pingRes.ok) {
        latencyMs = Math.max(1, Math.round(performance.now() - t0));
      }
    } catch {
      // Offline or unreachable server
    }

    if (runConsentedSpeedTest) {
      try {
        const s0 = performance.now();
        const speedRes = await fetch('/api/network/speed-payload', { cache: 'no-store' });
        if (speedRes.ok) {
          const buf = await speedRes.arrayBuffer();
          const elapsedSec = Math.max(0.01, (performance.now() - s0) / 1000);
          const megabits = (buf.byteLength * 8) / 1_000_000;
          downlinkMbps = Number((megabits / elapsedSec).toFixed(1));
        }
      } catch {
        // Keep previous downlink hint
      }
    }
  }

  let qualityLabel: NetworkTelemetry['qualityLabel'] = 'Good';
  if (!online) qualityLabel = 'Offline';
  else if (latencyMs !== null) {
    if (latencyMs <= 65) qualityLabel = 'Excellent';
    else if (latencyMs <= 150) qualityLabel = 'Good';
    else if (latencyMs <= 300) qualityLabel = 'Fair';
    else qualityLabel = 'Poor';
  }

  return {
    supported: true,
    online,
    connectionType,
    effectiveType: conn?.effectiveType ?? null,
    latencyMs,
    downlinkMbps,
    qualityLabel,
    note: online
      ? 'Slowdowns with high latency or low downlink indicate connectivity congestion rather than phone hardware failure.'
      : 'Device is offline. Hardware diagnostics remain fully functional locally.',
  };
}

export async function collectFullTelemetrySnapshot(runConsentedSpeedTest = false): Promise<TelemetrySnapshot> {
  const [battery, storage, performanceMetrics, network] = await Promise.all([
    collectBatteryTelemetry(),
    collectStorageTelemetry(),
    runPerformanceBenchmark(),
    collectNetworkTelemetry(runConsentedSpeedTest),
  ]);
  const memory = collectMemoryTelemetry();
  const thermal = await collectThermalTelemetry(battery.temperatureCelsius);

  return {
    capturedAt: new Date().toISOString(),
    battery,
    storage,
    performance: performanceMetrics,
    memory,
    thermal,
    network,
  };
}

export async function triggerDeviceVibration(pattern: number | number[] = [140, 70, 140]): Promise<boolean> {
  const bridge = getNativeBridge();
  if (bridge?.triggerVibration) {
    try {
      const res = await bridge.triggerVibration(Array.isArray(pattern) ? pattern[0] : pattern);
      return res.supported;
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    return navigator.vibrate(pattern);
  }
  return false;
}
