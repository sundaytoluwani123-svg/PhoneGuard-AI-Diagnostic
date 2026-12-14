import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cloud,
  Download,
  HelpCircle,
  Lock,
  Moon,
  RefreshCw,
  Shield,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppNotification,
  DeviceIdentity,
  ScanReport,
  UserSettings,
} from '../../packages/shared-types/index';
import { getStorageUsageEstimateMb } from '../storage/localDb';

interface MyDeviceViewProps {
  device: DeviceIdentity | null;
}

export const MyDeviceView: React.FC<MyDeviceViewProps> = ({ device }) => {
  const rows = [
    { label: 'Device Name', value: device?.deviceName ?? 'Detecting...' },
    { label: 'Manufacturer', value: device?.manufacturer ?? 'Unavailable' },
    { label: 'Model', value: device?.model ?? 'Unavailable' },
    { label: 'Operating System', value: device ? `${device.osName} ${device.osVersion}` : 'Unavailable' },
    { label: 'Runtime Mode', value: device?.isStandalonePwa ? 'Standalone Installed PWA' : device?.platform.toUpperCase() ?? 'WEB' },
    { label: 'Screen Resolution', value: device?.screenResolution ?? 'Unavailable' },
    { label: 'Display Pixel Ratio', value: device ? `${device.pixelRatio}x` : 'Unavailable' },
    { label: 'Processor Cores (Logical)', value: device?.logicalCores ? `${device.logicalCores} threads` : 'Restricted by browser' },
    { label: 'Approximate RAM', value: device?.deviceMemoryGb ? `${device.deviceMemoryGb} GB` : 'Restricted by browser' },
    { label: 'App-Specific Local ID', value: device?.appDeviceId ?? 'Generating...' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">My Device</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#94A3B8]">
          Accessible hardware and platform specifications. Restricted identifiers are never accessed.
        </p>
      </div>

      <section className="rounded-3xl pg-card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E2D42] flex items-center gap-3">
          <Smartphone className="w-5 h-5 text-[#38BDF8]" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">System Profile</h2>
        </div>
        <dl className="divide-y divide-slate-200 dark:divide-[#1E2D42] text-sm">
          {rows.map((row) => (
            <div key={row.label} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-[#94A3B8]">{row.label}</dt>
              <dd className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-2xl pg-card p-5 flex items-start gap-3.5">
        <Lock className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] space-y-1.5">
          <h3 className="font-bold text-slate-900 dark:text-white">Strict Privacy Guarantee</h3>
          <p>
            PhoneGuard never collects IMEI numbers, hardware MAC addresses, personal contacts, SMS messages, or call
            logs. Device ownership cannot be verified through an IMEI number alone. All diagnostic records remain
            strictly local unless you explicitly enable cloud sync or share a report.
          </p>
        </div>
      </section>
    </div>
  );
};

interface NotificationsViewProps {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onMarkAllRead,
  onClearNotifications,
}) => {
  const [permState, setPermState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const requestWebPushPermission = async () => {
    if (typeof Notification === 'undefined') {
      setPermState('unsupported');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setPermState(res);
      if (res === 'granted') {
        new Notification('PhoneGuard Alerts Enabled', {
          body: 'You will receive diagnostic completion and threshold alerts when PhoneGuard is active.',
          icon: '/pwa-192x192.png',
        });
      }
    } catch {
      setPermState('denied');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#94A3B8]">
            Scan completion updates, predictive threshold alerts, and maintenance reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={requestWebPushPermission}
            className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2.5 min-h-[44px] text-xs font-bold text-[#090D16] hover:bg-[#00E5FF] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>
              {permState === 'granted'
                ? 'Browser Alerts Granted'
                : permState === 'unsupported'
                ? 'Alerts Unsupported'
                : 'Enable Browser Alerts'}
            </span>
          </button>
          {notifications.length > 0 && (
            <>
              <button
                type="button"
                onClick={onMarkAllRead}
                className="rounded-xl border border-slate-300 dark:border-[#1E2D42] px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Mark All Read
              </button>
              <button
                type="button"
                onClick={onClearNotifications}
                className="rounded-xl border border-red-500/30 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-[#EF4444] cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
        Note: On iOS Safari and battery-restricted mobile web browsers, background monitoring does not run continuously
        when the app is closed. Scheduled checks run when you open PhoneGuard or install the native mobile build.
      </p>

      {notifications.length === 0 ? (
        <div className="rounded-3xl pg-card p-8 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
          No notifications yet. Complete a scan or trigger an alert threshold to see updates here.
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl pg-card p-4 flex items-start justify-between gap-4 ${
                n.read ? 'opacity-75' : 'ring-1 ring-[#38BDF8]/40'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</span>
                  <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    · {n.severity} · {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8]">{n.message}</p>
              </div>
              {!n.read && <span className="text-[11px] font-bold text-[#38BDF8] shrink-0">Unread</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface SettingsViewProps {
  settings: UserSettings;
  scans: ScanReport[];
  isOnline: boolean;
  onUpdateSettings: (next: UserSettings) => void;
  onClearHistory: () => void;
  onSyncNow: () => Promise<string>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  scans,
  isOnline,
  onUpdateSettings,
  onClearHistory,
  onSyncNow,
}) => {
  const [localStorageMb, setLocalStorageMb] = useState<number>(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<'privacy' | 'terms' | 'help'>('privacy');

  useEffect(() => {
    void getStorageUsageEstimateMb().then(setLocalStorageMb);
  }, [scans.length]);

  const exportAllData = () => {
    const payload = { exportedAt: new Date().toISOString(), settings, scans };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phoneguard-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCheckUpdates = async () => {
    try {
      const res = await fetch('/api/releases');
      if (res.ok) {
        const data = await res.json();
        setUpdateCheckMsg(`Running latest PhoneGuard v${data.currentVersion} (released ${data.releaseDate}).`);
      }
    } catch {
      setUpdateCheckMsg('Unable to check updates while offline.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Settings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#94A3B8]">
          Customize appearance, diagnostic alert thresholds, demo simulation, and data privacy controls.
        </p>
      </div>

      {/* Appearance & Demo Mode */}
      <section className="rounded-3xl pg-card p-6 space-y-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Appearance &amp; Simulation</h2>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Color Theme</div>
            <div className="text-xs text-slate-500 dark:text-[#94A3B8]">Dark mode is enabled by default.</div>
          </div>
          <div className="inline-flex rounded-xl bg-slate-200 dark:bg-[#090D16] p-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                settings.theme === 'dark' ? 'bg-[#38BDF8] text-[#090D16]' : 'text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                settings.theme === 'light' ? 'bg-[#38BDF8] text-[#090D16]' : 'text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-[#1E2D42]">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Demonstration Mode (Simulated Critical Alert)
            </div>
            <div className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Previews a simulated -24% performance pre-failure banner. Never mixed into genuine scan history.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.demoSimulationEnabled}
            onClick={() =>
              onUpdateSettings({ ...settings, demoSimulationEnabled: !settings.demoSimulationEnabled })
            }
            className={`rounded-xl px-4 py-2 min-h-[44px] text-xs font-bold transition-colors cursor-pointer ${
              settings.demoSimulationEnabled
                ? 'bg-[#F59E0B] text-[#090D16]'
                : 'border border-slate-300 dark:border-[#1E2D42] text-slate-700 dark:text-slate-200'
            }`}
          >
            {settings.demoSimulationEnabled ? 'Demo Active (On)' : 'Enable Demo Mode'}
          </button>
        </div>
      </section>

      {/* Diagnostic Thresholds */}
      <section className="rounded-3xl pg-card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Predictive Diagnostic Thresholds</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-[#94A3B8]">
              Storage Warning Threshold (%)
            </span>
            <input
              type="number"
              min={50}
              max={94}
              value={settings.thresholds.storageWarningPercent}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  thresholds: { ...settings.thresholds, storageWarningPercent: Number(e.target.value) || 85 },
                })
              }
              className="w-full rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#090D16] px-3.5 py-2.5 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-[#94A3B8]">
              Storage Critical Threshold (%)
            </span>
            <input
              type="number"
              min={75}
              max={99}
              value={settings.thresholds.storageCriticalPercent}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  thresholds: { ...settings.thresholds, storageCriticalPercent: Number(e.target.value) || 95 },
                })
              }
              className="w-full rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#090D16] px-3.5 py-2.5 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-[#94A3B8]">
              Performance Drop Alert (% vs baseline)
            </span>
            <input
              type="number"
              min={10}
              max={60}
              value={settings.thresholds.performanceDropAlertPercent}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  thresholds: { ...settings.thresholds, performanceDropAlertPercent: Number(e.target.value) || 20 },
                })
              }
              className="w-full rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#090D16] px-3.5 py-2.5 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-[#94A3B8]">
              Scan Reminder Cadence
            </span>
            <select
              value={settings.scanReminderFrequency}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  scanReminderFrequency: e.target.value as UserSettings['scanReminderFrequency'],
                })
              }
              className="w-full rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#090D16] px-3.5 py-2.5 text-sm"
            >
              <option value="off">Off</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        </div>
      </section>

      {/* Storage & Optional Cloud Sync */}
      <section className="rounded-3xl pg-card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Storage &amp; Cloud Sync</h2>
        <div className="text-xs text-slate-500 dark:text-[#94A3B8]">
          Local IndexedDB usage: <span className="font-mono tabular-nums">{localStorageMb} MB</span> · Saved scans:{' '}
          <span className="font-mono tabular-nums">{scans.length}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, cloudSyncEnabled: !settings.cloudSyncEnabled })}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 min-h-[44px] text-xs font-bold border cursor-pointer ${
              settings.cloudSyncEnabled
                ? 'bg-[#22C55E]/15 border-[#22C55E] text-[#22C55E]'
                : 'border-slate-300 dark:border-[#1E2D42] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Cloud className="w-4 h-4" />
            <span>{settings.cloudSyncEnabled ? 'Auto Cloud Sync Enabled' : 'Enable Optional Cloud Sync'}</span>
          </button>

          <button
            type="button"
            disabled={!isOnline}
            onClick={async () => {
              const msg = await onSyncNow();
              setSyncMessage(msg);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2.5 min-h-[44px] text-xs font-bold text-[#090D16] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Sync Backup Now</span>
          </button>

          <button
            type="button"
            onClick={exportAllData}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-[#1E2D42] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export All Data</span>
          </button>

          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[#EF4444] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear History</span>
          </button>
        </div>

        {syncMessage && <p className="text-xs text-[#38BDF8]">{syncMessage}</p>}
      </section>

      {/* About, Updates, Privacy Policy, Terms & Help */}
      <section className="rounded-3xl pg-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#38BDF8]" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">About PhoneGuard v1.0.0</h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Predict. Diagnose. Prevent.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheckUpdates}
            className="rounded-xl border border-slate-300 dark:border-[#1E2D42] px-4 py-2 min-h-[40px] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Check for Updates
          </button>
        </div>

        {updateCheckMsg && (
          <p className="text-xs text-[#22C55E] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            {updateCheckMsg}
          </p>
        )}

        <div className="flex gap-2 border-b border-slate-200 dark:border-[#1E2D42] pb-2">
          {(['privacy', 'terms', 'help'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setLegalTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                legalTab === t ? 'bg-[#38BDF8] text-[#090D16]' : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              {t === 'privacy' ? 'Privacy Policy' : t === 'terms' ? 'Terms & Conditions' : 'Help & Support'}
            </button>
          ))}
        </div>

        {legalTab === 'privacy' && (
          <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
            PhoneGuard runs diagnostics locally in your browser or device runtime. We never collect IMEI numbers, MAC
            addresses, contacts, call logs, or messages. Camera, microphone, and motion permissions are requested only
            when you manually initiate those sensor tests. Optional cloud sync transmits only your diagnostic scan
            records when explicitly enabled.
          </p>
        )}
        {legalTab === 'terms' && (
          <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
            PhoneGuard provides informational diagnostic indicators and statistical trend warnings based on accessible
            hardware/software telemetry. Predictive alerts indicate potential anomalies rather than guaranteed hardware
            failure diagnoses. Always prioritize physical safety for swollen batteries, overheating, or liquid exposure.
          </p>
        )}
        {legalTab === 'help' && (
          <div className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8] space-y-1.5">
            <p className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <HelpCircle className="w-4 h-4 text-[#38BDF8]" /> Support &amp; Documentation
            </p>
            <p>
              If a sensor displays &ldquo;Unsupported&rdquo;, your browser or OS restricts direct hardware access for
              security. Use Chrome on Android for Battery Status &amp; Vibration APIs, or build the included Capacitor
              Android/iOS native packages in <code>/android</code> and <code>/ios</code>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
