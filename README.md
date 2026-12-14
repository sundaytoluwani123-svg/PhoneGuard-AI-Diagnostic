# PhoneGuard AI Diagnostic

**Tagline:** Predict. Diagnose. Prevent.

PhoneGuard AI Diagnostic is a cross-platform smartphone health, live hardware sensor testing, and predictive early-warning system built with React, TypeScript, Tailwind CSS, Express.js, Capacitor, and optional server-side AI explanation.

---

## Core Features
- **Supported-Only Device Health Score (0–100)**: Calculates scores exclusively from accessible telemetry, displaying coverage %, diagnostic confidence, or `Incomplete Assessment` when data is insufficient.
- **Deep & Quick Diagnostic Scans**: Evaluates Battery, Storage (distinctly labeling Browser Storage Quota vs. Native Device Storage), Rendering FPS & Jitter, Memory Pressure, Thermal Status, and Network Latency/Speed.
- **17-Point Live Sensors Lab**: Interactive 4×4 touchscreen digitizer & multitouch tracker, vibration motor test, live gyroscope/accelerometer tilt visualizer, speaker chime, real microphone input meter, front/rear camera preview, torch check, fullscreen Red/Green/Blue/White/Black dead-pixel display test, charging detection, and key input test.
- **Predictive Early-Warning Engine**: Compares historical scan baselines in IndexedDB to flag >20% performance drops, rapid battery drain, storage >85%/95%, and thermal trends—with an isolated **Demonstration Mode** for previewing critical alerts.
- **Offline Rule-Based Troubleshooting & Optional AI**: Instant safety-first triage (prioritizing liquid exposure, overheating, and swollen batteries) offline, plus optional `/api/ai/diagnose` server-side Gemini explanation.
- **Scan History & Reporting**: Daily/Weekly/Monthly filters, side-by-side scan comparison, CSV export, printable PDF diagnostic reports, and Web Share support.
- **Installable PWA**: Service worker offline caching, standalone launch mode, 192×192 / 512×512 / maskable PNG icons, Apple touch icon, and iOS Safari installation guide.
- **Official PhoneGuard Download Website**: Built-in distribution portal (`Download Site`) plus standalone HTML bundle in `apps/download-website/`.

---

## Architecture Overview
```text
phoneguard/
├── apps/download-website/        # Standalone official download portal HTML
├── packages/
│   ├── diagnostic-engine/        # Pure scoring, predictive baseline & rule-based triage engine
│   ├── native-plugins/           # Capacitor TS plugin bridge
│   └── shared-types/             # Shared TypeScript interfaces
├── backend/                      # Express API routes, Gemini AI service, Supabase SQL schema
├── android/                      # Capacitor Android project + Kotlin PhoneGuardHardwarePlugin
├── ios/                          # Capacitor iOS project + Swift PhoneGuardHardwarePlugin
├── src/                          # React + Vite + Tailwind CSS v4 frontend & IndexedDB storage
├── tests/                        # Node.js built-in automated test suite (node:test)
├── docs/SECURITY.md              # Security & privacy architecture
├── capacitor.config.ts           # Capacitor configuration (com.phoneguard.diagnostic)
└── server.ts                     # Express server + Vite middleware (port 3000)
```

---

## Local Development & Testing

### 1. Prerequisites
- **Node.js** v20+ (`node -v`)
- **npm** v10+

### 2. Install & Run
```bash
npm install
npm run dev
```
Open `http://localhost:3000`. Append `?autostart=1` to skip onboarding directly to the Dashboard.

### 3. Automated Tests & Build Verification
```bash
npm test          # Runs diagnostic engine unit tests via tsx --test
npm run lint      # Runs TypeScript type-checking (tsc --noEmit)
npm run build     # Builds production bundle + PWA service worker into dist/
```

---

## Native Android Build & Signing (Capacitor)
1. Build the web assets and sync Capacitor:
   ```bash
   npm run build
   npx cap add android   # first-time initialization if platform folder isn't initialized
   npx cap sync android
   ```
2. Open in Android Studio:
   ```bash
   npx cap open android
   ```
3. **Debug APK**:
   ```bash
   cd android && ./gradlew assembleDebug
   ```
4. **Signed Release APK & Play Store App Bundle (AAB)**:
   Set `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`, then run:
   ```bash
   cd android && ./gradlew assembleRelease bundleRelease
   shasum -a 256 app/build/outputs/apk/release/app-release.apk
   ```
   Upload the signed APK and its SHA-256 checksum to your HTTPS download portal and update `/api/releases`.

---

## Native iOS Build & TestFlight (Xcode)
1. Sync Capacitor iOS:
   ```bash
   npm run build
   npx cap add ios       # first-time initialization
   npx cap sync ios
   ```
2. Open in Xcode (macOS required):
   ```bash
   npx cap open ios
   ```
3. Ensure `PhoneGuardHardwarePlugin.swift` and `Info.plist` usage descriptions are linked to the `App` target, select your Apple Developer signing team, and run **Product → Archive** to distribute via TestFlight or the App Store.

---

## Platform Limitations & Honest Verification Notes
- **Web Browsers**: Browser sandboxes restrict direct battery voltage, battery temperature, SoC thermal sensors, and proximity sensors. PhoneGuard marks restricted readings as `Unsupported` or `OS Restricted` and labels browser storage as `Browser Quota`.
- **Native Hardware Testing**: Physical device testing across Samsung, Tecno, Infinix, Xiaomi, and iPhone devices requires building and running the Capacitor Android/iOS packages on physical hardware; web verification in headless Chromium verifies web APIs, UI, storage, and fallback paths.
