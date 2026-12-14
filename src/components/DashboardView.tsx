import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  ChevronRight,
  Cpu,
  Gauge,
  HardDrive,
  MemoryStick,
  Play,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Thermometer,
  Wifi,
  Zap,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type {
  DeviceIdentity,
  PredictiveWarning,
  ScanReport,
  TelemetrySnapshot,
} from '../../packages/shared-types/index';
import { calculateHealthScore } from '../../packages/diagnostic-engine/index';
import { HealthScoreRing } from './HealthScoreRing';

interface DashboardViewProps {
  device: DeviceIdentity | null;
  liveTelemetry: TelemetrySnapshot | null;
  latestScan: ScanReport | null;
  scanHistory: ScanReport[];
  warnings: PredictiveWarning[];
  unreadNotifications: number;
  demoSimulationEnabled: boolean;
  isOnline: boolean;
  onRunDeepScan: () => void;
  onRunQuickScan: () => void;
  onRunNetworkSpeedTest: () => Promise<void>;
  onOpenNotifications: () => void;
  onOpenDeviceInfo: () => void;
  onNavigate: (tab: 'sensors' | 'advice' | 'history' | 'settings') => void;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return 'Unavailable';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  device,
  liveTelemetry,
  latestScan,
  scanHistory,
  warnings,
  unreadNotifications,
  demoSimulationEnabled,
  isOnline,
  onRunDeepScan,
  onRunQuickScan,
  onRunNetworkSpeedTest,
  onOpenNotifications,
  onOpenDeviceInfo,
  onNavigate,
}) => {
  const [selectedSubsystem, setSelectedSubsystem] = useState<string | null>(null);
  const [speedTesting, setSpeedTesting] = useState(false);
  const [speedConsentOpen, setSpeedConsentOpen] = useState(false);

  const activeTelemetry = latestScan?.telemetry ?? liveTelemetry;
  const computed = useMemo(() => {
    if (latestScan) {
      return {
        overallScore: latestScan.overallScore,
        category: latestScan.category,
        dataCoveragePercent: latestScan.dataCoveragePercent,
        confidence: latestScan.confidence,
      };
    }
    if (!activeTelemetry) {
      return {
        overallScore: null,
        category: 'Incomplete Assessment' as const,
        dataCoveragePercent: 0,
        confidence: 'Limited' as const,
      };
    }
    return calculateHealthScore(activeTelemetry, []);
  }, [latestScan, activeTelemetry]);

  const trendData = useMemo(() => {
    if (demoSimulationEnabled) {
      return [
        { day: 'Thu', score: 91, simulated: true },
        { day: 'Fri', score: 90, simulated: true },
        { day: 'Sat', score: 88, simulated: true },
        { day: 'Sun', score: 86, simulated: true },
        { day: 'Mon', score: 84, simulated: true },
        { day: 'Tue', score: 85, simulated: true },
        { day: 'Today', score: 74, simulated: true },
      ];
    }

    const genuine = scanHistory
      .filter((s) => !s.isSimulated && s.overallScore !== null)
      .slice(0, 7)
      .reverse();

    return genuine.map((s, idx) => ({
      day:
        idx === genuine.length - 1
          ? 'Latest'
          : new Date(s.createdAt).toLocaleDateString(undefined, { weekday: 'short' }),
      score: s.overallScore ?? 0,
      simulated: false,
    }));
  }, [scanHistory, demoSimulationEnabled]);

  const topWarning = warnings[0] ?? null;

  const handleSpeedTestConfirmed = async () => {
    setSpeedConsentOpen(false);
    setSpeedTesting(true);
    try {
      await onRunNetworkSpeedTest();
    } finally {
      setSpeedTesting(false);
    }
  };

  const telemetryCards = [
    {
      id: 'battery',
      label: 'Battery',
      icon: BatteryCharging,
      value:
        activeTelemetry?.battery.supported && activeTelemetry.battery.levelPercent !== null
          ? `${activeTelemetry.battery.levelPercent}%`
          : 'Restricted',
      status: activeTelemetry?.battery.supported
        ? activeTelemetry.battery.isCharging
          ? 'Charging'
          : 'On Battery'
        : 'Web Restricted',
      statusTone: activeTelemetry?.battery.supported ? 'text-[#22C55E]' : 'text-slate-400',
      detail: activeTelemetry?.battery.note ?? 'Checking battery service...',
    },
    {
      id: 'storage',
      label: activeTelemetry?.storage.scope === 'browser-quota' ? 'Browser Quota' : 'Storage',
      icon: HardDrive,
      value:
        activeTelemetry?.storage.supported && activeTelemetry.storage.usedPercent !== null
          ? `${activeTelemetry.storage.usedPercent}%`
          : 'Unavailable',
      status:
        activeTelemetry?.storage.usedPercent !== null && activeTelemetry?.storage.usedPercent !== undefined
          ? activeTelemetry.storage.usedPercent >= 95
            ? 'Critical'
            : activeTelemetry.storage.usedPercent >= 85
            ? 'High'
            : 'Used'
          : 'Unavailable',
      statusTone:
        activeTelemetry?.storage.usedPercent !== null && activeTelemetry?.storage.usedPercent !== undefined
          ? activeTelemetry.storage.usedPercent >= 85
            ? 'text-[#F59E0B]'
            : 'text-[#38BDF8]'
          : 'text-slate-400',
      detail: activeTelemetry?.storage.supported
        ? `${formatBytes(activeTelemetry.storage.usedBytes)} used of ${formatBytes(activeTelemetry.storage.totalBytes)}. ${activeTelemetry.storage.note}`
        : 'Storage estimate unavailable.',
    },
    {
      id: 'performance',
      label: 'Performance',
      icon: Cpu,
      value:
        activeTelemetry?.performance.supported && activeTelemetry.performance.fps !== null
          ? `${activeTelemetry.performance.fps} FPS`
          : 'Unavailable',
      status: activeTelemetry?.performance.responsivenessLabel ?? 'Pending',
      statusTone:
        activeTelemetry?.performance.responsivenessLabel === 'Sluggish'
          ? 'text-[#F59E0B]'
          : 'text-[#22C55E]',
      detail: activeTelemetry?.performance.note ?? 'Run scan to benchmark frame rate.',
    },
    {
      id: 'temperature',
      label: 'Temperature',
      icon: Thermometer,
      value:
        activeTelemetry?.thermal.batteryTempCelsius !== null && activeTelemetry?.thermal.batteryTempCelsius !== undefined
          ? `${activeTelemetry.thermal.batteryTempCelsius.toFixed(1)}°C`
          : activeTelemetry?.thermal.thermalState ?? 'Unavailable',
      status:
        activeTelemetry?.thermal.thermalState === 'Unavailable'
          ? 'OS Restricted'
          : activeTelemetry?.thermal.thermalState ?? 'Unavailable',
      statusTone:
        activeTelemetry?.thermal.thermalState === 'Critical' || activeTelemetry?.thermal.thermalState === 'Serious'
          ? 'text-[#EF4444]'
          : activeTelemetry?.thermal.thermalState === 'Unavailable'
          ? 'text-slate-400'
          : 'text-[#22C55E]',
      detail: activeTelemetry?.thermal.note ?? 'Thermal state restricted by browser sandbox.',
    },
    {
      id: 'network',
      label: 'Network',
      icon: Wifi,
      value: activeTelemetry?.network.online
        ? activeTelemetry.network.latencyMs !== null
          ? `${activeTelemetry.network.latencyMs} ms`
          : 'Online'
        : 'Offline',
      status: activeTelemetry?.network.online
        ? `${activeTelemetry.network.effectiveType?.toUpperCase() || activeTelemetry.network.connectionType} · ${
            activeTelemetry.network.qualityLabel
          }`
        : 'Offline',
      statusTone: activeTelemetry?.network.online ? 'text-[#22C55E]' : 'text-[#F59E0B]',
      detail: activeTelemetry?.network.note ?? 'Network diagnostics ready.',
    },
    {
      id: 'memory',
      label: 'Memory',
      icon: MemoryStick,
      value:
        activeTelemetry?.memory.totalRamGb !== null && activeTelemetry?.memory.totalRamGb !== undefined
          ? `${activeTelemetry.memory.totalRamGb} GB`
          : activeTelemetry?.memory.jsHeapUsedMb !== null && activeTelemetry?.memory.jsHeapUsedMb !== undefined
          ? `${activeTelemetry.memory.jsHeapUsedMb} MB`
          : 'Unavailable',
      status:
        activeTelemetry?.memory.memoryPressure !== 'Unavailable'
          ? `${activeTelemetry?.memory.memoryPressure ?? 'Low'} Pressure`
          : 'Restricted',
      statusTone:
        activeTelemetry?.memory.memoryPressure === 'High' ? 'text-[#F59E0B]' : 'text-[#38BDF8]',
      detail: activeTelemetry?.memory.note ?? 'Memory metrics depend on browser permissions.',
    },
  ];

  const activeCardDetail = telemetryCards.find((c) => c.id === selectedSubsystem);

  return (
    <div className="space-y-6">
      {/* Header Device Context Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Device Health Overview
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-500 dark:text-[#94A3B8]">
            <span>{device ? device.deviceName : 'Detecting device...'}</span>
            <span aria-hidden="true">·</span>
            <span>{device ? `${device.osName} ${device.osVersion}` : 'OS Unknown'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Last scan: {latestScan ? new Date(latestScan.createdAt).toLocaleString() : 'Live baseline'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenDeviceInfo}
            aria-label="Open My Device hardware details"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1E2D42] bg-white dark:bg-[#131D2B] px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#38BDF8]/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4 text-[#38BDF8]" />
            <span>My Device</span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={`Open notifications (${unreadNotifications} unread)`}
            className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#1E2D42] bg-white dark:bg-[#131D2B] min-h-[44px] min-w-[44px] text-slate-700 dark:text-slate-200 hover:border-[#38BDF8]/50 transition-colors cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifications}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Early Warning Banner */}
      {topWarning && (
        <div
          className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            topWarning.riskLevel === 'Critical' || topWarning.riskLevel === 'High risk'
              ? 'bg-red-500/10 border-red-500/35 text-red-950 dark:text-red-100'
              : 'bg-amber-500/10 border-amber-500/35 text-amber-950 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                topWarning.riskLevel === 'Critical' || topWarning.riskLevel === 'High risk'
                  ? 'bg-[#EF4444]/20 text-[#EF4444]'
                  : 'bg-[#F59E0B]/20 text-[#F59E0B]'
              }`}
            >
              {topWarning.riskLevel === 'Critical' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold">{topWarning.title}</h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium opacity-85">
                <span>{topWarning.riskLevel}</span>
                {topWarning.isSimulated && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Simulated Demo Data</span>
                  </>
                )}
              </div>
              <p className="mt-1 text-xs sm:text-sm opacity-90">{topWarning.description}</p>
              <p className="mt-1 text-[11px] opacity-75">{topWarning.disclaimer}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRunDeepScan}
            className={`rounded-xl px-4 py-2.5 min-h-[44px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              topWarning.riskLevel === 'Critical'
                ? 'bg-[#EF4444] text-white hover:bg-red-600'
                : 'bg-[#F59E0B] text-[#090D16] hover:bg-amber-400'
            }`}
          >
            Run Deep Scan
          </button>
        </div>
      )}

      {/* Main Hero Grid: Score Ring + Actions & 7-Day Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-5 rounded-3xl pg-card p-6 flex flex-col items-center justify-between text-center">
          <HealthScoreRing
            score={computed.overallScore}
            category={computed.category}
            coveragePercent={computed.dataCoveragePercent}
            confidence={computed.confidence}
          />

          <p className="mt-3 text-xs text-slate-500 dark:text-[#94A3B8] max-w-xs">
            Score computed strictly from supported platform sensors. Unsupported subsystems are excluded rather than
            guessed.
          </p>

          <div className="mt-5 w-full grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onRunDeepScan}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-3 min-h-[48px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Run Deep Scan</span>
            </button>
            <button
              type="button"
              onClick={onRunQuickScan}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-slate-100 dark:bg-[#090D16]/60 px-4 py-3 min-h-[48px] text-sm font-semibold text-slate-800 dark:text-white hover:border-[#38BDF8]/50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-4 h-4 text-[#38BDF8]" />
              <span>Quick Scan</span>
            </button>
          </div>
        </section>

        {/* 7-Day Health Trend Chart */}
        <section className="lg:col-span-7 rounded-3xl pg-card p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">7-Day Health Trend</h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                {demoSimulationEnabled
                  ? 'Demo Simulation active — isolated preview trend'
                  : 'Genuine local diagnostic scan scores over time'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] hover:underline min-h-[44px] px-2 cursor-pointer"
            >
              <span>View History</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 h-56 w-full">
            {trendData.length === 0 ? (
              <div className="h-full rounded-2xl border border-dashed border-slate-300 dark:border-[#1E2D42] flex flex-col items-center justify-center text-center p-4">
                <Gauge className="w-7 h-7 text-[#38BDF8] mb-2" />
                <p className="text-sm font-semibold text-slate-800 dark:text-white">No saved scans yet</p>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 max-w-sm">
                  Run your first Deep Scan or Quick Scan to establish your device&apos;s baseline health trend.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="pgCyanBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00E5FF" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.3} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="day"
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#090D16',
                      border: '1px solid rgba(56,189,248,0.3)',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${String(value)}%`, 'Health Score']}
                  />
                  <Bar dataKey="score" radius={[8, 8, 4, 4]} maxBarSize={44}>
                    {trendData.map((entry, idx) => (
                      <Cell
                        key={`${entry.day}-${idx}`}
                        fill={entry.score < 75 ? '#F59E0B' : 'url(#pgCyanBar)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
            <span>Baseline checks compare recent battery, storage &amp; FPS readings.</span>
            <button
              type="button"
              onClick={() => onNavigate('sensors')}
              className="font-semibold text-[#38BDF8] hover:underline cursor-pointer"
            >
              Open Live Sensors Lab
            </button>
          </div>
        </section>
      </div>

      {/* Hardware Telemetry Cards */}
      <section aria-labelledby="telemetry-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="telemetry-heading" className="text-base font-bold text-slate-900 dark:text-white">
            Hardware Telemetry
          </h2>
          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Tap any card for measurement details
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {telemetryCards.map((card) => {
            const Icon = card.icon;
            const isSelected = selectedSubsystem === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedSubsystem(isSelected ? null : card.id)}
                className={`text-left rounded-2xl pg-card p-4 transition-colors cursor-pointer min-h-[96px] ${
                  isSelected ? 'ring-2 ring-[#38BDF8]' : 'hover:border-[#38BDF8]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#38BDF8]/12 flex items-center justify-center text-[#38BDF8] shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-500 dark:text-[#94A3B8] truncate">
                        {card.label}
                      </div>
                      <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white truncate">
                        {card.value}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-xs font-semibold ${card.statusTone}`}>{card.status}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Subsystem Detail Drawer */}
        {activeCardDetail && (
          <div className="mt-4 rounded-2xl pg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeCardDetail.label} Measurement Notes
              </h3>
              <button
                type="button"
                onClick={() => setSelectedSubsystem(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-[#94A3B8]">{activeCardDetail.detail}</p>

            {activeCardDetail.id === 'network' && (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!isOnline || speedTesting}
                  onClick={() => setSpeedConsentOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2 min-h-[44px] text-xs font-bold text-[#090D16] hover:bg-[#00E5FF] disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{speedTesting ? 'Running Speed Test...' : 'Run Download Speed Test (512 KB)'}</span>
                </button>
                {activeTelemetry?.network.downlinkMbps !== null &&
                  activeTelemetry?.network.downlinkMbps !== undefined && (
                    <span className="text-xs font-mono tabular-nums text-[#22C55E]">
                      Measured downlink: {activeTelemetry.network.downlinkMbps} Mbps
                    </span>
                  )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Consented Speed Test Confirmation Dialog */}
      {speedConsentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-2xl pg-card p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Network Speed Test Consent</h3>
            <p className="text-sm text-slate-600 dark:text-[#94A3B8]">
              Running the download speed test fetches a 512 KB diagnostic payload to measure real throughput on your
              current Wi-Fi or mobile data plan. Proceed?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSpeedConsentOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSpeedTestConfirmed}
                className="rounded-xl bg-[#38BDF8] px-4 py-2 min-h-[44px] text-xs font-bold text-[#090D16] cursor-pointer"
              >
                Start Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
