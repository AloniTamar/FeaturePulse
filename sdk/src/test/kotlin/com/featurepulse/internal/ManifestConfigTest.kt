package com.featurepulse.internal

import android.os.Bundle
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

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
    fun `without a server url the default stays`() {
        val config = manifestConfig(metaData("API_KEY" to "fp_key"), "com.app")
        assertEquals("com.app", config?.appId)
        assertEquals(true, config?.serverUrl?.startsWith("https://"))
    }

    @Test
    fun `nothing starts without an api key`() {
        assertNull(manifestConfig(metaData("SERVER_URL" to "https://pulse.example.com"), "com.app"))
        assertNull(manifestConfig(null, "com.app"))
    }
}
