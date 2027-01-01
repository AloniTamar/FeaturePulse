package com.featurepulse.internal

import android.util.Log

internal object PulseLog {
    private const val TAG = "FeaturePulse"

    @Volatile var debugEnabled = false

    inline fun d(message: () -> String) {
        if (debugEnabled) print(message())
    }

    /** For setup mistakes, so it is logged without debug mode. */
    fun e(message: String) {
        Log.e(TAG, message)
    }

    fun print(message: String) {
        Log.d(TAG, message)
    }
}
