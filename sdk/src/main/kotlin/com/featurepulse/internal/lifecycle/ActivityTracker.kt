// sdk/src/main/kotlin/com/featurepulse/internal/lifecycle/ActivityTracker.kt
package com.featurepulse.internal.lifecycle

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewTreeObserver
import androidx.fragment.app.FragmentActivity
import com.featurepulse.internal.PulseLog
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.discovery.ViewTreeScanner
import com.featurepulse.internal.tracking.EventRecorder
import com.featurepulse.internal.tracking.TouchInterceptor
import com.featurepulse.internal.tracking.VisibilityTracker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.WeakHashMap

internal class ActivityTracker(
    private val screens: ScreenRegistry,
    private val rules: IgnoreRules,
    private val discoveries: DiscoveryQueue,
    private val eventRecorder: EventRecorder,
    private val visibilityTracker: VisibilityTracker,
    private val scope: CoroutineScope,
    private val isActive: () -> Boolean
) : Application.ActivityLifecycleCallbacks {

    private companion object { const val RESCAN_DELAY_MS = 500L }

    private val scanner = ViewTreeScanner(screens, rules)
    private val handler = Handler(Looper.getMainLooper())
    private val fragmentTracked = WeakHashMap<Activity, Boolean>()
    private var watched: WatchedScreen? = null

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = trackFragments(activity)

    override fun onActivityResumed(activity: Activity) {
        val screenName = activity.javaClass.simpleName
        screens.currentActivityScreen = screenName
        trackFragments(activity)

        val root = activity.window.decorView

        // Wrap Window.Callback only once
        val cb = activity.window.callback
        if (cb !is TouchInterceptor) {
            activity.window.callback = TouchInterceptor(
                original = cb,
                rootView = root,
                onTap    = { view -> eventRecorder.recordTap(view) }
            )
        }

        watched?.stop()
        watched = WatchedScreen(root, screenName).also { it.start() }
    }

    override fun onActivityPaused(activity: Activity) {
        // The next activity may already have resumed (multi-window); only stop our own screen
        if (watched?.root === activity.window.decorView) {
            watched?.stop()
            watched = null
            visibilityTracker.onScreenChanged()
        }
    }

    private fun trackFragments(activity: Activity) {
        if (activity !is FragmentActivity || fragmentTracked.containsKey(activity)) return
        fragmentTracked[activity] = true
        activity.supportFragmentManager.registerFragmentLifecycleCallbacks(
            FragmentTracker(screens, visibilityTracker) { watched?.requestScan() },
            true  // recursive = track nested fragments
        )
    }

    /** Rescans after scrolling and layout changes, so content below the fold is counted when reached. */
    private inner class WatchedScreen(val root: View, val screenName: String) :
        ViewTreeObserver.OnScrollChangedListener, ViewTreeObserver.OnGlobalLayoutListener {

        private var stopped = false
        private var scanQueued = false
        private val scanRunnable = Runnable {
            scanQueued = false
            scan()
        }

        fun start() {
            root.viewTreeObserver.addOnScrollChangedListener(this)
            root.viewTreeObserver.addOnGlobalLayoutListener(this)
            scan()
        }

        fun stop() {
            stopped = true
            handler.removeCallbacks(scanRunnable)
            val observer = root.viewTreeObserver
            if (observer.isAlive) {
                observer.removeOnScrollChangedListener(this)
                observer.removeOnGlobalLayoutListener(this)
            }
        }

        override fun onScrollChanged() = requestScan()
        override fun onGlobalLayout()  = requestScan()

        fun requestScan() {
            if (stopped || scanQueued) return
            scanQueued = true
            handler.postDelayed(scanRunnable, RESCAN_DELAY_MS)
        }

        private fun scan() {
            if (!isActive()) return
            // Scan view tree off main thread
            scope.launch(Dispatchers.Default) {
                try {
                    val elements = scanner.scan(root, screenName)
                    if (!isActive()) return@launch
                    discoveries.add(elements.map { it.second })
                    PulseLog.d { "Scanning $screenName, found ${elements.size} interactive elements" }
                    withContext(Dispatchers.Main) {
                        if (!stopped) visibilityTracker.trackElements(elements)
                    }
                } catch (_: Exception) {
                    // View tree read on background thread can rarely race with layout; skip this scan
                }
            }
        }
    }

    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
}
