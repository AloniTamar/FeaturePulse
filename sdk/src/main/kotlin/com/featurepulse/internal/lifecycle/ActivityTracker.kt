// sdk/src/main/kotlin/com/featurepulse/internal/lifecycle/ActivityTracker.kt
package com.featurepulse.internal.lifecycle

import android.app.Activity
import android.app.Application
import android.os.Bundle
import androidx.fragment.app.FragmentActivity
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.tracking.TouchInterceptor
import java.util.WeakHashMap

internal class ActivityTracker(
    private val screens: ScreenRegistry,
    private val context: WatchContext
) : Application.ActivityLifecycleCallbacks {

    private val fragmentTracked = WeakHashMap<Activity, Boolean>()
    private var watched: RootWatcher? = null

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
                onTap    = { view -> context.eventRecorder.recordTap(view) }
            )
        }

        watched?.stop()
        watched = RootWatcher(root, screenName, context).also { it.start() }
    }

    override fun onActivityPaused(activity: Activity) {
        // The next activity may already have resumed (multi-window); only stop our own screen
        if (watched?.root === activity.window.decorView) {
            watched?.stop()
            watched = null
        }
    }

    private fun trackFragments(activity: Activity) {
        if (activity !is FragmentActivity || fragmentTracked.containsKey(activity)) return
        fragmentTracked[activity] = true
        activity.supportFragmentManager.registerFragmentLifecycleCallbacks(
            FragmentTracker(
                screens,
                onEntered = { watched?.requestScan() },
                onLeft    = { watched?.onFragmentLeft(it) }
            ),
            true  // recursive = track nested fragments
        )
    }

    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
}
