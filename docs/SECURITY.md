# PhoneGuard AI Diagnostic — Security & Privacy Architecture

## 1. Secret & API Key Boundaries
- All AI inference (`@google/genai`) and optional database synchronization (`SUPABASE_SERVICE_ROLE_KEY`) execute strictly on the Node.js/Express backend (`backend/`).
- No AI API keys, database service role keys, or Android signing credentials are ever bundled into frontend client code (`src/`).

## 2. Web & API Hardening
- **Helmet & Content Security Policy**: Enforced in `server.ts` to mitigate XSS and unauthorized script injection.
- **Input Validation**: Every API route validates payloads via `zod` schemas (`backend/routes.ts`).
- **Rate Limiting**: `express-rate-limit` throttles `/api/ai/diagnose` (20 req/min) and `/api/sync/*` (45 req/min).
- **Parameterized Queries / Safe Persistence**: PostgreSQL schema (`backend/schema.sql`) includes Row Level Security and strict check constraints; client persistence uses structured IndexedDB stores (`idb`).

## 3. Mobile Privacy & Permission Minimization
- **No Restricted Identifiers**: Never reads IMEI, IMSI, hardware MAC addresses, contacts, SMS, or call logs. Uses a locally generated UUID (`pg-...`) scoped only to PhoneGuard.
- **Just-In-Time Permissions**: Camera, Microphone, and Motion permissions are requested only when the user taps the corresponding test inside Live Sensors Lab.
- **Honest Diagnostics**: Unsupported browser/platform APIs are reported explicitly as `Unsupported` or `Incomplete Assessment` rather than fabricated.
