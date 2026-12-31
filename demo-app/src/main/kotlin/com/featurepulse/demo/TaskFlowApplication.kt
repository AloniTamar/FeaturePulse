package com.featurepulse.demo

import android.app.Application
import com.featurepulse.FeaturePulse
import com.featurepulse.PulseConfig

class TaskFlowApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        FeaturePulse.setDebugMode(BuildConfig.DEBUG)
        FeaturePulse.init(
            this,
            PulseConfig.Builder()
                .setApiKey(BuildConfig.FP_API_KEY.ifBlank { "REPLACE_ME" })
                .setAppId(BuildConfig.FP_APP_ID.ifBlank { packageName })
                .setServerUrl(BuildConfig.FP_SERVER_URL)
                .setCountDebugEvents(true)  // the demo is run from debug builds
                .setBatchSize(10)  // small, so results show up quickly in a demo
                .build()
        )
    }
}
