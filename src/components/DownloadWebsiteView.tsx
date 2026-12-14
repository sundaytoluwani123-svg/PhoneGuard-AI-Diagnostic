import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Download,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { detectOperatingSystem } from '../platform/hardwareBridge';

interface ReleasePackage {
  id: string;
  label: string;
  status: 'available' | 'coming_soon';
  minOs: string;
  sizeLabel: string;
  sha256: string | null;
  note: string;
}

interface ReleasesPayload {
  currentVersion: string;
  releaseDate: string;
  releaseNotes: string[];
  packages: ReleasePackage[];
}

interface DownloadWebsiteViewProps {
  onOpenWebApp: () => void;
}

export const DownloadWebsiteView: React.FC<DownloadWebsiteViewProps> = ({ onOpenWebApp }) => {
  const [releases, setReleases] = useState<ReleasesPayload | null>(null);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const osInfo = detectOperatingSystem();

  useEffect(() => {
    fetch('/api/releases')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setReleases(data);
      })
      .catch(() => {
        // Offline fallback metadata
      });
  }, []);

  const recommendedPlatformText =
    osInfo.osName === 'Android'
      ? 'Recommended for your Android smartphone: Install the Progressive Web App now (or compile the signed APK from /android).'
      : osInfo.osName === 'iOS' || osInfo.osName === 'iPadOS'
      ? 'Recommended for your iPhone/iPad: Add PhoneGuard to your Home Screen via Safari.'
      : 'Recommended for your browser: Launch the Web App immediately or install as a desktop PWA.';

  const faqs = [
    {
      q: 'Does PhoneGuard require an account or internet connection?',
      a: 'No. Core diagnostics, Live Sensors Lab, local scan history, CSV/PDF reports, and rule-based troubleshooting all work offline without registration.',
    },
    {
      q: 'Why does the browser version show some sensors as Unsupported?',
      a: 'Mobile and desktop web browsers sandbox direct thermal sensors, battery voltage, and proximity hardware for privacy. Native Capacitor plugins for Android (Kotlin) and iOS (Swift) are included in the repository for native builds.',
    },
    {
      q: 'Does PhoneGuard collect IMEI numbers, MAC addresses, or personal messages?',
      a: 'Never. PhoneGuard generates a local app-specific identifier and keeps diagnostic history in IndexedDB unless you explicitly enable optional cloud sync.',
    },
  ];

  return (
    <div className="space-y-10 pb-8">
      {/* Hero Section */}
      <section className="rounded-3xl pg-card p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-5">
          <BrandLogo size={42} subtitle="Official Platform Portal" />
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.12]">
            Predict. Diagnose. Prevent.
          </h1>
          <p className="text-base text-slate-600 dark:text-[#94A3B8] leading-relaxed max-w-xl">
            PhoneGuard AI Diagnostic monitors supported battery, storage, rendering performance, network quality, and
            live hardware sensors — helping you spot early warning signs before hardware failures escalate.
          </p>

          <div className="rounded-2xl bg-[#38BDF8]/10 border border-[#38BDF8]/30 px-4 py-3 text-xs sm:text-sm text-sky-900 dark:text-sky-100">
            <strong>Detected {osInfo.osName}:</strong> {recommendedPlatformText}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenWebApp}
              className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-6 py-3 min-h-[48px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] transition-colors cursor-pointer"
            >
              <span>Open Web App</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
            <PWAInstallButton />
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E2D42] bg-[#090D16] shadow-xl">
            <img
              src="/assets/aistudio/PhoneGuard_AI_Diagnostic_Dashboard_103d448e.png"
              alt="PhoneGuard AI Diagnostic application interface previews"
              referrerPolicy="no-referrer"
              className="w-full h-auto object-cover"
            />
          </div>
        </div>
      </section>

      {/* Download & Distribution Matrix */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Download &amp; Installation</h2>
            <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
              Version {releases?.currentVersion ?? '1.0.0'} · Released {releases?.releaseDate ?? '2026-12-14'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Open / Install PWA */}
          <div className="rounded-2xl pg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Install Web App (PWA)</h3>
              <span className="text-xs font-semibold text-[#22C55E]">Available Now</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
              Android Chrome, iOS Safari (16.4+), Desktop Chrome/Edge · Offline ready · ~1.2 MB
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={onOpenWebApp}
                className="rounded-xl border border-slate-300 dark:border-[#1E2D42] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
              >
                Launch in Browser
              </button>
            </div>
          </div>

          {/* Download for Android APK (Honestly disabled Coming Soon) */}
          <div className="rounded-2xl pg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Download for Android (APK)</h3>
              <span className="text-xs font-semibold text-[#F59E0B]">Coming Soon</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
              Min OS: Android 9.0 (API 28+) · SHA-256: Published upon signed CI build (native Kotlin source ready in{' '}
              <code>/android</code>).
            </p>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              <span>Download APK (Coming Soon)</span>
            </button>
          </div>

          {/* Google Play */}
          <div className="rounded-2xl pg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Get it on Google Play</h3>
              <span className="text-xs font-semibold text-[#F59E0B]">Coming Soon</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
              Android App Bundle (AAB) distribution pending Play Console release signing.
            </p>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
            >
              <Smartphone className="w-4 h-4" />
              <span>Google Play (Coming Soon)</span>
            </button>
          </div>

          {/* Download for iPhone */}
          <div className="rounded-2xl pg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Download for iPhone (App Store)</h3>
              <span className="text-xs font-semibold text-[#F59E0B]">Coming Soon</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
              Min OS: iOS 16.0+ · Native Swift Capacitor project included in <code>/ios</code> for Xcode &amp;
              TestFlight archive.
            </p>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
            >
              <Smartphone className="w-4 h-4" />
              <span>TestFlight / App Store (Coming Soon)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Capabilities & Privacy */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl pg-card p-5 space-y-2">
          <Activity className="w-5 h-5 text-[#38BDF8]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Supported-Only Scoring</h3>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            Displays explicit data coverage and diagnostic confidence instead of fabricating missing sensor values.
          </p>
        </div>
        <div className="rounded-2xl pg-card p-5 space-y-2">
          <Cpu className="w-5 h-5 text-[#38BDF8]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">17-Point Sensor Lab</h3>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            Interactive 4x4 touch grid, dead pixel screen fill, speaker chime, live mic meter, camera, and gyroscope.
          </p>
        </div>
        <div className="rounded-2xl pg-card p-5 space-y-2">
          <Lock className="w-5 h-5 text-[#22C55E]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Zero-PII Architecture</h3>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            No IMEI, MAC, or contacts access. Local IndexedDB storage by default with optional encrypted HTTPS sync.
          </p>
        </div>
      </section>

      {/* Release Notes & FAQ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl pg-card p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#38BDF8]" />
            Release Notes (v{releases?.currentVersion ?? '1.0.0'})
          </h2>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8]">
            {(releases?.releaseNotes ?? [
              'Supported-only Health Score computation with explicit data coverage.',
              'Interactive Live Sensors Lab with 4x4 digitizer grid & gyroscope.',
              'Predictive early-warning baseline engine with isolated Demo mode.',
              'Offline PWA support with IndexedDB history and CSV/PDF export.',
            ]).map((note) => (
              <li key={note} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl pg-card p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Frequently Asked Questions</h2>
          <div className="space-y-2">
            {faqs.map((item, i) => (
              <div key={item.q} className="rounded-xl border border-slate-200 dark:border-[#1E2D42] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={faqOpen === i}
                  onClick={() => setFaqOpen(faqOpen === i ? null : i)}
                  className="w-full text-left px-4 py-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  {item.q}
                </button>
                {faqOpen === i && (
                  <p className="px-4 pb-3 text-xs text-slate-600 dark:text-[#94A3B8]">{item.a}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
