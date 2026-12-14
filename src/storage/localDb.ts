import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppNotification,
  ScanReport,
  SensorResultRecord,
  UserSettings,
} from '../../packages/shared-types/index';
import { DEFAULT_THRESHOLDS } from '../../packages/diagnostic-engine/index';

interface PhoneGuardDB extends DBSchema {
  scans: {
    key: string;
    value: ScanReport;
    indexes: { 'by-date': string };
  };
  sensors: {
    key: string;
    value: SensorResultRecord;
  };
  notifications: {
    key: string;
    value: AppNotification;
    indexes: { 'by-date': string };
  };
  kv: {
    key: string;
    value: unknown;
  };
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  thresholds: { ...DEFAULT_THRESHOLDS },
  notificationsEnabled: true,
  scanReminderFrequency: 'weekly',
  cloudSyncEnabled: false,
  demoSimulationEnabled: false,
  onboardingCompleted: false,
};

let dbPromise: Promise<IDBPDatabase<PhoneGuardDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<PhoneGuardDB>('phoneguard-diagnostic-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('scans')) {
          const scanStore = db.createObjectStore('scans', { keyPath: 'id' });
          scanStore.createIndex('by-date', 'createdAt');
        }
        if (!db.objectStoreNames.contains('sensors')) {
          db.createObjectStore('sensors', { keyPath: 'sensorId' });
        }
        if (!db.objectStoreNames.contains('notifications')) {
          const notifStore = db.createObjectStore('notifications', { keyPath: 'id' });
          notifStore.createIndex('by-date', 'createdAt');
        }
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
      },
    });
  }
  return dbPromise;
}

export async function getOrCreateAppDeviceId(): Promise<string> {
  const db = await getDb();
  const existing = (await db.get('kv', 'appDeviceId')) as string | undefined;
  if (existing) return existing;
  const generated =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? `pg-${crypto.randomUUID()}`
      : `pg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await db.put('kv', generated, 'appDeviceId');
  return generated;
}

export async function loadSettings(): Promise<UserSettings> {
  try {
    const db = await getDb();
    const saved = (await db.get('kv', 'userSettings')) as Partial<UserSettings> | undefined;
    if (!saved) return { ...DEFAULT_USER_SETTINGS };
    return {
      ...DEFAULT_USER_SETTINGS,
      ...saved,
      thresholds: {
        ...DEFAULT_THRESHOLDS,
        ...(saved.thresholds ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  const db = await getDb();
  await db.put('kv', settings, 'userSettings');
}

export async function loadAllScans(): Promise<ScanReport[]> {
  try {
    const db = await getDb();
    const scans = await db.getAll('scans');
    return scans
      .filter((s) => !s.isSimulated)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function saveScanReport(report: ScanReport): Promise<void> {
  if (report.isSimulated) return; // Never persist simulated reports into genuine scan history
  const db = await getDb();
  await db.put('scans', report);
}

export async function deleteScanReport(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('scans', id);
}

export async function clearAllScanHistory(): Promise<void> {
  const db = await getDb();
  await db.clear('scans');
}

export async function loadSensorResults(): Promise<SensorResultRecord[]> {
  try {
    const db = await getDb();
    return await db.getAll('sensors');
  } catch {
    return [];
  }
}

export async function saveSensorResult(record: SensorResultRecord): Promise<void> {
  const db = await getDb();
  await db.put('sensors', record);
}

export async function loadNotifications(): Promise<AppNotification[]> {
  try {
    const db = await getDb();
    const items = await db.getAll('notifications');
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function saveNotification(notif: AppNotification): Promise<void> {
  const db = await getDb();
  await db.put('notifications', notif);
}

export async function markAllNotificationsRead(): Promise<void> {
  const db = await getDb();
  const items = await db.getAll('notifications');
  const tx = db.transaction('notifications', 'readwrite');
  await Promise.all(items.map((item) => tx.store.put({ ...item, read: true })));
  await tx.done;
}

export async function clearAllNotifications(): Promise<void> {
  const db = await getDb();
  await db.clear('notifications');
}

export async function getStorageUsageEstimateMb(): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return Number(((est.usage ?? 0) / (1024 * 1024)).toFixed(2));
    } catch {
      return 0;
    }
  }
  return 0;
}
