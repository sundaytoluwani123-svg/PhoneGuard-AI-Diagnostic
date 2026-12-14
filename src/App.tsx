import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Bot,
  Globe,
  History,
  LayoutDashboard,
  Settings,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import type {
  AppNotification,
  DeviceIdentity,
  ScanReport,
  SensorResultRecord,
  TelemetrySnapshot,
  UserSettings,
} from '../packages/shared-types/index';
import {
  analyzePredictiveTrends,
  getSimulatedCriticalWarnings,
} from '../packages/diagnostic-engine/index';
import {
  clearAllNotifications,
  clearAllScanHistory,
  DEFAULT_USER_SETTINGS,
  deleteScanReport,
  getOrCreateAppDeviceId,
  loadAllScans,
  loadNotifications,
  loadSettings,
  loadSensorResults,
  markAllNotificationsRead,
  saveNotification,
  saveScanReport,
  saveSensorResult,
  saveSettings,
} from './storage/localDb';
import { collectFullTelemetrySnapshot, getDeviceIdentity } from './platform/hardwareBridge';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SplashAndOnboarding } from './components/SplashAndOnboarding';
import { DashboardView } from './components/DashboardView';
import { LiveSensorsView } from './components/LiveSensorsView';
import { AiAdviceView } from './components/AiAdviceView';
import { HistoryView } from './components/HistoryView';
import { MyDeviceView, NotificationsView, SettingsView } from './components/SecondaryViews';
import { DownloadWebsiteView } from './components/DownloadWebsiteView';
import { DeepScanView } from './components/DeepScanView';

type ActiveRoute =
  | 'dashboard'
  | 'sensors'
  | 'advice'
  | 'history'
  | 'device'
  | 'notifications'
  | 'settings'
  | 'download';

export default function App() {
  const isOnline = useOnlineStatus();
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [route, setRoute] = useState<ActiveRoute>('dashboard');
  const [device, setDevice] = useState<DeviceIdentity | null>(null);
  const [liveTelemetry, setLiveTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [scans, setScans] = useState<ScanReport[]>([]);
  const [sensorResults, setSensorResults] = useState<SensorResultRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeScanMode, setActiveScanMode] = useState<'deep' | 'quick' | null>(null);

  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  }, []);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [settings.theme]);

  // Initial load from IndexedDB + live baseline snapshot
  useEffect(() => {
    async function init() {
      const [loadedSettings, appDeviceId, loadedScans, loadedSensors, loadedNotifs] = await Promise.all([
        loadSettings(),
        getOrCreateAppDeviceId(),
        loadAllScans(),
        loadSensorResults(),
        loadNotifications(),
      ]);

      const effectiveSettings = autostart
        ? { ...loadedSettings, onboardingCompleted: true }
        : loadedSettings;

      setSettings(effectiveSettings);
      setScans(loadedScans);
      setSensorResults(loadedSensors);
      setNotifications(loadedNotifs);

      const [identity, snapshot] = await Promise.all([
        getDeviceIdentity(appDeviceId),
        collectFullTelemetrySnapshot(false),
      ]);
      setDevice(identity);
      setLiveTelemetry(snapshot);
      setReady(true);
    }

    void init();
  }, [autostart]);

  const handleUpdateSettings = useCallback(async (next: UserSettings) => {
    setSettings(next);
    await saveSettings(next);
  }, []);

  const handleOnboardingComplete = useCallback(async () => {
    const next = { ...settings, onboardingCompleted: true };
    await handleUpdateSettings(next);
  }, [settings, handleUpdateSettings]);

  const handleSyncNow = useCallback(async (): Promise<string> => {
    if (!device) return 'Device ID pending.';
    if (!isOnline) return 'Offline — sync queued until connectivity returns.';
    const res = await fetch('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appDeviceId: device.appDeviceId, scans }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || 'Sync failed.';
    return `Synced ${data.syncedCount} scans (${data.backend}).`;
  }, [device, isOnline, scans]);

  // Automatically sync when connectivity returns and user authorized cloud sync
  useEffect(() => {
    if (isOnline && settings.cloudSyncEnabled && device && scans.length > 0) {
      void handleSyncNow();
    }
  }, [isOnline, settings.cloudSyncEnabled, device, scans.length, handleSyncNow]);

  const handleScanComplete = useCallback(
    async (report: ScanReport) => {
      await saveScanReport(report);
      setScans((prev) => [report, ...prev]);
      setLiveTelemetry(report.telemetry);

      const notif: AppNotification = {
        id: `notif-${Date.now()}`,
        category: 'scan',
        title: `${report.scanType === 'deep' ? 'Deep' : 'Quick'} Scan Complete`,
        message: `Health Score: ${report.overallScore ?? 'Incomplete'}% (${report.category}). ${
          report.detectedIssues.length
        } potential issue(s) flagged.`,
        severity: report.detectedIssues.length > 0 ? 'Moderate risk' : 'Informational',
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotification(notif);
      setNotifications((prev) => [notif, ...prev]);
    },
    [],
  );

  const handleSaveSensor = useCallback(async (record: SensorResultRecord) => {
    await saveSensorResult(record);
    setSensorResults((prev) => {
      const filtered = prev.filter((item) => item.sensorId !== record.sensorId);
      return [...filtered, record];
    });
  }, []);

  const handleRunNetworkSpeedTest = useCallback(async () => {
    const updated = await collectFullTelemetrySnapshot(true);
    setLiveTelemetry(updated);
  }, []);

  const warnings = useMemo(() => {
    const genuine = analyzePredictiveTrends(scans, sensorResults, settings.thresholds);
    if (settings.demoSimulationEnabled) {
      return [...getSimulatedCriticalWarnings(), ...genuine];
    }
    return genuine;
  }, [scans, sensorResults, settings.thresholds, settings.demoSimulationEnabled]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#090D16] text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo size={52} showText={false} />
          <p className="text-sm text-[#94A3B8]">Initializing diagnostics...</p>
        </div>
      </div>
    );
  }

  if (!settings.onboardingCompleted) {
    return <SplashAndOnboarding onComplete={handleOnboardingComplete} />;
  }

  const primaryTabs = [
    { id: 'dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'sensors' as const, label: 'Live Sensors', icon: Activity },
    { id: 'advice' as const, label: 'AI Advice', icon: Bot },
    { id: 'history' as const, label: 'History', icon: History },
  ];

  const secondaryNav = [
    { id: 'device' as const, label: 'My Device', icon: Smartphone },
    { id: 'notifications' as const, label: 'Notifications', icon: Bell },
    { id: 'download' as const, label: 'Download Site', icon: Globe },
    { id: 'settings' as const, label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-white flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-[#1E2D42] bg-white dark:bg-[#0B111C] p-5 justify-between no-print">
        <div className="space-y-6">
          <BrandLogo size={36} />

          <nav aria-label="Main navigation" className="space-y-1">
            {primaryTabs.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#38BDF8]/15 text-sky-700 dark:text-[#00E5FF]'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#131D2B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-200 dark:border-[#1E2D42] space-y-1">
            <div className="px-3.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              System &amp; Distribution
            </div>
            {secondaryNav.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#38BDF8]/15 text-sky-700 dark:text-[#00E5FF]'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#131D2B]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span className="rounded-full bg-[#EF4444] text-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <PWAInstallButton compact />
          {!isOnline && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-2 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Offline Mode Active</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-13 px-4 bg-white/90 dark:bg-[#090D16]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#1E2D42] flex items-center justify-between gap-3 pt-safe no-print">
        <BrandLogo size={28} />
        <div className="flex items-center gap-1.5">
          {!isOnline && (
            <span className="text-[11px] font-semibold text-[#F59E0B] mr-1 flex items-center gap-1">
              <WifiOff className="w-3.5 h-3.5" /> Offline
            </span>
          )}
          <button
            type="button"
            aria-label="Open Download Website"
            onClick={() => setRoute('download')}
            className="p-2 rounded-lg text-slate-600 dark:text-[#94A3B8] hover:text-[#38BDF8] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <Globe className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Open Settings"
            onClick={() => setRoute('settings')}
            className="p-2 rounded-lg text-slate-600 dark:text-[#94A3B8] hover:text-[#38BDF8] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {route === 'dashboard' && (
            <DashboardView
              device={device}
              liveTelemetry={liveTelemetry}
              latestScan={scans[0] ?? null}
              scanHistory={scans}
              warnings={warnings}
              unreadNotifications={unreadCount}
              demoSimulationEnabled={settings.demoSimulationEnabled}
              isOnline={isOnline}
              onRunDeepScan={() => setActiveScanMode('deep')}
              onRunQuickScan={() => setActiveScanMode('quick')}
              onRunNetworkSpeedTest={handleRunNetworkSpeedTest}
              onOpenNotifications={() => setRoute('notifications')}
              onOpenDeviceInfo={() => setRoute('device')}
              onNavigate={(tab) => setRoute(tab)}
            />
          )}

          {route === 'sensors' && (
            <LiveSensorsView sensorResults={sensorResults} onSaveSensorResult={handleSaveSensor} />
          )}

          {route === 'advice' && (
            <AiAdviceView latestScan={scans[0] ?? null} liveTelemetry={liveTelemetry} isOnline={isOnline} />
          )}

          {route === 'history' && (
            <HistoryView
              scans={scans}
              onDeleteScan={async (id) => {
                await deleteScanReport(id);
                setScans((prev) => prev.filter((s) => s.id !== id));
              }}
              onClearAll={async () => {
                await clearAllScanHistory();
                setScans([]);
              }}
              onRunNewScan={() => setActiveScanMode('deep')}
            />
          )}

          {route === 'device' && <MyDeviceView device={device} />}

          {route === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onMarkAllRead={async () => {
                await markAllNotificationsRead();
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              }}
              onClearNotifications={async () => {
                await clearAllNotifications();
                setNotifications([]);
              }}
            />
          )}

          {route === 'settings' && (
            <SettingsView
              settings={settings}
              scans={scans}
              isOnline={isOnline}
              onUpdateSettings={handleUpdateSettings}
              onClearHistory={async () => {
                await clearAllScanHistory();
                setScans([]);
              }}
              onSyncNow={handleSyncNow}
            />
          )}

          {route === 'download' && <DownloadWebsiteView onOpenWebApp={() => setRoute('dashboard')} />}
        </div>
      </main>

      {/* Mobile Persistent 4-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B111C]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E2D42] grid grid-cols-4 h-16 pb-safe no-print"
      >
        {primaryTabs.map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoute(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
                active ? 'text-sky-600 dark:text-[#00E5FF]' : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Deep / Quick Scan Modal */}
      {activeScanMode && (
        <DeepScanView
          mode={activeScanMode}
          sensors={sensorResults}
          thresholds={settings.thresholds}
          onClose={() => setActiveScanMode(null)}
          onScanComplete={handleScanComplete}
        />
      )}
    </div>
  );
}
