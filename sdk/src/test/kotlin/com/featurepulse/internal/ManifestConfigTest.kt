package com.featurepulse.internal

import android.os.Bundle
import android.util.Log
import com.featurepulse.PulseConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowLog

@RunWith(RobolectricTestRunner::class)
class ManifestConfigTest {

    private fun metaData(vararg entries: Pair<String, String>) = Bundle().apply {
        entries.forEach { (name, value) -> putString("com.featurepulse.sdk.$name", value) }
    }

    @Test
    fun `server url can be set in the manifest`() {
        val config = manifestConfig(metaData("API_KEY" to "fp_key", "SERVER_URL" to "https://pulse.example.com"), "com.app")
        assertEquals("https://pulse.example.com", config?.serverUrl)
    }

    @Test
    fun `app id defaults to the package name`() {
        val config = manifestConfig(metaData("API_KEY" to "fp_key", "SERVER_URL" to "https://pulse.example.com"), "com.app")
        assertEquals("com.app", config?.appId)
    }

    @Test
    fun `without a server url nothing starts and the log says why`() {
        assertNull(manifestConfig(metaData("API_KEY" to "fp_key"), "com.app"))
        val errors = ShadowLog.getLogsForTag("FeaturePulse").filter { it.type == Log.ERROR }
        assertTrue(errors.toString(), errors.any { it.msg.contains("com.featurepulse.sdk.SERVER_URL") })
    }

    @Test
    fun `a config built in code needs a server url`() {
        val builder = PulseConfig.Builder().setApiKey("fp_key").setAppId("com.app")
        assertThrows(IllegalArgumentException::class.java) { builder.build() }
    }

    @Test
    fun `nothing starts without an api key`() {
        assertNull(manifestConfig(metaData("SERVER_URL" to "https://pulse.example.com"), "com.app"))
        assertNull(manifestConfig(null, "com.app"))
    }
}
