import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Printer,
  Share2,
  Trash2,
} from 'lucide-react';
import type { ScanReport } from '../../packages/shared-types/index';

interface HistoryViewProps {
  scans: ScanReport[];
  onDeleteScan: (id: string) => void;
  onClearAll: () => void;
  onRunNewScan: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  scans,
  onDeleteScan,
  onClearAll,
  onRunNewScan,
}) => {
  const [period, setPeriod] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [selectedScan, setSelectedScan] = useState<ScanReport | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filteredScans = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    return scans.filter((s) => {
      if (period === 'all') return true;
      const age = now - new Date(s.createdAt).getTime();
      if (period === 'daily') return age <= dayMs;
      if (period === 'weekly') return age <= 7 * dayMs;
      return age <= 30 * dayMs;
    });
  }, [scans, period]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const comparedScans = useMemo(() => {
    if (compareIds.length !== 2) return null;
    const first = scans.find((s) => s.id === compareIds[0]);
    const second = scans.find((s) => s.id === compareIds[1]);
    return first && second ? [first, second] : null;
  }, [compareIds, scans]);

  const exportCsv = () => {
    const headers = [
      'Scan ID',
      'Date',
      'Type',
      'Health Score',
      'Category',
      'Coverage %',
      'Battery %',
      'Storage Used %',
      'FPS',
      'Network Latency ms',
      'Issues Count',
    ];
    const rows = filteredScans.map((s) => [
      s.id,
      s.createdAt,
      s.scanType,
      s.overallScore ?? 'Incomplete',
      s.category,
      s.dataCoveragePercent,
      s.telemetry.battery.levelPercent ?? 'N/A',
      s.telemetry.storage.usedPercent ?? 'N/A',
      s.telemetry.performance.fps ?? 'N/A',
      s.telemetry.network.latencyMs ?? 'N/A',
      s.detectedIssues.length,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phoneguard-scan-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareSummary = async (scan: ScanReport) => {
    const text = `PhoneGuard Diagnostic (${new Date(scan.createdAt).toLocaleString()}): Score ${
      scan.overallScore ?? 'Incomplete'
    }% (${scan.category}), FPS: ${scan.telemetry.performance.fps ?? 'N/A'}, Issues: ${scan.detectedIssues.length}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'PhoneGuard Scan Report', text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Cancelled
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Scan History
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#94A3B8]">
            Stored privately on your device. Compare sessions, export CSV, or print diagnostic reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={filteredScans.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#131D2B] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#38BDF8] disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#38BDF8]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={filteredScans.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#131D2B] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#38BDF8] disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#38BDF8]" />
            <span>Print PDF</span>
          </button>
          {scans.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-[#EF4444] hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-200/80 dark:bg-[#131D2B] p-1">
          {(['all', 'daily', 'weekly', 'monthly'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setPeriod(tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer min-h-[36px] ${
                period === tab
                  ? 'bg-[#38BDF8] text-[#090D16]'
                  : 'text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All Scans' : tab}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
          Select any 2 scans to compare side-by-side ({compareIds.length}/2 selected)
        </span>
      </div>

      {/* Side-by-Side Comparison Card */}
      {comparedScans && (
        <section className="rounded-3xl pg-card p-5 space-y-3 border border-[#38BDF8]/40">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#38BDF8]" />
              Scan Comparison
            </h2>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-semibold text-slate-500 hover:text-white cursor-pointer"
            >
              Clear Comparison
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E2D42] text-slate-500 dark:text-[#94A3B8]">
                  <th className="py-2 pr-4">Metric</th>
                  <th className="py-2 pr-4">{new Date(comparedScans[0].createdAt).toLocaleString()}</th>
                  <th className="py-2">{new Date(comparedScans[1].createdAt).toLocaleString()}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E2D42] tabular-nums">
                <tr>
                  <td className="py-2 pr-4 font-medium">Health Score</td>
                  <td className="py-2 pr-4">{comparedScans[0].overallScore ?? 'Incomplete'}%</td>
                  <td className="py-2">{comparedScans[1].overallScore ?? 'Incomplete'}%</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Battery Charge</td>
                  <td className="py-2 pr-4">{comparedScans[0].telemetry.battery.levelPercent ?? 'N/A'}%</td>
                  <td className="py-2">{comparedScans[1].telemetry.battery.levelPercent ?? 'N/A'}%</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Storage Used</td>
                  <td className="py-2 pr-4">{comparedScans[0].telemetry.storage.usedPercent ?? 'N/A'}%</td>
                  <td className="py-2">{comparedScans[1].telemetry.storage.usedPercent ?? 'N/A'}%</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Render FPS</td>
                  <td className="py-2 pr-4">{comparedScans[0].telemetry.performance.fps ?? 'N/A'} FPS</td>
                  <td className="py-2">{comparedScans[1].telemetry.performance.fps ?? 'N/A'} FPS</td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-medium">Issues Flagged</td>
                  <td className="py-2 pr-4">{comparedScans[0].detectedIssues.length}</td>
                  <td className="py-2">{comparedScans[1].detectedIssues.length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Scan List */}
      {filteredScans.length === 0 ? (
        <div className="rounded-3xl pg-card p-10 text-center space-y-3">
          <p className="text-base font-bold text-slate-900 dark:text-white">No diagnostic scans in this range</p>
          <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
            Run a Deep Scan or Quick Scan to record battery, storage, performance, and network readings.
          </p>
          <button
            type="button"
            onClick={onRunNewScan}
            className="mt-2 rounded-xl bg-[#38BDF8] px-5 py-2.5 min-h-[44px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] cursor-pointer"
          >
            Run Diagnostic Scan
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredScans.map((scan) => {
            const isComparing = compareIds.includes(scan.id);
            const isExpanded = selectedScan?.id === scan.id;
            const ringColor =
              scan.overallScore === null
                ? '#64748B'
                : scan.overallScore >= 75
                ? '#00E5FF'
                : scan.overallScore >= 50
                ? '#F59E0B'
                : '#EF4444';

            return (
              <div key={scan.id} className="rounded-2xl pg-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-xs tabular-nums shrink-0 border-[3px]"
                      style={{ borderColor: ringColor }}
                    >
                      {scan.overallScore !== null ? `${scan.overallScore}%` : '--'}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {new Date(scan.createdAt).toLocaleString()}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#94A3B8] flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#22C55E]">{scan.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{scan.scanType} scan</span>
                        <span aria-hidden="true">·</span>
                        <span>{scan.detectedIssues.length} warnings</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => toggleCompare(scan.id)}
                      className={`rounded-lg px-3 py-1.5 min-h-[36px] text-xs font-semibold border cursor-pointer ${
                        isComparing
                          ? 'bg-[#38BDF8] text-[#090D16] border-[#38BDF8]'
                          : 'border-slate-300 dark:border-[#1E2D42] text-slate-600 dark:text-[#94A3B8]'
                      }`}
                    >
                      {isComparing ? 'Selected' : 'Compare'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Share scan ${scan.id}`}
                      onClick={() => shareSummary(scan)}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#38BDF8] min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete scan ${scan.id}`}
                      onClick={() => onDeleteScan(scan.id)}
                      className="p-2 rounded-lg text-slate-500 hover:text-[#EF4444] min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Toggle details for scan ${scan.id}`}
                      onClick={() => setSelectedScan(isExpanded ? null : scan)}
                      className="p-2 rounded-lg text-slate-500 hover:text-white min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-200 dark:border-[#1E2D42] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white mb-1.5">Measurements Used</h4>
                      <ul className="space-y-1 text-slate-600 dark:text-[#94A3B8]">
                        {scan.measurementsUsed.map((m) => (
                          <li key={m}>• {m}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white mb-1.5">Recommendations</h4>
                      <ul className="space-y-1 text-slate-600 dark:text-[#94A3B8]">
                        {scan.recommendations.map((r) => (
                          <li key={r}>• {r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
