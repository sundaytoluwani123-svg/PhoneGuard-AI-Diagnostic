# PhoneGuard AI Diagnostic — Deployment & Release Guide

## 1. Prerequisites & Local Setup
1. **Install Node.js (v20 LTS or v22 LTS)** and npm (`v10+`):
   - Verify with `node -v` and `npm -v`.
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure environment variables** (optional for server-side Gemini AI & Supabase sync):
   - Copy `.env.example` to `.env` and set `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` if using cloud sync or AI explanations.
4. **Run locally**:
   ```bash
   npm run dev
   ```
   The full-stack Express + Vite server listens on `http://localhost:3000`.

---

## 2. Production Web Build & HTTPS PWA Deployment
1. Run checks and build static assets:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
2. `dist/` contains the compiled application, `manifest.webmanifest`, service worker (`sw.js`), and icons (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`).
3. **Deploy to an HTTPS host** (required for service workers, camera/mic APIs, and PWA installation):
   - Run `NODE_ENV=production npm start` on Cloud Run, Railway, Render, or a reverse-proxied VPS behind TLS.
   - Or deploy `apps/download-website/index.html` to any static HTTPS CDN (Cloudflare Pages, Vercel, Netlify) as the standalone official landing portal.

---

## 3. Capacitor Native Synchronization
```bash
npm run build
npx cap sync
```
This copies the compiled `dist/` bundle directly into the native Android and iOS projects (`capacitor.config.ts` loads locally bundled assets rather than a remote URL).

---

## 4. Android Studio, Signed Release APK & App Bundle (AAB)
1. **Open in Android Studio**:
   ```bash
   npx cap open android
   ```
2. **Generate a Release Keystore** (store securely outside Git):
   ```bash
   keytool -genkey -v -keystore phoneguard-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias phoneguard
   ```
3. **Export Signing Environment Variables**:
   ```bash
   export ANDROID_KEYSTORE_PATH=/secure/path/phoneguard-release.jks
   export ANDROID_KEYSTORE_PASSWORD="***"
   export ANDROID_KEY_ALIAS="phoneguard"
   export ANDROID_KEY_PASSWORD="***"
   ```
4. **Build Debug APK, Signed Release APK, and Play Store AAB**:
   ```bash
   cd android
   ./gradlew assembleDebug
   ./gradlew assembleRelease
   ./gradlew bundleRelease
   shasum -a 256 app/build/outputs/apk/release/app-release.apk
   ```
5. **Upload to Official Download Website & Google Play**:
   - Upload `app-release.apk` to your HTTPS release bucket, update the SHA-256 checksum and version in `/api/releases`, and upload `app-release.aab` to Google Play Console.

---

## 5. Xcode, TestFlight & Apple App Store
1. **Open in Xcode** (macOS):
   ```bash
   npx cap open ios
   ```
2. Verify `PhoneGuardHardwarePlugin.swift` and `Info.plist` permission usage descriptions are included in the `App` target.
3. Select **Any iOS Device (arm64)** and choose **Product → Archive**.
4. Use Xcode Organizer to distribute to **TestFlight** for beta testing on iPhones/iPads or submit for **App Store** review.
