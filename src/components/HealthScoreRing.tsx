import React from 'react';
import type { DiagnosticConfidence, HealthCategory } from '../../packages/shared-types/index';

interface HealthScoreRingProps {
  score: number | null;
  category: HealthCategory;
  coveragePercent: number;
  confidence: DiagnosticConfidence;
  size?: number;
}

export const HealthScoreRing: React.FC<HealthScoreRingProps> = ({
  score,
  category,
  coveragePercent,
  confidence,
  size = 188,
}) => {
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const offset = circumference - (pct / 100) * circumference;

  let strokeColor = '#38BDF8';
  let statusTextColor = 'text-[#22C55E]';

  if (score === null) {
    strokeColor = '#64748B';
    statusTextColor = 'text-slate-500 dark:text-[#94A3B8]';
  } else if (score >= 90) {
    strokeColor = '#00E5FF';
    statusTextColor = 'text-[#22C55E]';
  } else if (score >= 75) {
    strokeColor = '#38BDF8';
    statusTextColor = 'text-[#22C55E]';
  } else if (score >= 50) {
    strokeColor = '#F59E0B';
    statusTextColor = 'text-[#F59E0B]';
  } else {
    strokeColor = '#EF4444';
    statusTextColor = 'text-[#EF4444]';
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-label={`Device Health Score ${score ?? 'Incomplete'}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200 dark:text-[#1E2D42]"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">Health Score</span>
          <span className="mt-0.5 text-4xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {score !== null ? `${score}%` : '--'}
          </span>
          <span className={`mt-1 text-xs font-semibold ${statusTextColor}`}>{category}</span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
        <span>Coverage: {coveragePercent}%</span>
        <span aria-hidden="true">·</span>
        <span>Confidence: {confidence}</span>
      </div>
    </div>
  );
};
