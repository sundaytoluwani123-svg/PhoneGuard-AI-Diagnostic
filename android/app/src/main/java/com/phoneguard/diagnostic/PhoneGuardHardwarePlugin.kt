package com.phoneguard.diagnostic

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PhoneGuardHardware")
class PhoneGuardHardwarePlugin : Plugin() {

    @PluginMethod
    fun getDeviceDiagnostics(call: PluginCall) {
        val ret = JSObject()
        ret.put("manufacturer", Build.MANUFACTURER)
        ret.put("model", Build.MODEL)
        ret.put("deviceName", "${Build.MANUFACTURER} ${Build.MODEL}")
        ret.put("osName", "Android")
        ret.put("osVersion", Build.VERSION.RELEASE)
        ret.put("platform", "android")
        ret.put("logicalCores", Runtime.getRuntime().availableProcessors())
        call.resolve(ret)
    }

    @PluginMethod
    fun getBatteryDiagnostics(call: PluginCall) {
        val intentFilter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
        val batteryStatus = context.registerReceiver(null, intentFilter)
        if (batteryStatus == null) {
            call.reject("Battery broadcast unavailable")
            return
        }

        val level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
        val pct = if (level >= 0 && scale > 0) (level * 100) / scale else -1

        val status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL

        val plugged = batteryStatus.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1)
        val source = when (plugged) {
            BatteryManager.BATTERY_PLUGGED_AC -> "AC"
            BatteryManager.BATTERY_PLUGGED_USB -> "USB"
            BatteryManager.BATTERY_PLUGGED_WIRELESS -> "Wireless"
            else -> if (isCharging) "Unknown" else "Battery"
        }

        val tempTenths = batteryStatus.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1)
        val tempC = if (tempTenths > 0) tempTenths / 10.0 else null
        val voltageMv = batteryStatus.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1)

        val healthInt = batteryStatus.getIntExtra(BatteryManager.EXTRA_HEALTH, -1)
        val healthStatus = when (healthInt) {
            BatteryManager.BATTERY_HEALTH_GOOD -> "Good"
            BatteryManager.BATTERY_HEALTH_OVERHEAT -> "Overheat"
            BatteryManager.BATTERY_HEALTH_DEAD -> "Dead"
            BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "Over Voltage"
            BatteryManager.BATTERY_HEALTH_COLD -> "Cold"
            else -> "Unknown"
        }

        val ret = JSObject()
        ret.put("supported", true)
        if (pct >= 0) ret.put("levelPercent", pct)
        ret.put("isCharging", isCharging)
        ret.put("chargingSource", source)
        if (tempC != null) ret.put("temperatureCelsius", tempC)
        if (voltageMv > 0) ret.put("voltageMv", voltageMv)
        ret.put("healthStatus", healthStatus)
        call.resolve(ret)
    }

    @PluginMethod
    fun getStorageDiagnostics(call: PluginCall) {
        val path = Environment.getDataDirectory()
        val stat = StatFs(path.path)
        val totalBytes = stat.blockCountLong * stat.blockSizeLong
        val availableBytes = stat.availableBlocksLong * stat.blockSizeLong
        val usedBytes = totalBytes - availableBytes

        val ret = JSObject()
        ret.put("supported", true)
        ret.put("scope", "device")
        ret.put("totalBytes", totalBytes)
        ret.put("usedBytes", usedBytes)
        ret.put("availableBytes", availableBytes)
        call.resolve(ret)
    }

    @PluginMethod
    fun getThermalDiagnostics(call: PluginCall) {
        val ret = JSObject()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
            val state = when (pm.currentThermalStatus) {
                PowerManager.THERMAL_STATUS_NONE,
                PowerManager.THERMAL_STATUS_LIGHT -> "Nominal"
                PowerManager.THERMAL_STATUS_MODERATE -> "Fair"
                PowerManager.THERMAL_STATUS_SEVERE -> "Serious"
                PowerManager.THERMAL_STATUS_CRITICAL,
                PowerManager.THERMAL_STATUS_EMERGENCY,
                PowerManager.THERMAL_STATUS_SHUTDOWN -> "Critical"
                else -> "Nominal"
            }
            ret.put("supported", true)
            ret.put("thermalState", state)
        } else {
            ret.put("supported", false)
            ret.put("thermalState", "Unavailable")
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun triggerVibration(call: PluginCall) {
        val duration = call.getInt("durationMs", 160)?.toLong() ?: 160L
        val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator?
        }

        val supported = vibrator?.hasVibrator() == true
        if (supported) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(duration)
            }
        }
        val ret = JSObject()
        ret.put("supported", supported)
        call.resolve(ret)
    }
}
