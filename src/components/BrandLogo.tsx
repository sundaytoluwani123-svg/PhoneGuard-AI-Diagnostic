import React from 'react';

interface BrandLogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 36,
  showText = true,
  subtitle = 'AI Diagnostic',
}) => {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M32 6L11 15V31C11 44.5 19.9 56.2 32 59.5C44.1 56.2 53 44.5 53 31V15L32 6Z"
          className="fill-slate-900 dark:fill-[#131D2B]"
          stroke="#00E5FF"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <rect
          x="23.5"
          y="19"
          width="17"
          height="26"
          rx="3"
          className="fill-slate-950 dark:fill-[#090D16]"
          stroke="#38BDF8"
          strokeWidth="2.2"
        />
        <rect x="29" y="21.5" width="6" height="1.4" rx="0.7" fill="#38BDF8" />
        <path
          d="M27.5 32.5L30.5 35.5L36.5 29"
          stroke="#22C55E"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <div className="leading-tight">
          <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            PhoneGuard
          </div>
          {subtitle && (
            <div className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
