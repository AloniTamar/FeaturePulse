package com.featurepulse.internal

import android.util.Log

internal object PulseLog {
    private const val TAG = "FeaturePulse"

    @Volatile var debugEnabled = false

    inline fun d(message: () -> String) {
        if (debugEnabled) print(message())
    }

    fun print(message: String) {
        Log.d(TAG, message)
    }
}
