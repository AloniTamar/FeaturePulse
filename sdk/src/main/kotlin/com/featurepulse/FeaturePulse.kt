// sdk/src/main/kotlin/com/featurepulse/FeaturePulse.kt
package com.featurepulse

import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import com.featurepulse.internal.PulseLog
import com.featurepulse.internal.buffer.BufferPersistence
import com.featurepulse.internal.buffer.EventBuffer
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.lifecycle.ActivityTracker
import com.featurepulse.internal.session.SessionManager
import com.featurepulse.internal.sync.ApiClient
import com.featurepulse.internal.sync.SyncWorker
import com.featurepulse.internal.tracking.EventRecorder
import com.featurepulse.internal.tracking.VisibilityTracker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.UUID

object FeaturePulse {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private lateinit var config: PulseConfig
    private lateinit var buffer: EventBuffer
    private lateinit var persistence: BufferPersistence
    private lateinit var sessionManager: SessionManager
    private lateinit var eventRecorder: EventRecorder
    private lateinit var visibilityTracker: VisibilityTracker
    private lateinit var apiClient: ApiClient
    private lateinit var discoveries: DiscoveryQueue

    @Volatile private var initialized = false
    @Volatile private var paused = false
    @Volatile private var rules = IgnoreRules()

    // Must not exceed what the server accepts comfortably in one request (2 MB body limit)
    private const val DISCOVER_CHUNK = 200

    @JvmStatic
    fun init(application: Application) =
        init(application, PulseConfig.Builder()
            .setApiKey("REPLACE_ME")
            .setAppId(application.packageName)
            .build())

    @JvmStatic
    @Synchronized
    fun init(application: Application, config: PulseConfig) {
        if (initialized) return
        this.config = config
        if (!config.enabled) {
            initialized = true
            return
        }

        val deviceId = getOrCreateDeviceId(application)

        buffer       = EventBuffer(config.batchSize)
        persistence  = BufferPersistence(application)
        sessionManager = SessionManager()
        apiClient    = ApiClient(config)

        // Restore events buffered before last kill
        persistence.load().forEach { buffer.add(it) }

        discoveries = DiscoveryQueue(application)
        // Rules set through ignore()/ignoreScreen() before init are kept
        config.excludedScreens.forEach { rules.ignoreScreen(it) }
        val screens = ScreenRegistry()
        val isActive = { !paused }

        eventRecorder = EventRecorder(buffer, sessionManager, deviceId, screens, rules, discoveries, isActive)

        visibilityTracker = VisibilityTracker(
            minDurationMs = config.minImpressionDurationMs
        ) { view -> eventRecorder.recordImpression(view) }

        val activityTracker = ActivityTracker(
            screens, rules, discoveries, eventRecorder, visibilityTracker, scope, isActive
        )
        application.registerActivityLifecycleCallbacks(activityTracker)

        application.registerComponentCallbacks(object : ComponentCallbacks2 {
            override fun onTrimMemory(level: Int) {
                if (::buffer.isInitialized && ::persistence.isInitialized) {
                    persistence.save(buffer.peek())
                }
            }
            override fun onConfigurationChanged(newConfig: Configuration) {}
            override fun onLowMemory() {}
        })

        try {
            SyncWorker.schedule(application, config)
        } catch (_: IllegalStateException) {
            // WorkManager not initialized — expected in unit test environments
        }
        initialized = true
        PulseLog.d { "Initialized with appId: ${config.appId}" }
    }

    @JvmStatic fun pause()   { paused = true }
    @JvmStatic fun resume()  { paused = false }
    @JvmStatic fun disable() {
        if (!initialized) return
        paused = true
        // Also reached when config.enabled is false, where nothing was set up
        if (::buffer.isInitialized) { buffer.clear(); persistence.clear(); discoveries.clear() }
    }

    @JvmStatic
    fun flush() {
        if (!initialized) return
        scope.launch { flushSuspending() }
    }

    /**
     * Suspends until the in-flight batch send completes, reporting whether it succeeded.
     * Used by [com.featurepulse.internal.sync.SyncWorker] so WorkManager's retry/backoff
     * actually reflects the real network outcome instead of returning immediately.
     */
    internal suspend fun flushSuspending(): Boolean {
        if (!initialized || !::buffer.isInitialized) return true
        // Features first: the server can only attach events to a feature it knows about
        try {
            discoveries.pending().chunked(DISCOVER_CHUNK).forEach { chunk ->
                apiClient.registerFeatures(chunk)
                discoveries.markSent(chunk)
                PulseLog.d { "Registered ${chunk.size} features" }
            }
        } catch (e: Exception) {
            persistence.save(buffer.peek())
            return false
        }
        val events = buffer.drainAll()
        if (events.isEmpty()) return true
        return try {
            apiClient.sendBatch(events)
            persistence.clear()
            true
        } catch (e: Exception) {
            buffer.restore(events)
            persistence.save(buffer.peek())
            false
        }
    }

    /** Logs what the SDK scans, records and sends to Logcat under the tag "FeaturePulse". */
    @JvmStatic
    fun setDebugMode(enabled: Boolean) {
        PulseLog.debugEnabled = enabled
        // Manifest auto-init runs before the app can call this, so report the state here as well
        if (initialized) PulseLog.d { "Initialized with appId: ${config.appId}" }
    }

    /** Stops tracking views with this resource id, on every screen. */
    @JvmStatic fun ignore(viewId: Int) = rules.ignoreView(viewId)

    /** Stops tracking an activity or fragment, by its simple class name. */
    @JvmStatic fun ignoreScreen(name: String) = rules.ignoreScreen(name)

    // Test helpers — internal visibility, not part of the public SDK API
    @JvmStatic internal fun reset() {
        synchronized(this) {
            initialized = false
            paused      = false
            rules       = IgnoreRules()
            if (::buffer.isInitialized) { buffer.clear(); discoveries.clear() }
        }
    }
    @JvmStatic internal fun isInitialized() = initialized
    @JvmStatic internal fun isEnabled()     = initialized && !paused
    @JvmStatic internal fun getBuffer()     = buffer
    @JvmStatic internal fun getDiscoveries() = discoveries

    private fun getOrCreateDeviceId(context: Context): String {
        val prefs = context.getSharedPreferences("fp_internal", Context.MODE_PRIVATE)
        return prefs.getString("device_id", null) ?: run {
            val id = UUID.randomUUID().toString().replace("-", "").take(16)
            prefs.edit().putString("device_id", id).apply()
            id
        }
    }
}
