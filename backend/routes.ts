import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { generateAiDiagnosticExplanation } from './aiService';
import type { ScanReport } from '../packages/shared-types/index';

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many AI diagnostic requests. Please wait a minute before trying again.' },
});

const syncLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
});

// In-memory local cloud-sync fallback store when Supabase env vars are not configured
const localSyncStore = new Map<string, ScanReport[]>();

const diagnoseRequestSchema = z.object({
  query: z.string().trim().min(3, 'Please describe your issue (at least 3 characters).').max(800),
  telemetry: z.any().optional(),
});

const syncPushSchema = z.object({
  appDeviceId: z.string().trim().min(4).max(128),
  scans: z.array(z.any()).max(100),
});

router.get('/health', (_req, res) => {
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  const supabaseConfigured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  res.json({
    status: 'ok',
    service: 'PhoneGuard API',
    version: '1.0.0',
    capabilities: {
      aiExplainer: aiConfigured,
      supabaseSync: supabaseConfigured,
    },
    timestamp: new Date().toISOString(),
  });
});

// Latency & connectivity probe for Network Diagnostic System
router.get('/network/ping', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, serverTime: Date.now() });
});

// Deterministic 512 KB binary payload for consented download speed tests
const SPEED_TEST_BUFFER = Buffer.alloc(512 * 1024, 0x50);
router.get('/network/speed-payload', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.send(SPEED_TEST_BUFFER);
});

// Server-side AI explanation endpoint
router.post('/ai/diagnose', aiLimiter, async (req, res) => {
  const parsed = diagnoseRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request payload.' });
    return;
  }

  try {
    const result = await generateAiDiagnosticExplanation(parsed.data.query, parsed.data.telemetry);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI explanation failed.';
    const status = message.includes('not configured') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// Optional cloud sync endpoint (proxies to Supabase PostgreSQL REST if configured, else local dev relay)
router.post('/sync/push', syncLimiter, async (req, res) => {
  const parsed = syncPushSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sync payload.' });
    return;
  }

  const { appDeviceId, scans } = parsed.data;
  const genuineScans = (scans as ScanReport[]).filter((s) => s && typeof s.id === 'string' && !s.isSimulated);

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && supabaseKey) {
    try {
      const deviceRes = await fetch(`${supabaseUrl}/rest/v1/devices`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          app_device_id: appDeviceId,
          device_name: 'Synced Device',
          os_name: 'Cross-Platform',
          platform: 'web',
        }),
      });
      if (!deviceRes.ok) {
        throw new Error(`Supabase device sync failed (${deviceRes.status})`);
      }

      if (genuineScans.length > 0) {
        const rows = genuineScans.map((s) => ({
          id: s.id,
          app_device_id: appDeviceId,
          scan_type: s.scanType,
          overall_score: s.overallScore,
          category: s.category,
          data_coverage_percent: s.dataCoveragePercent,
          confidence: s.confidence,
          telemetry_json: s.telemetry,
          detected_issues_json: s.detectedIssues,
          recommendations_json: s.recommendations,
          created_at: s.createdAt,
        }));

        const scanRes = await fetch(`${supabaseUrl}/rest/v1/diagnostic_scans`, {
          method: 'POST',
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify(rows),
        });
        if (!scanRes.ok) {
          throw new Error(`Supabase scan sync failed (${scanRes.status})`);
        }
      }

      res.json({ syncedCount: genuineScans.length, backend: 'supabase' });
      return;
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Cloud sync error' });
      return;
    }
  }

  localSyncStore.set(appDeviceId, genuineScans);
  res.json({
    syncedCount: genuineScans.length,
    backend: 'local-relay',
    note: 'Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment secrets for persistent PostgreSQL sync.',
  });
});

router.get('/sync/scans/:appDeviceId', syncLimiter, (req, res) => {
  const deviceId = String(req.params.appDeviceId || '').trim();
  if (!deviceId || deviceId.length < 4) {
    res.status(400).json({ error: 'Invalid device ID.' });
    return;
  }
  const scans = localSyncStore.get(deviceId) ?? [];
  res.json({ appDeviceId: deviceId, scans });
});

// Official release metadata for Download Website (never generates fake APK links)
router.get('/releases', (_req, res) => {
  res.json({
    currentVersion: '1.0.0',
    releaseDate: '2026-12-14',
    releaseNotes: [
      'Supported-only Health Score computation with explicit data coverage & confidence.',
      'Interactive 17-point Live Sensors Lab including 4x4 touch grid and live gyroscope.',
      'Predictive early-warning baseline engine with isolated Demo Simulation mode.',
      'Offline-first PWA with IndexedDB scan history, CSV/PDF export, and rule-based AI triage.',
    ],
    packages: [
      {
        id: 'pwa',
        label: 'Progressive Web App (Android, iOS, Desktop)',
        status: 'available',
        minOs: 'Android 9+ / iOS 16.4+ / Chrome, Safari, Edge',
        sizeLabel: '~1.2 MB cached',
        sha256: null,
        note: 'Available immediately via browser install prompt or Safari Add to Home Screen.',
      },
      {
        id: 'android-apk',
        label: 'Signed Android Release APK',
        status: 'coming_soon',
        minOs: 'Android 9.0 (API 28+)',
        sizeLabel: 'Build from /android via Gradle',
        sha256: 'Pending CI release signing (see docs/RELEASE.md)',
        note: 'Native Capacitor Android project is included in /android. Direct signed APK binary is marked Coming Soon until compiled with your release keystore.',
      },
      {
        id: 'google-play',
        label: 'Google Play Store (AAB)',
        status: 'coming_soon',
        minOs: 'Android 9.0 (API 28+)',
        sizeLabel: 'AAB bundle target',
        sha256: null,
        note: 'Coming soon — Play Store listing pending signed App Bundle upload.',
      },
      {
        id: 'ios-appstore',
        label: 'iPhone & iPad (TestFlight / App Store)',
        status: 'coming_soon',
        minOs: 'iOS 16.0+',
        sizeLabel: 'Build from /ios via Xcode',
        sha256: null,
        note: 'Native Capacitor iOS project & Swift plugin included in /ios. TestFlight/App Store binary coming soon.',
      },
    ],
  });
});

export default router;
