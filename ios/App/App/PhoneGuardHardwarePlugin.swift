import Foundation
import Capacitor
import UIKit

@objc(PhoneGuardHardwarePlugin)
public class PhoneGuardHardwarePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhoneGuardHardwarePlugin"
    public let jsName = "PhoneGuardHardware"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getDeviceDiagnostics", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getBatteryDiagnostics", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getStorageDiagnostics", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getThermalDiagnostics", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "triggerVibration", returnType: CAPPluginReturnPromise)
    ]

    @objc func getDeviceDiagnostics(_ call: CAPPluginCall) {
        let device = UIDevice.current
        call.resolve([
            "manufacturer": "Apple",
            "model": device.model,
            "deviceName": device.name,
            "osName": device.systemName,
            "osVersion": device.systemVersion,
            "platform": "ios",
            "logicalCores": ProcessInfo.processInfo.processorCount
        ])
    }

    @objc func getBatteryDiagnostics(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let device = UIDevice.current
            device.isBatteryMonitoringEnabled = true
            let level = device.batteryLevel
            let pct = level >= 0 ? Int(level * 100) : nil
            let isCharging = device.batteryState == .charging || device.batteryState == .full

            var result: [String: Any] = [
                "supported": level >= 0,
                "isCharging": isCharging,
                "chargingSource": isCharging ? "Unknown" : "Battery"
            ]
            if let pct = pct {
                result["levelPercent"] = pct
            }
            call.resolve(result)
        }
    }

    @objc func getStorageDiagnostics(_ call: CAPPluginCall) {
        let url = URL(fileURLWithPath: NSHomeDirectory())
        do {
            let values = try url.resourceValues(forKeys: [.volumeTotalCapacityKey, .volumeAvailableCapacityForImportantUsageKey])
            let total = values.volumeTotalCapacity ?? 0
            let avail = Int(values.volumeAvailableCapacityForImportantUsage ?? 0)
            let used = max(0, total - avail)
            call.resolve([
                "supported": total > 0,
                "scope": "device",
                "totalBytes": total,
                "usedBytes": used,
                "availableBytes": avail
            ])
        } catch {
            call.reject("Unable to read volume storage")
        }
    }

    @objc func getThermalDiagnostics(_ call: CAPPluginCall) {
        let state: String
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: state = "Nominal"
        case .fair: state = "Fair"
        case .serious: state = "Serious"
        case .critical: state = "Critical"
        @unknown default: state = "Nominal"
        }
        call.resolve([
            "supported": true,
            "thermalState": state
        ])
    }

    @objc func triggerVibration(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let generator = UIImpactFeedbackGenerator(style: .heavy)
            generator.prepare()
            generator.impactOccurred()
            call.resolve(["supported": true])
        }
    }
}
