package com.phoneguard.diagnostic

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(PhoneGuardHardwarePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
