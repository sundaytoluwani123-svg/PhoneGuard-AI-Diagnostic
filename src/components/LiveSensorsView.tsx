import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Camera,
  CheckCircle2,
  Compass,
  Flashlight,
  Grid3X3,
  Keyboard,
  Mic,
  Monitor,
  Smartphone,
  Sun,
  Vibrate,
  Volume2,
} from 'lucide-react';
import type { SensorResultRecord, SensorTestStatus } from '../../packages/shared-types/index';
import { collectBatteryTelemetry, triggerDeviceVibration } from '../platform/hardwareBridge';

interface LiveSensorsViewProps {
  sensorResults: SensorResultRecord[];
  onSaveSensorResult: (record: SensorResultRecord) => void;
}

const DISPLAY_COLORS = [
  { name: 'Red', bg: '#EF4444', fg: '#FFFFFF' },
  { name: 'Green', bg: '#22C55E', fg: '#090D16' },
  { name: 'Blue', bg: '#3B82F6', fg: '#FFFFFF' },
  { name: 'White', bg: '#FFFFFF', fg: '#090D16' },
  { name: 'Black', bg: '#000000', fg: '#FFFFFF' },
];

export const LiveSensorsView: React.FC<LiveSensorsViewProps> = ({ sensorResults, onSaveSensorResult }) => {
  // Touchscreen 4x4 grid (1..16)
  const [touchedCells, setTouchedCells] = useState<number[]>([]);
  const [activePointers, setActivePointers] = useState<Set<number>>(new Set());
  const [maxMultitouch, setMaxMultitouch] = useState(0);

  // Motion & Orientation
  const [motionActive, setMotionActive] = useState(false);
  const [orientation, setOrientation] = useState<{ alpha: number | null; beta: number | null; gamma: number | null }>({
    alpha: null,
    beta: null,
    gamma: null,
  });
  const [accel, setAccel] = useState<{ x: number | null; y: number | null; z: number | null }>({
    x: null,
    y: null,
    z: null,
  });

  // Audio / Mic / Camera
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number | null>(null);

  const [cameraMode, setCameraMode] = useState<'user' | 'environment' | null>(null);
  const [torchSupported, setTorchSupported] = useState<boolean | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);

  // Display Color Fullscreen test
  const [displayTestIndex, setDisplayTestIndex] = useState<number | null>(null);

  // Key / Physical button test
  const [listeningKeys, setListeningKeys] = useState(false);
  const [lastKeyPressed, setLastKeyPressed] = useState<string | null>(null);

  // Ambient Light / Proximity / Charging info messages
  const [sensorNotes, setSensorNotes] = useState<Record<string, string>>({});

  const getStatus = (sensorId: string): SensorTestStatus => {
    return sensorResults.find((r) => r.sensorId === sensorId)?.status ?? 'Not tested';
  };

  const recordResult = (sensorId: string, name: string, status: SensorTestStatus, detail: string) => {
    onSaveSensorResult({
      sensorId,
      name,
      status,
      detail,
      testedAt: new Date().toISOString(),
    });
  };

  // Cleanup camera & mic on unmount
  useEffect(() => {
    return () => {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
    };
  }, []);

  // Motion sensors listener
  useEffect(() => {
    if (!motionActive) return;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null && e.beta === null && e.gamma === null) return;
      setOrientation({
        alpha: e.alpha !== null ? Number(e.alpha.toFixed(1)) : null,
        beta: e.beta !== null ? Number(e.beta.toFixed(1)) : null,
        gamma: e.gamma !== null ? Number(e.gamma.toFixed(1)) : null,
      });
    };

    const handleMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      setAccel({
        x: a.x !== null ? Number(a.x.toFixed(2)) : null,
        y: a.y !== null ? Number(a.y.toFixed(2)) : null,
        z: a.z !== null ? Number(a.z.toFixed(2)) : null,
      });
    };

    window.addEventListener('deviceorientation', handleOrientation);
    window.addEventListener('devicemotion', handleMotion);

    const checkTimer = window.setTimeout(() => {
      // Honest check: if after 1.5s no event fired, let user know desktop browsers don't emit hardware IMU events
      setOrientation((curr) => {
        if (curr.alpha === null && curr.beta === null && curr.gamma === null) {
          recordResult(
            'gyroscope',
            'Gyroscope & Orientation',
            'Unsupported',
            'No motion sensor events received (typical on desktop browsers without IMU hardware).',
          );
          recordResult('accelerometer', 'Accelerometer', 'Unsupported', 'No accelerometer events emitted by this browser.');
          recordResult('compass', 'Compass (Magnetometer)', 'Unsupported', 'Absolute heading unavailable.');
        } else {
          recordResult('gyroscope', 'Gyroscope & Orientation', 'Passed', 'Live orientation axes responding.');
          recordResult('accelerometer', 'Accelerometer', 'Passed', 'Acceleration vector active.');
          recordResult('compass', 'Compass (Magnetometer)', 'Passed', 'Alpha heading telemetry received.');
        }
        return curr;
      });
    }, 1400);

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener('devicemotion', handleMotion);
      window.clearTimeout(checkTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionActive]);

  // Key / Physical button listener
  useEffect(() => {
    if (!listeningKeys) return;
    const onKey = (e: KeyboardEvent) => {
      setLastKeyPressed(e.key || e.code);
      recordResult('buttons', 'Physical / Key Input', 'Passed', `Detected key event: ${e.key || e.code}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listeningKeys]);

  const handleTouchCell = (cellNumber: number, pointerId?: number) => {
    if (pointerId !== undefined) {
      setActivePointers((prev) => {
        const next = new Set(prev);
        next.add(pointerId);
        setMaxMultitouch((m) => Math.max(m, next.size));
        return next;
      });
    }
    setTouchedCells((prev) => {
      if (prev.includes(cellNumber)) return prev;
      const updated = [...prev, cellNumber];
      if (updated.length === 16) {
        recordResult('touchscreen', 'Touchscreen Digitizer', 'Passed', 'All 16 digitizer grid cells responded.');
        recordResult(
          'multitouch',
          'Multitouch Tracking',
          maxMultitouch >= 2 ? 'Passed' : 'User confirmation required',
          maxMultitouch >= 2
            ? `Detected ${maxMultitouch} simultaneous touch pointers.`
            : 'Single-pointer grid completed; use two fingers simultaneously to verify multitouch.',
        );
      }
      return updated;
    });
  };

  const handleVibrationTest = async () => {
    const ok = await triggerDeviceVibration([160, 80, 160]);
    if (!ok) {
      recordResult(
        'vibration',
        'Vibration Motor',
        'Unsupported',
        'Web Vibration API is not supported on this device/browser (e.g., iOS Safari or Desktop).',
      );
    } else {
      recordResult(
        'vibration',
        'Vibration Motor',
        'User confirmation required',
        'Vibration pulse triggered. Confirm below whether you felt the motor.',
      );
    }
  };

  const startMotionSensors = async () => {
    try {
      const devOrient = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof devOrient?.requestPermission === 'function') {
        const perm = await devOrient.requestPermission();
        if (perm !== 'granted') {
          recordResult('gyroscope', 'Gyroscope & Orientation', 'Permission denied', 'Motion permission denied by user.');
          return;
        }
      }
      setMotionActive(true);
    } catch {
      recordResult('gyroscope', 'Gyroscope & Orientation', 'Unsupported', 'Motion sensor permission API unavailable.');
    }
  };

  const handleSpeakerTest = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
      recordResult('speaker', 'Speaker Audio Output', 'User confirmation required', 'Played 523Hz/659Hz tone. Confirm audibility.');
    } catch {
      recordResult('speaker', 'Speaker Audio Output', 'Unsupported', 'Web Audio API unavailable.');
    }
  };

  const handleMicToggle = async () => {
    if (micActive) {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      setMicActive(false);
      setMicLevel(0);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      recordResult('microphone', 'Microphone Input', 'Unsupported', 'MediaDevices API unavailable.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicActive(true);
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        micRafRef.current = requestAnimationFrame(loop);
      };
      loop();
      recordResult('microphone', 'Microphone Input', 'User confirmation required', 'Speak near microphone and confirm input meter responds.');
    } catch (err) {
      const denied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      recordResult(
        'microphone',
        'Microphone Input',
        denied ? 'Permission denied' : 'Unsupported',
        denied ? 'Microphone access denied by user.' : 'No working microphone device found.',
      );
    }
  };

  const startCamera = async (facing: 'user' | 'environment') => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    setTorchOn(false);
    setTorchSupported(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      recordResult(`camera-${facing}`, facing === 'user' ? 'Front Camera' : 'Rear Camera', 'Unsupported', 'Camera API unavailable.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
      camStreamRef.current = stream;
      setCameraMode(facing);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      setTorchSupported(Boolean(caps?.torch));
      recordResult(
        `camera-${facing}`,
        facing === 'user' ? 'Front Camera' : 'Rear Camera',
        'User confirmation required',
        'Camera stream active. Confirm clear preview below.',
      );
    } catch (err) {
      const denied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      recordResult(
        `camera-${facing}`,
        facing === 'user' ? 'Front Camera' : 'Rear Camera',
        denied ? 'Permission denied' : 'Unsupported',
        denied ? 'Camera permission denied.' : 'Camera device unavailable.',
      );
    }
  };

  const stopCamera = () => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    setCameraMode(null);
    setTorchOn(false);
  };

  const toggleFlashlight = async () => {
    const track = camStreamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) {
      recordResult(
        'flashlight',
        'Flashlight / Torch',
        'Unsupported',
        'Torch hardware control is not exposed by this browser or requires rear camera native plugin.',
      );
      return;
    }
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as unknown as MediaTrackConstraintSet] });
      setTorchOn(next);
      recordResult('flashlight', 'Flashlight / Torch', 'User confirmation required', 'Confirm whether rear LED flashlight illuminated.');
    } catch {
      recordResult('flashlight', 'Flashlight / Torch', 'Unsupported', 'Torch constraint rejected by device driver.');
    }
  };

  const testAmbientLightOrProximity = (sensorType: 'ambient-light' | 'proximity') => {
    if (sensorType === 'ambient-light') {
      const AmbientLight = (window as unknown as { AmbientLightSensor?: new () => { illuminance?: number; start: () => void; stop: () => void; addEventListener: (e: string, cb: () => void) => void } }).AmbientLightSensor;
      if (!AmbientLight) {
        setSensorNotes((p) => ({ ...p, 'ambient-light': 'AmbientLightSensor API is restricted by browser security policy.' }));
        recordResult('ambient-light', 'Ambient Light Sensor', 'Unsupported', 'Browser blocks Generic Sensor AmbientLightSensor API.');
        return;
      }
      try {
        const sensor = new AmbientLight();
        sensor.addEventListener('reading', () => {
          setSensorNotes((p) => ({ ...p, 'ambient-light': `Measured illuminance: ${sensor.illuminance ?? '--'} lux` }));
          recordResult('ambient-light', 'Ambient Light Sensor', 'Passed', `Illuminance ${sensor.illuminance} lux`);
          sensor.stop();
        });
        sensor.addEventListener('error', () => {
          recordResult('ambient-light', 'Ambient Light Sensor', 'Permission denied', 'Ambient light sensor permission denied.');
        });
        sensor.start();
      } catch {
        recordResult('ambient-light', 'Ambient Light Sensor', 'Unsupported', 'Ambient light sensor unavailable.');
      }
    } else {
      setSensorNotes((p) => ({ ...p, proximity: 'Hardware proximity sensors are not exposed to standard web browsers; supported via native Capacitor plugin.' }));
      recordResult('proximity', 'Proximity Sensor', 'Unsupported', 'Requires native Android/iOS runtime.');
    }
  };

  const testChargingDetection = async () => {
    const bat = await collectBatteryTelemetry();
    if (!bat.supported) {
      setSensorNotes((p) => ({ ...p, charging: bat.note }));
      recordResult('charging', 'Charging Detection', 'Unsupported', bat.note);
      return;
    }
    const msg = `Charge: ${bat.levelPercent ?? '--'}% · Status: ${bat.isCharging ? 'Charging' : 'Discharging'}`;
    setSensorNotes((p) => ({ ...p, charging: msg }));
    recordResult('charging', 'Charging Detection', 'Passed', msg);
  };

  const statusTone = (status: SensorTestStatus) => {
    switch (status) {
      case 'Passed':
        return 'text-[#22C55E]';
      case 'Potential issue':
        return 'text-[#F59E0B]';
      case 'Permission denied':
        return 'text-[#EF4444]';
      case 'User confirmation required':
        return 'text-[#38BDF8]';
      case 'Unsupported':
        return 'text-slate-400';
      default:
        return 'text-slate-500 dark:text-[#94A3B8]';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Live Sensors Lab
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#94A3B8]">
          Interactive hardware verification. Permissions are requested only when you start each test; unsupported
          sensors are reported honestly.
        </p>
      </div>

      {/* Top Grid: Vibration + Touchscreen Digitizer + Gyroscope (matches mockup) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Vibration Motor */}
        <section className="rounded-3xl pg-card p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Vibrate className="w-5 h-5 text-[#38BDF8]" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Vibration Motor</h2>
              </div>
              <span className={`text-xs font-semibold ${statusTone(getStatus('vibration'))}`}>
                {getStatus('vibration')}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-[#94A3B8]">
              Triggers a short dual-pulse haptic pattern to verify your vibration motor.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleVibrationTest}
              className="w-full rounded-xl bg-[#38BDF8] px-4 py-3 min-h-[44px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] transition-colors cursor-pointer"
            >
              Test Vibration
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => recordResult('vibration', 'Vibration Motor', 'Passed', 'User confirmed haptic vibration felt.')}
                className="rounded-xl border border-emerald-500/30 py-2 min-h-[40px] text-xs font-semibold text-[#22C55E] hover:bg-emerald-500/10 cursor-pointer"
              >
                Felt It (Pass)
              </button>
              <button
                type="button"
                onClick={() => recordResult('vibration', 'Vibration Motor', 'Potential issue', 'User reported no vibration felt.')}
                className="rounded-xl border border-amber-500/30 py-2 min-h-[40px] text-xs font-semibold text-[#F59E0B] hover:bg-amber-500/10 cursor-pointer"
              >
                No Vibration
              </button>
            </div>
          </div>
        </section>

        {/* Touchscreen Digitizer 4x4 Grid */}
        <section className="rounded-3xl pg-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Grid3X3 className="w-5 h-5 text-[#38BDF8]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Touchscreen Digitizer</h2>
            </div>
            <span className={`text-xs font-semibold ${statusTone(getStatus('touchscreen'))}`}>
              {getStatus('touchscreen')}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Tap all 16 grid cells ({touchedCells.length}/16) to check for dead touch zones · Max pointers:{' '}
            <span className="font-mono tabular-nums">{maxMultitouch}</span>
          </p>

          <div
            className="grid grid-cols-4 gap-2 touch-none select-none"
            onPointerUp={(e) =>
              setActivePointers((prev) => {
                const next = new Set(prev);
                next.delete(e.pointerId);
                return next;
              })
            }
          >
            {Array.from({ length: 16 }, (_, i) => i + 1).map((cell) => {
              const lit = touchedCells.includes(cell);
              return (
                <button
                  key={cell}
                  type="button"
                  aria-label={`Touch grid cell ${cell}`}
                  onPointerDown={(e) => handleTouchCell(cell, e.pointerId)}
                  onClick={() => handleTouchCell(cell)}
                  className={`h-11 rounded-xl font-mono text-sm font-bold tabular-nums transition-all cursor-pointer ${
                    lit
                      ? 'bg-[#00E5FF] text-[#090D16] shadow-sm'
                      : 'bg-slate-100 dark:bg-[#090D16] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E2D42] hover:border-[#38BDF8]/50'
                  }`}
                >
                  {cell}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setTouchedCells([]);
                setMaxMultitouch(0);
              }}
              className="text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white cursor-pointer py-1"
            >
              Reset Grid
            </button>
            <button
              type="button"
              onClick={() =>
                recordResult('touchscreen', 'Touchscreen Digitizer', 'Potential issue', `Only ${touchedCells.length}/16 cells responded.`)
              }
              className="text-[#F59E0B] hover:underline cursor-pointer py-1"
            >
              Flag Dead Spot
            </button>
          </div>
        </section>

        {/* Gyroscope & Orientation */}
        <section className="rounded-3xl pg-card p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Compass className="w-5 h-5 text-[#38BDF8]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Gyroscope / Tilt</h2>
            </div>
            <span className={`text-xs font-semibold ${statusTone(getStatus('gyroscope'))}`}>
              {getStatus('gyroscope')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div className="flex items-center justify-center py-2">
              <div
                className="w-16 h-28 rounded-2xl border-2 border-[#38BDF8] bg-[#38BDF8]/10 flex items-center justify-center transition-transform duration-150"
                style={{
                  transform: `perspective(240px) rotateX(${Math.max(-35, Math.min(35, orientation.beta ?? 12))}deg) rotateY(${Math.max(-35, Math.min(35, orientation.gamma ?? -14))}deg)`,
                }}
              >
                <Smartphone className="w-7 h-7 text-[#00E5FF]" />
              </div>
            </div>
            <div className="space-y-1.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between rounded-lg bg-slate-100 dark:bg-[#090D16] px-2.5 py-1.5">
                <span className="text-slate-500">α Alpha</span>
                <span className="text-[#38BDF8] font-bold">{orientation.alpha !== null ? `${orientation.alpha}°` : '--'}</span>
              </div>
              <div className="flex justify-between rounded-lg bg-slate-100 dark:bg-[#090D16] px-2.5 py-1.5">
                <span className="text-slate-500">β Beta</span>
                <span className="text-[#38BDF8] font-bold">{orientation.beta !== null ? `${orientation.beta}°` : '--'}</span>
              </div>
              <div className="flex justify-between rounded-lg bg-slate-100 dark:bg-[#090D16] px-2.5 py-1.5">
                <span className="text-slate-500">γ Gamma</span>
                <span className="text-[#38BDF8] font-bold">{orientation.gamma !== null ? `${orientation.gamma}°` : '--'}</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#94A3B8]">
            Accel (m/s²): X {accel.x ?? '--'} · Y {accel.y ?? '--'} · Z {accel.z ?? '--'}
          </div>

          <button
            type="button"
            onClick={startMotionSensors}
            className="w-full rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-4 py-2.5 min-h-[44px] text-xs font-bold text-sky-700 dark:text-[#38BDF8] hover:bg-[#38BDF8]/20 cursor-pointer"
          >
            {motionActive ? 'Motion Sensors Listening' : 'Start Motion & Gyroscope Test'}
          </button>
        </section>
      </div>

      {/* Audio, Camera, Display & Remaining Hardware Sensors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Speaker & Microphone */}
        <section className="rounded-3xl pg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Volume2 className="w-5 h-5 text-[#38BDF8]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Speaker &amp; Microphone</h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Speaker: <strong className={statusTone(getStatus('speaker'))}>{getStatus('speaker')}</strong> · Mic:{' '}
              <strong className={statusTone(getStatus('microphone'))}>{getStatus('microphone')}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 p-4 space-y-3">
              <button
                type="button"
                onClick={handleSpeakerTest}
                className="w-full rounded-xl bg-[#38BDF8] py-2.5 min-h-[44px] text-xs font-bold text-[#090D16] hover:bg-[#00E5FF] cursor-pointer"
              >
                Play Test Chime
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => recordResult('speaker', 'Speaker Audio Output', 'Passed', 'User confirmed audible tone.')}
                  className="flex-1 rounded-lg border border-emerald-500/30 py-1.5 text-xs font-semibold text-[#22C55E] cursor-pointer"
                >
                  Heard
                </button>
                <button
                  type="button"
                  onClick={() => recordResult('speaker', 'Speaker Audio Output', 'Potential issue', 'User could not hear test tone.')}
                  className="flex-1 rounded-lg border border-amber-500/30 py-1.5 text-xs font-semibold text-[#F59E0B] cursor-pointer"
                >
                  No Sound
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 p-4 space-y-3">
              <button
                type="button"
                onClick={handleMicToggle}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 py-2.5 min-h-[44px] text-xs font-bold text-sky-700 dark:text-[#38BDF8] cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>{micActive ? 'Stop Microphone' : 'Test Microphone'}</span>
              </button>
              <div className="h-2.5 rounded-full bg-slate-300 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#22C55E] transition-all duration-75"
                  style={{ width: `${micLevel}%` }}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => recordResult('microphone', 'Microphone Input', 'Passed', 'User confirmed mic level reacted.')}
                  className="flex-1 rounded-lg border border-emerald-500/30 py-1.5 text-xs font-semibold text-[#22C55E] cursor-pointer"
                >
                  Works
                </button>
                <button
                  type="button"
                  onClick={() => recordResult('microphone', 'Microphone Input', 'Potential issue', 'User flagged microphone level issue.')}
                  className="flex-1 rounded-lg border border-amber-500/30 py-1.5 text-xs font-semibold text-[#F59E0B] cursor-pointer"
                >
                  Issue
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Cameras, Flashlight & Screen Dead Pixel Test */}
        <section className="rounded-3xl pg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Camera className="w-5 h-5 text-[#38BDF8]" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Cameras, Torch &amp; Display</h2>
            </div>
            <span className={`text-xs font-semibold ${statusTone(getStatus('display'))}`}>
              Display: {getStatus('display')}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => startCamera('user')}
              className="rounded-xl bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-[#1E2D42] px-3.5 py-2 min-h-[44px] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#38BDF8] cursor-pointer"
            >
              Front Camera
            </button>
            <button
              type="button"
              onClick={() => startCamera('environment')}
              className="rounded-xl bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-[#1E2D42] px-3.5 py-2 min-h-[44px] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#38BDF8] cursor-pointer"
            >
              Rear Camera
            </button>
            <button
              type="button"
              onClick={toggleFlashlight}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-[#1E2D42] px-3.5 py-2 min-h-[44px] text-xs font-semibold text-slate-800 dark:text-white hover:border-[#38BDF8] cursor-pointer"
            >
              <Flashlight className="w-4 h-4 text-[#F59E0B]" />
              <span>{torchOn ? 'Turn Torch Off' : 'Test Flashlight'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDisplayTestIndex(0)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 py-2 min-h-[44px] text-xs font-bold text-[#090D16] hover:bg-[#00E5FF] cursor-pointer"
            >
              <Monitor className="w-4 h-4" />
              <span>Dead Pixel Screen Test</span>
            </button>
          </div>

          {cameraMode && (
            <div className="rounded-2xl overflow-hidden bg-black relative">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-44 object-cover" />
              <div className="p-2.5 bg-slate-900/90 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    recordResult(
                      `camera-${cameraMode}`,
                      cameraMode === 'user' ? 'Front Camera' : 'Rear Camera',
                      'Passed',
                      'Camera preview confirmed.',
                    );
                    stopCamera();
                  }}
                  className="rounded-lg bg-[#22C55E] px-3 py-1.5 font-bold text-[#090D16] cursor-pointer"
                >
                  Confirm Clear (Pass)
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-lg border border-slate-600 px-3 py-1.5 text-slate-200 cursor-pointer"
                >
                  Close Camera
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => testAmbientLightOrProximity('ambient-light')}
              className="rounded-xl border border-slate-200 dark:border-[#1E2D42] p-2.5 text-left hover:border-[#38BDF8] cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Sun className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Light Sensor</span>
              </div>
              <div className={`mt-1 text-[11px] ${statusTone(getStatus('ambient-light'))}`}>
                {getStatus('ambient-light')}
              </div>
            </button>

            <button
              type="button"
              onClick={() => testAmbientLightOrProximity('proximity')}
              className="rounded-xl border border-slate-200 dark:border-[#1E2D42] p-2.5 text-left hover:border-[#38BDF8] cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Activity className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Proximity</span>
              </div>
              <div className={`mt-1 text-[11px] ${statusTone(getStatus('proximity'))}`}>{getStatus('proximity')}</div>
            </button>

            <button
              type="button"
              onClick={testChargingDetection}
              className="rounded-xl border border-slate-200 dark:border-[#1E2D42] p-2.5 text-left hover:border-[#38BDF8] cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <BatteryCharging className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Charging</span>
              </div>
              <div className={`mt-1 text-[11px] ${statusTone(getStatus('charging'))}`}>{getStatus('charging')}</div>
            </button>

            <button
              type="button"
              onClick={() => setListeningKeys((v) => !v)}
              className="rounded-xl border border-slate-200 dark:border-[#1E2D42] p-2.5 text-left hover:border-[#38BDF8] cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Keyboard className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Buttons</span>
              </div>
              <div className={`mt-1 text-[11px] ${statusTone(getStatus('buttons'))}`}>
                {listeningKeys ? lastKeyPressed ?? 'Press any key' : getStatus('buttons')}
              </div>
            </button>
          </div>

          {Object.values(sensorNotes).length > 0 && (
            <div className="text-xs text-slate-500 dark:text-[#94A3B8] space-y-1">
              {Object.entries(sensorNotes).map(([k, note]) => (
                <div key={k}>• {note}</div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Fullscreen Dead Pixel & Screen Color Test Overlay */}
      {displayTestIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen screen color test"
          style={{
            backgroundColor: DISPLAY_COLORS[displayTestIndex].bg,
            color: DISPLAY_COLORS[displayTestIndex].fg,
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-between p-8"
        >
          <div className="text-sm font-bold px-4 py-2 rounded-xl bg-black/40 text-white">
            Color {displayTestIndex + 1} / {DISPLAY_COLORS.length}: {DISPLAY_COLORS[displayTestIndex].name} — Inspect
            screen for dead or stuck pixels
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (displayTestIndex < DISPLAY_COLORS.length - 1) {
                  setDisplayTestIndex(displayTestIndex + 1);
                } else {
                  recordResult('display', 'Screen Color & Dead Pixels', 'Passed', 'User inspected R/G/B/W/B fills without dead pixels.');
                  setDisplayTestIndex(null);
                }
              }}
              className="rounded-xl bg-black/75 text-white px-5 py-3 min-h-[44px] text-sm font-bold border border-white/25 cursor-pointer"
            >
              {displayTestIndex < DISPLAY_COLORS.length - 1 ? 'Next Color' : 'No Dead Pixels (Pass)'}
            </button>
            <button
              type="button"
              onClick={() => {
                recordResult('display', 'Screen Color & Dead Pixels', 'Potential issue', `User flagged pixel anomaly on ${DISPLAY_COLORS[displayTestIndex].name} fill.`);
                setDisplayTestIndex(null);
              }}
              className="rounded-xl bg-[#EF4444] text-white px-5 py-3 min-h-[44px] text-sm font-bold cursor-pointer"
            >
              Report Spot
            </button>
            <button
              type="button"
              onClick={() => setDisplayTestIndex(null)}
              className="rounded-xl bg-black/50 text-white px-4 py-3 min-h-[44px] text-sm font-semibold cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Summary of Logged Sensor Results */}
      {sensorResults.length > 0 && (
        <section className="rounded-2xl pg-card p-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            Recorded Sensor Lab Results
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {sensorResults.map((res) => (
              <div
                key={res.sensorId}
                className="rounded-xl bg-slate-100 dark:bg-[#090D16]/70 px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100 truncate">{res.name}</span>
                <span className={`font-semibold shrink-0 ${statusTone(res.status)}`}>{res.status}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
