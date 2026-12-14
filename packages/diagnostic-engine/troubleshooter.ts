import type { TelemetrySnapshot, TroubleshootingResponse } from '../shared-types/index';

export interface SymptomPreset {
  id: string;
  label: string;
  prompt: string;
}

export const SYMPTOM_PRESETS: SymptomPreset[] = [
  { id: 'not-charging', label: 'Phone not charging', prompt: 'My phone is not charging.' },
  { id: 'water-damage', label: 'Fell in water', prompt: 'My phone fell inside water.' },
  { id: 'battery-drain', label: 'Battery drains fast', prompt: 'My battery drains quickly.' },
  { id: 'restarting', label: 'Keeps restarting', prompt: 'My phone keeps restarting.' },
  { id: 'black-screen', label: 'Black screen', prompt: 'My screen is black.' },
  { id: 'overheating', label: 'Overheating', prompt: 'My phone is overheating.' },
  { id: 'touch-unresponsive', label: 'Touch not responding', prompt: 'My touchscreen is not responding.' },
  { id: 'vibrating-no-display', label: 'Vibrating, no display', prompt: 'My phone is vibrating but not displaying anything.' },
  { id: 'running-slowly', label: 'Running slowly', prompt: 'My phone is running slowly.' },
];

function extractMeasuredObservations(telemetry?: TelemetrySnapshot | null): string[] {
  if (!telemetry) {
    return ['No active scan telemetry attached; analysis is based on your reported symptoms.'];
  }
  const obs: string[] = [];
  if (telemetry.battery.supported && telemetry.battery.levelPercent !== null) {
    obs.push(
      `Measured battery charge: ${telemetry.battery.levelPercent}% (${
        telemetry.battery.isCharging ? 'charging' : 'discharging'
      })${telemetry.battery.temperatureCelsius ? `, temp ${telemetry.battery.temperatureCelsius}°C` : ''}.`,
    );
  } else {
    obs.push('Battery hardware sensor: unavailable in current web sandbox.');
  }

  if (telemetry.storage.supported && telemetry.storage.usedPercent !== null) {
    obs.push(
      `Measured ${telemetry.storage.scope === 'browser-quota' ? 'browser quota' : 'storage'} usage: ${telemetry.storage.usedPercent.toFixed(1)}%.`,
    );
  }

  if (telemetry.performance.supported && telemetry.performance.fps !== null) {
    obs.push(`Measured UI render rate: ${telemetry.performance.fps} FPS (${telemetry.performance.responsivenessLabel}).`);
  }

  if (telemetry.network.supported) {
    obs.push(
      `Network connection: ${telemetry.network.online ? `${telemetry.network.connectionType} (${telemetry.network.latencyMs ?? 'N/A'} ms)` : 'Offline'}.`,
    );
  }
  return obs;
}

export function runRuleBasedTroubleshooting(
  query: string,
  telemetry?: TelemetrySnapshot | null,
): TroubleshootingResponse {
  const q = query.toLowerCase();
  const measuredObservations = extractMeasuredObservations(telemetry);
  const id = `rb-${Date.now()}`;

  // 1. Liquid / Water damage (Highest Safety Priority)
  if (/water|liquid|wet|dropped.*pool|rain|spill|submerg/.test(q)) {
    return {
      id,
      query,
      classification: 'Safety Priority',
      severity: 'Critical',
      safetyAlert:
        'SAFETY WARNING: Do NOT plug the phone into a charger or press power repeatedly while wet — electrical shorting can permanently damage the battery or cause thermal hazards.',
      measuredObservations,
      reportedSymptoms: ['Device exposed to liquid or moisture'],
      inferredCauses: [
        'Moisture inside USB/Lightning charging port or speaker mesh',
        'Potential internal corrosion or short-circuit risk across display/board connectors',
      ],
      safeSteps: [
        'Power off the phone immediately if it is still on.',
        'Remove the case, SIM tray, and any external accessories.',
        'Gently pat dry with a lint-free cloth and keep ports facing downward.',
        'Place in a dry, ventilated area with airflow (or silica gel packets) for 24–48 hours. Avoid hair dryers or uncooked rice dust.',
      ],
      recommendedNextAction: 'Keep device powered off until thoroughly dry, then seek inspection if corrosion or display issues appear.',
      whenToSeekRepair: 'Immediately if water entered the camera lens, screen flickers, or charging port shows moisture corrosion.',
      followUpQuestions: [
        'Was it fresh water, salt water, or a sugary/chlorinated liquid?',
        'Did you attempt to charge the phone after it got wet?',
      ],
      source: 'offline-rules',
    };
  }

  // 2. Swollen battery / Overheating
  if (/swollen|bulg|puffy|heat|hot|overheat|burn|thermal/.test(q)) {
    return {
      id,
      query,
      classification: 'Safety Priority',
      severity: 'High risk',
      safetyAlert:
        'SAFETY WARNING: If the back cover is lifting, screen is separating, or you smell sweet/chemical fumes, stop using and charging immediately — do not puncture or press a swollen battery.',
      measuredObservations,
      reportedSymptoms: ['Excessive device heat or suspected battery swelling'],
      inferredCauses: [
        'Degraded lithium-ion cell or high-resistance charging cable/adapter',
        'Runaway background process, high-brightness 5G usage, or gaming in direct sunlight',
      ],
      safeSteps: [
        'Unplug the charger and remove any thick protective case.',
        'Close heavy apps/games and move the phone to a cool, shaded surface.',
        'Wait for the phone to reach room temperature before resuming use.',
      ],
      recommendedNextAction: 'Inspect the rear glass/frame for any bulge and verify your charger is certified.',
      whenToSeekRepair: 'Immediately if the battery appears swollen, the screen lifts, or overheating persists while idle.',
      followUpQuestions: [
        'Does the overheating happen mainly while charging or during normal standby?',
        'Is there any physical separation around the screen edges or back cover?',
      ],
      source: 'offline-rules',
    };
  }

  // 3. Not charging
  if (/not charging|won't charge|no charge|charger|cable|port/.test(q)) {
    return {
      id,
      query,
      classification: 'Hardware or Software',
      severity: 'Moderate risk',
      measuredObservations,
      reportedSymptoms: ['Device fails to accept or sustain charge'],
      inferredCauses: [
        'Lint/debris packed inside the charging port preventing full plug seating',
        'Faulty USB cable, power brick, or wall outlet',
        'Firmware charging controller lockup or worn charging port/PMIC',
      ],
      safeSteps: [
        'Test a different known-good cable, wall adapter, and outlet.',
        'Inspect the charging port with a flashlight for compacted lint (never use metal pins to scrape; use a dry wooden/plastic toothpick gently).',
        'Restart the device or test wireless charging if your model supports it.',
      ],
      recommendedNextAction: 'Run the Charging Detection check in Live Sensors Lab with an alternate cable.',
      whenToSeekRepair: 'If the cable feels loose in the port, wireless charging works while wired fails, or the port smells burnt.',
      followUpQuestions: [
        'Does the charging icon appear briefly when you wiggle the cable?',
        'Does wireless charging (if supported) work?',
      ],
      source: 'offline-rules',
    };
  }

  // 4. Vibrating but black screen / Screen is black
  if (/black screen|screen is black|vibrating.*not displaying|no display|blank screen/.test(q)) {
    return {
      id,
      query,
      classification: 'Hardware or Software',
      severity: 'High risk',
      measuredObservations,
      reportedSymptoms: ['Device appears powered on (vibrates/rings) or unresponsive with a dark display'],
      inferredCauses: [
        'Display driver or OS UI freeze (recoverable via forced reboot)',
        'OLED/LCD panel damage, loose display flex cable after a drop, or backlight failure',
      ],
      safeSteps: [
        'Charge the phone for at least 15 minutes with a verified charger.',
        'Perform a forced hardware restart (typically Power + Volume Down held for 10–15 seconds on Android, or Vol Up -> Vol Down -> hold Side button on iPhone).',
        'Check if brightness was accidentally set to minimum in bright sunlight.',
      ],
      recommendedNextAction: 'If the phone still vibrates with zero image after a forced restart, avoid opening the chassis yourself.',
      whenToSeekRepair: 'If the phone suffered a drop/impact or forced reboot yields sound/vibration with no display image.',
      followUpQuestions: [
        'Was the device dropped or exposed to pressure recently?',
        'Do you hear notifications or feel haptics when calling the phone?',
      ],
      source: 'offline-rules',
    };
  }

  // 5. Battery drains quickly
  if (/drain|battery.*fast|battery.*quick|battery life/.test(q)) {
    return {
      id,
      query,
      classification: 'Hardware or Software',
      severity: 'Moderate risk',
      measuredObservations,
      reportedSymptoms: ['Rapid battery percentage decrease'],
      inferredCauses: [
        'Background app activity, location polling, or 5G weak-signal searching',
        'High display brightness or 120Hz refresh rate locked on',
        'Chemical aging reducing actual battery full-charge capacity (distinct from current %)',
      ],
      safeSteps: [
        'Review per-app battery usage in system Settings to spot rogue apps.',
        'Lower brightness, enable adaptive refresh rate, and disable unused hotspot/GPS.',
        'Compare drain across two PhoneGuard scans 30 minutes apart.',
      ],
      recommendedNextAction: 'Check Battery Diagnostics on the Dashboard to inspect session drain rate.',
      whenToSeekRepair: 'If the phone shuts down abruptly above 15–20% or battery health status reports degradation.',
      followUpQuestions: [
        'Does the phone shut down unexpectedly before reaching 1%?',
        'Did this start right after an OS update or installing a new app?',
      ],
      source: 'offline-rules',
    };
  }

  // 6. Keeps restarting / bootloop
  if (/restart|reboot|bootloop|crash|shutting down/.test(q)) {
    return {
      id,
      query,
      classification: 'Hardware or Software',
      severity: 'High risk',
      measuredObservations,
      reportedSymptoms: ['Unexpected device restarts or boot loops'],
      inferredCauses: [
        'Critically full internal storage preventing OS write operations',
        'Corrupted recent app update or OS patch',
        'Battery unable to deliver peak voltage under load, or stuck power button',
      ],
      safeSteps: [
        'Check if internal storage is nearly 95–100% full and free up space immediately.',
        'Press the physical Power button firmly to ensure it is not stuck or pinched by a case.',
        'Boot into Safe Mode (Android) to test whether a third-party app triggers the crash.',
      ],
      recommendedNextAction: 'Back up important files immediately while the phone remains stable.',
      whenToSeekRepair: 'If restarts persist in Safe Mode with ample storage and a clean OS state.',
      followUpQuestions: [
        'Does it restart only when unplugged, or even while plugged into wall power?',
        'Is your storage nearly full?',
      ],
      source: 'offline-rules',
    };
  }

  // 7. Touchscreen not responding
  if (/touch|digitizer|ghost touch|unresponsive|freeze/.test(q)) {
    return {
      id,
      query,
      classification: 'Hardware or Software',
      severity: 'Moderate risk',
      measuredObservations,
      reportedSymptoms: ['Touchscreen not registering taps or exhibiting ghost touches'],
      inferredCauses: [
        'Cracked/thick screen protector, moisture film, or static interference from a cheap third-party charger',
        'Temporary UI freeze or failing digitizer flex/panel',
      ],
      safeSteps: [
        'Unplug any third-party charger and wipe the glass clean with a dry microfiber cloth.',
        'Perform a forced restart to rule out a software freeze.',
        'Run the 4x4 Touchscreen Digitizer Test in Live Sensors Lab to map dead zones.',
      ],
      recommendedNextAction: 'Open Live Sensors -> Touchscreen Digitizer Test to identify specific dead grid cells.',
      whenToSeekRepair: 'If specific columns/rows fail consistently after a reboot and without a screen protector.',
      followUpQuestions: [
        'Is the entire screen unresponsive, or only specific zones/edges?',
        'Does it happen only while plugged in to a charger?',
      ],
      source: 'offline-rules',
    };
  }

  // 8. Running slowly / laggy
  if (/slow|lag|sluggish|stutter|freeze|fps/.test(q)) {
    return {
      id,
      query,
      classification: 'Software',
      severity: 'Low risk',
      measuredObservations,
      reportedSymptoms: ['Sluggish animations, app delays, or stuttering'],
      inferredCauses: [
        'Low free storage (<15%) slowing flash memory operations',
        'Excessive background apps exhausting available RAM',
        'Thermal throttling or battery saver limiting CPU clock speed',
      ],
      safeSteps: [
        'Ensure at least 15% of internal storage is free.',
        'Restart the phone once to clear stale background memory.',
        'Check Network Diagnostics if slowness happens mostly while loading online content.',
      ],
      recommendedNextAction: 'Run a Deep Scan to compare your rendering FPS and storage levels.',
      whenToSeekRepair: 'Rarely hardware-related unless accompanied by extreme idle overheating or storage corruption.',
      followUpQuestions: [
        'Is the slowness system-wide or only inside online apps/browsers?',
        'How much free storage remains on the device?',
      ],
      source: 'offline-rules',
    };
  }

  // Default balanced response
  return {
    id,
    query,
    classification: 'Hardware or Software',
    severity: 'Informational',
    measuredObservations,
    reportedSymptoms: [query.trim() || 'General smartphone diagnostic inquiry'],
    inferredCauses: [
      'Could stem from background software load, network latency, storage pressure, or a localized sensor issue',
      'Note: Browser diagnostics cannot inspect internal motherboard components directly without native/bench testing',
    ],
    safeSteps: [
      'Run a Deep Scan from the Dashboard to capture battery, storage, performance, and network readings.',
      'Use Live Sensors Lab to verify touch, audio, camera, and motion sensors directly.',
      'Restart the phone and ensure OS updates are current.',
    ],
    recommendedNextAction: 'Select a specific symptom preset or describe exact behavior (charging, screen, heat, audio, battery).',
    whenToSeekRepair: 'If physical damage, liquid exposure, swollen battery, or repeatable sensor failures occur.',
    followUpQuestions: [
      'When did this symptom first appear, and did anything trigger it (drop, water, update)?',
      'Which subsystem seems most affected (battery, screen, charging, speed, or audio)?',
    ],
    source: 'offline-rules',
  };
}
