import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Info,
  Loader2,
  Printer,
  Share2,
  ShieldAlert,
  Wifi,
  X,
} from 'lucide-react';
import type { DiagnosticThresholds, ScanReport, SensorResultRecord } from '../../packages/shared-types/index';
import { buildScanReport } from '../../packages/diagnostic-engine/index';
import {
  collectBatteryTelemetry,
  collectMemoryTelemetry,
  collectNetworkTelemetry,
  collectStorageTelemetry,
  collectThermalTelemetry,
  runPerformanceBenchmark,
} from '../platform/hardwareBridge';
import { HealthScoreRing } from './HealthScoreRing';

interface DeepScanViewProps {
  mode: 'deep' | 'quick';
  sensors: SensorResultRecord[];
  thresholds: DiagnosticThresholds;
  onClose: () => void;
  onScanComplete: (report: ScanReport) => void;
}

interface StepProgress {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done';
  detail?: string;
}

export const DeepScanView: React.FC<DeepScanViewProps> = ({
  mode,
  sensors,
  thresholds,
  onClose,
  onScanComplete,
}) => {
  const [steps, setSteps] = useState<StepProgress[]>([
    { id: 'battery', label: 'Inspecting battery telemetry & charge state', status: 'pending' },
    { id: 'storage', label: 'Checking storage utilization & thresholds', status: 'pending' },
    { id: 'memory', label: 'Evaluating RAM hints & memory pressure', status: 'pending' },
    {
      id: 'performance',
      label: mode === 'deep' ? 'Running UI frame-rate & responsiveness benchmark' : 'Sampling UI frame rate',
      status: 'pending',
    },
    { id: 'thermal', label: 'Checking available thermal state indicators', status: 'pending' },
    { id: 'network', label: 'Probing network connectivity & latency', status: 'pending' },
  ]);
  const [progress, setProgress] = useState(0);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const markStep = (id: string, status: StepProgress['status'], detail?: string) => {
      if (cancelled) return;
      setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail } : s)));
    };

    async function runSequence() {
      markStep('battery', 'running');
      const battery = await collectBatteryTelemetry();
      markStep(
        'battery',
        'done',
        battery.supported ? `${battery.levelPercent ?? '--'}% (${battery.isCharging ? 'Charging' : 'On Battery'})` : 'Restricted by browser',
      );
      if (cancelled) return;
      setProgress(18);

      markStep('storage', 'running');
      const storage = await collectStorageTelemetry();
      markStep(
        'storage',
        'done',
        storage.supported && storage.usedPercent !== null
          ? `${storage.usedPercent}% (${storage.scope === 'browser-quota' ? 'Browser quota' : 'Device'})`
          : 'Unavailable',
      );
      if (cancelled) return;
      setProgress(35);

      markStep('memory', 'running');
      const memory = collectMemoryTelemetry();
      markStep(
        'memory',
        'done',
        memory.supported ? `Pressure: ${memory.memoryPressure}` : 'Unavailable',
      );
      if (cancelled) return;
      setProgress(52);

      markStep('performance', 'running');
      const performanceMetrics = await runPerformanceBenchmark(mode === 'deep' ? 650 : 300);
      markStep(
        'performance',
        'done',
        performanceMetrics.supported ? `${performanceMetrics.fps} FPS (${performanceMetrics.responsivenessLabel})` : 'Unavailable',
      );
      if (cancelled) return;
      setProgress(74);

      markStep('thermal', 'running');
      const thermal = await collectThermalTelemetry(battery.temperatureCelsius);
      markStep('thermal', 'done', thermal.supported ? thermal.thermalState : 'Restricted by OS/Browser');
      if (cancelled) return;
      setProgress(88);

      markStep('network', 'running');
      const network = await collectNetworkTelemetry(false);
      markStep(
        'network',
        'done',
        network.online ? `${network.connectionType} · ${network.latencyMs ?? '--'} ms` : 'Offline',
      );
      if (cancelled) return;
      setProgress(100);

      const snapshot = {
        capturedAt: new Date().toISOString(),
        battery,
        storage,
        performance: performanceMetrics,
        memory,
        thermal,
        network,
      };

      const generated = buildScanReport(
        `scan-${Date.now()}`,
        mode,
        snapshot,
        sensors,
        thresholds,
      );
      setReport(generated);
      onScanComplete(generated);
    }

    void runSequence();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleShare = async () => {
    if (!report) return;
    const summary = `PhoneGuard AI Diagnostic Report (${new Date(report.createdAt).toLocaleString()}): Health Score ${
      report.overallScore ?? 'Incomplete'
    } (${report.category}), Coverage ${report.dataCoveragePercent}%, Issues detected: ${report.detectedIssues.length}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'PhoneGuard Diagnostic Report', text: summary });
        setShareNote('Report shared.');
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
        setShareNote('Report summary copied to clipboard.');
      }
    } catch {
      setShareNote('Share cancelled.');
    }
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phoneguard-report-${report.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/85 backdrop-blur-md p-4 sm:p-6 flex items-start sm:items-center justify-center"
    >
      <div className="w-full max-w-3xl rounded-3xl pg-card p-5 sm:p-8 shadow-2xl my-auto">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1E2D42] pb-4">
          <div>
            <h2 id="scan-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
              {report
                ? `${mode === 'deep' ? 'Deep' : 'Quick'} Diagnostic Report`
                : `Running ${mode === 'deep' ? 'Deep' : 'Quick'} Diagnostic Scan`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              {report
                ? `Completed ${new Date(report.createdAt).toLocaleString()} · Confidence: ${report.confidence}`
                : 'Evaluating supported hardware and platform metrics only'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close diagnostic view"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!report ? (
          <div className="py-6 space-y-6">
            <div className="flex flex-col items-center">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="10" className="text-slate-200 dark:text-[#1E2D42]" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#00E5FF"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 52}
                    strokeDashoffset={2 * Math.PI * 52 * (1 - progress / 100)}
                    style={{ transition: 'stroke-dashoffset 250ms ease' }}
                  />
                </svg>
                <span className="absolute text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {progress}%
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-[#94A3B8]">
                {steps.find((s) => s.status === 'running')?.label ?? 'Finalizing report...'}
              </p>
            </div>

            <div className="space-y-2.5">
              {steps.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-100 dark:bg-[#090D16]/70 px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {step.status === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                    ) : step.status === 'running' ? (
                      <Loader2 className="w-4 h-4 text-[#38BDF8] animate-spin shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-400 dark:border-slate-600 shrink-0" />
                    )}
                    <span className="truncate text-slate-800 dark:text-slate-100">{step.label}</span>
                  </div>
                  {step.detail && (
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#94A3B8] shrink-0">
                      {step.detail}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="py-5 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
              <div className="flex justify-center">
                <HealthScoreRing
                  score={report.overallScore}
                  category={report.category}
                  coveragePercent={report.dataCoveragePercent}
                  confidence={report.confidence}
                  size={168}
                />
              </div>

              <div className="md:col-span-2 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <Cpu className="w-4 h-4 text-[#38BDF8]" />
                    <span>Rendering FPS</span>
                  </div>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white tabular-nums">
                    {report.telemetry.performance.fps !== null ? `${report.telemetry.performance.fps} FPS` : 'Unavailable'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <HardDrive className="w-4 h-4 text-[#38BDF8]" />
                    <span>{report.telemetry.storage.scope === 'browser-quota' ? 'Browser Quota' : 'Storage'}</span>
                  </div>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white tabular-nums">
                    {report.telemetry.storage.usedPercent !== null ? `${report.telemetry.storage.usedPercent}% used` : 'Unavailable'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <Wifi className="w-4 h-4 text-[#38BDF8]" />
                    <span>Network</span>
                  </div>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white tabular-nums">
                    {report.telemetry.network.online
                      ? `${report.telemetry.network.latencyMs ?? '--'} ms`
                      : 'Offline'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                    <ShieldAlert className="w-4 h-4 text-[#38BDF8]" />
                    <span>Potential Issues</span>
                  </div>
                  <div className="mt-1 font-bold text-slate-900 dark:text-white tabular-nums">
                    {report.detectedIssues.length} detected
                  </div>
                </div>
              </div>
            </div>

            {/* Detected Problems */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Detected Potential Problems</h3>
              {report.detectedIssues.length === 0 ? (
                <div className="mt-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>No abnormal thresholds were triggered across supported measurements.</span>
                </div>
              ) : (
                <div className="mt-2 space-y-3">
                  {report.detectedIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                          {issue.title}
                        </span>
                        <span className="text-xs font-semibold text-amber-700 dark:text-[#F59E0B]">{issue.severity}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#94A3B8]">Evidence: {issue.evidenceLabel}</p>
                      <p className="text-xs text-slate-700 dark:text-slate-200">
                        Possible causes: {issue.possibleCauses.join('; ')}.
                      </p>
                      <p className="text-xs font-medium text-sky-700 dark:text-[#38BDF8]">
                        Recommended: {issue.recommendedSolutions.join(' ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Measurements Used vs Unsupported */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 p-4">
                <h4 className="font-bold text-slate-900 dark:text-white mb-2">Measurements Used</h4>
                <ul className="space-y-1.5 text-slate-600 dark:text-[#94A3B8]">
                  {report.measurementsUsed.map((m) => (
                    <li key={m}>• {m}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 p-4">
                <h4 className="font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                  Unsupported / Restricted Tests
                </h4>
                {report.unsupportedTests.length === 0 ? (
                  <p className="text-slate-500 dark:text-[#94A3B8]">All core subsystems reported telemetry.</p>
                ) : (
                  <ul className="space-y-1.5 text-slate-600 dark:text-[#94A3B8]">
                    {report.unsupportedTests.map((u) => (
                      <li key={u}>• {u}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {shareNote && <p className="text-xs text-[#38BDF8]">{shareNote}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1E2D42] no-print">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Save JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#38BDF8] px-5 py-2.5 min-h-[44px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
