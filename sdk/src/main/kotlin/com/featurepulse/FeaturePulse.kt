// sdk/src/main/kotlin/com/featurepulse/FeaturePulse.kt
package com.featurepulse

import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.res.Configuration
import com.featurepulse.internal.PulseLog
import com.featurepulse.internal.buffer.BufferPersistence
import com.featurepulse.internal.buffer.EventBuffer
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.discovery.ViewTreeScanner
import com.featurepulse.internal.lifecycle.ActivityTracker
import com.featurepulse.internal.lifecycle.WatchContext
import com.featurepulse.internal.lifecycle.WindowTracker
import com.featurepulse.internal.model.RawEvent
import com.featurepulse.internal.session.SessionManager
import com.featurepulse.internal.sync.ApiClient
import com.featurepulse.internal.sync.SyncWorker
import com.featurepulse.internal.tracking.EventRecorder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.UUID

object FeaturePulse {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private lateinit var application: Application
    private lateinit var config: PulseConfig
    private lateinit var buffer: EventBuffer
    private lateinit var persistence: BufferPersistence
    private lateinit var apiClient: ApiClient
    private lateinit var discoveries: DiscoveryQueue
    /** A debug build that only reports which elements exist. */
    private var registerOnly = false
    private var windowTracker: WindowTracker? = null

    @Volatile private var initialized = false
    @Volatile private var paused = false
    /** The user's choice. Null until it is made or read from preferences. */
    @Volatile private var optedOut: Boolean? = null
    @Volatile private var rules = IgnoreRules()

    private val flushMutex = Mutex()

    // Must not exceed what the server accepts in one request
    private const val DISCOVER_CHUNK = 200
    private const val EVENT_CHUNK = 500

    /** Kept while offline. Beyond this the oldest events are dropped. */
    private const val MAX_BUFFERED = 2_000

    private const val PREFS = "fp_internal"
    private const val OPTED_OUT = "opted_out"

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
        this.application = application
        this.config = config
        // disable() may have been called before init; otherwise use the choice from an earlier run
        optedOut?.let { saveOptOut(it) } ?: run { optedOut = prefs().getBoolean(OPTED_OUT, false) }
        if (!config.enabled) {
            initialized = true
            return
        }

        val deviceId = getOrCreateDeviceId()

        buffer       = EventBuffer(maxOf(MAX_BUFFERED, config.batchSize), config.batchSize) {
            withWorkManager { SyncWorker.syncNow(application, config) }
        }
        persistence  = BufferPersistence(application)
        apiClient    = ApiClient(config, deviceId)
        val debuggable = application.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        registerOnly = debuggable && !config.countDebugEvents
        // Kept apart, so that a release build reports again what a debug build already did
        discoveries  = DiscoveryQueue(
            application, "${config.serverUrl} ${config.appId}${if (registerOnly) " debug" else ""}",
            // A developer is waiting to see them in the portal. The delay lets one request cover a whole screen
            onNew = { if (debuggable) withWorkManager { SyncWorker.syncNow(application, config, delaySeconds = 3) } }
        )

        // Restore events buffered before last kill
        buffer.restore(persistence.load())

        // Rules set through ignore()/ignoreScreen() before init are kept
        config.excludedScreens.forEach { rules.ignoreScreen(it) }
        val screens = ScreenRegistry()
        val watchContext = WatchContext(
            scanner         = ViewTreeScanner(screens, rules),
            discoveries     = discoveries,
            eventRecorder   = EventRecorder(buffer, SessionManager(), deviceId, screens, rules, discoveries, !registerOnly, ::isTracking),
            minImpressionMs = config.minImpressionDurationMs,
            scope           = scope,
            isActive        = ::isTracking
        )
        application.registerActivityLifecycleCallbacks(ActivityTracker(screens, watchContext))
        windowTracker = WindowTracker(screens, rules, watchContext).also { it.start() }

        application.registerComponentCallbacks(object : ComponentCallbacks2 {
            override fun onTrimMemory(level: Int) {
                if (isTracking()) persistence.save(buffer.peek())
            }
            override fun onConfigurationChanged(newConfig: Configuration) {}
            override fun onLowMemory() {}
        })

        initialized = true
        if (optedOut != true) withWorkManager { SyncWorker.schedule(application, config) }
        PulseLog.d { "Initialized with appId: ${config.appId}" }
    }

    private fun isTracking() = !paused && optedOut != true

    /** Stops tracking until [resume] is called or the app restarts. */
    @JvmStatic fun pause()   { paused = true }
    @JvmStatic fun resume()  { paused = false }

    /**
     * Opts the user out: deletes everything not sent yet and stops tracking, also after restarts,
     * until [enable] is called. Can be called before [init].
     */
    @JvmStatic
    @Synchronized
    fun disable() {
        optedOut = true
        if (!initialized) return
        saveOptOut(true)
        if (!config.enabled) return
        buffer.clear()
        persistence.clear()
        discoveries.clear()
        withWorkManager { SyncWorker.cancelAll(application) }
    }

    /** Reverses [disable]. */
    @JvmStatic
    @Synchronized
    fun enable() {
        optedOut = false
        if (!initialized) return
        saveOptOut(false)
        if (config.enabled) withWorkManager { SyncWorker.schedule(application, config) }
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
    internal suspend fun flushSuspending(): Boolean = flushMutex.withLock {
        if (!initialized || !config.enabled || optedOut == true) return true
        // Features first: the server can only attach events to a feature it knows about
        try {
            discoveries.pending().chunked(DISCOVER_CHUNK).forEach { chunk ->
                apiClient.registerFeatures(chunk, registerOnly)
                if (optedOut == true) return true
                discoveries.markSent(chunk)
                PulseLog.d { "Registered ${chunk.size} features" }
            }
        } catch (e: Exception) {
            keepUnsent(emptyList())
            return false
        }
        val events = buffer.drainAll()
        var sent = 0
        try {
            events.chunked(EVENT_CHUNK).forEach { chunk ->
                if (optedOut == true) return true
                apiClient.sendBatch(chunk)
                sent += chunk.size
                PulseLog.d { "Sent ${chunk.size} events" }
            }
        } catch (e: Exception) {
            keepUnsent(events.drop(sent))
            return false
        }
        keepUnsent(emptyList())
        return true
    }

    /** Synchronized with [disable], so a failed request cannot bring deleted events back. */
    @Synchronized
    private fun keepUnsent(events: List<RawEvent>) {
        if (optedOut == true) return
        buffer.restore(events)
        if (buffer.size() == 0) persistence.clear() else persistence.save(buffer.peek())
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

    /** Stops tracking an activity or fragment and everything inside it, by its simple class name. */
    @JvmStatic fun ignoreScreen(name: String) = rules.ignoreScreen(name)

    // Test helpers — internal visibility, not part of the public SDK API
    /** Forgets everything held in memory, like process death. Preferences stay. */
    @JvmStatic internal fun reset() {
        synchronized(this) {
            initialized = false
            paused      = false
            optedOut    = null
            rules       = IgnoreRules()
            windowTracker?.stop()
            windowTracker = null
        }
    }
    @JvmStatic internal fun isInitialized() = initialized
    @JvmStatic internal fun isEnabled()     = initialized && isTracking()
    @JvmStatic internal fun getBuffer()     = buffer
    @JvmStatic internal fun getDiscoveries() = discoveries

    private fun withWorkManager(block: () -> Unit) {
        try {
            block()
        } catch (_: IllegalStateException) {
            // WorkManager not initialized — expected in unit test environments
        }
    }

    private fun prefs() = application.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun saveOptOut(value: Boolean) = prefs().edit().putBoolean(OPTED_OUT, value).apply()

    private fun getOrCreateDeviceId(): String =
        prefs().getString("device_id", null) ?: run {
            val id = UUID.randomUUID().toString().replace("-", "").take(16)
            prefs().edit().putString("device_id", id).apply()
            id
        }
}
