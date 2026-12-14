import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, ShieldCheck, Wrench } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandLogo } from './BrandLogo';

interface SplashAndOnboardingProps {
  onComplete: () => void;
  skipSplashImmediately?: boolean;
}

const SLIDES = [
  {
    title: "Understand your smartphone's health",
    description:
      'PhoneGuard inspects supported battery, storage, memory, rendering speed, and network telemetry locally — without forcing sign-ups or subscriptions.',
    icon: Activity,
    permissionNote:
      'Basic device checks run directly using standard browser and OS telemetry without invasive permissions.',
  },
  {
    title: 'Identify potential problems early',
    description:
      'Compare historical scan sessions to catch unusual battery drain, creeping storage pressure, or sustained performance drops before they disrupt your day.',
    icon: AlertTriangle,
    permissionNote:
      'Live hardware lab tests (Camera, Microphone, Motion Sensors) request permission only when you start each specific test.',
  },
  {
    title: 'Receive intelligent repair recommendations',
    description:
      'Get practical hardware vs. software triage steps, safety-first warnings for overheating or liquid exposure, and exportable diagnostic reports.',
    icon: Wrench,
    permissionNote:
      'All diagnostic reports stay private on your device unless you choose to export, share, or enable optional cloud backup.',
  },
];

export const SplashAndOnboarding: React.FC<SplashAndOnboardingProps> = ({
  onComplete,
  skipSplashImmediately = false,
}) => {
  const [phase, setPhase] = useState<'splash' | 'onboarding'>(skipSplashImmediately ? 'onboarding' : 'splash');
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (phase !== 'splash') return;
    const timer = window.setTimeout(() => setPhase('onboarding'), 1400);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === 'splash') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#090D16] text-white px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col items-center text-center"
        >
          <BrandLogo size={84} showText={false} />
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-white">PhoneGuard</h1>
          <p className="mt-1 text-sm font-semibold text-[#38BDF8]">AI Diagnostic</p>
          <p className="mt-4 text-sm text-[#94A3B8]">Predict. Diagnose. Prevent.</p>
          <button
            type="button"
            onClick={() => setPhase('onboarding')}
            className="mt-8 text-xs font-medium text-[#38BDF8] hover:underline min-h-[44px] px-4"
          >
            Continue
          </button>
        </motion.div>
      </div>
    );
  }

  const current = SLIDES[slideIndex];
  const Icon = current.icon;
  const isLast = slideIndex === SLIDES.length - 1;

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090D16] px-4 py-8">
      <div className="w-full max-w-xl rounded-3xl pg-card p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo size={34} />
          <button
            type="button"
            onClick={onComplete}
            className="text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white min-h-[44px] px-3 cursor-pointer"
          >
            Skip
          </button>
        </div>

        <motion.div
          key={slideIndex}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-8"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center text-[#38BDF8]">
            <Icon className="w-7 h-7" />
          </div>

          <p className="mt-5 text-xs font-medium text-[#38BDF8]">
            Step {slideIndex + 1} of {SLIDES.length}
          </p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {current.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-[#94A3B8]">{current.description}</p>

          <div className="mt-6 rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 border border-slate-200 dark:border-[#1E2D42] p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-slate-600 dark:text-[#94A3B8]">
              <strong className="block text-slate-900 dark:text-white mb-0.5">Privacy & Permissions</strong>
              {current.permissionNote}
            </div>
          </div>
        </motion.div>

        <div className="mt-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2" aria-label="Onboarding progress">
            {SLIDES.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => setSlideIndex(idx)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  idx === slideIndex
                    ? 'w-7 bg-[#38BDF8]'
                    : 'w-2.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          {isLast ? (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-6 py-3 min-h-[44px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Get Started</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSlideIndex((i) => Math.min(SLIDES.length - 1, i + 1))}
              className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-6 py-3 min-h-[44px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
