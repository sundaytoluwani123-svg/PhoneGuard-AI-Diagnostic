import { registerPlugin } from '@capacitor/core';
import type {
  BatteryTelemetry,
  DeviceIdentity,
  StorageTelemetry,
  ThermalTelemetry,
} from '../shared-types/index';

export interface PhoneGuardHardwarePlugin {
  getDeviceDiagnostics(): Promise<Partial<DeviceIdentity>>;
  getBatteryDiagnostics(): Promise<Partial<BatteryTelemetry>>;
  getStorageDiagnostics(): Promise<Partial<StorageTelemetry>>;
  getThermalDiagnostics(): Promise<Partial<ThermalTelemetry>>;
  triggerVibration(options: { durationMs: number }): Promise<{ supported: boolean }>;
}

export const PhoneGuardHardware = registerPlugin<PhoneGuardHardwarePlugin>('PhoneGuardHardware');
