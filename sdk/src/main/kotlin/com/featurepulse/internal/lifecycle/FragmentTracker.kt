// sdk/src/main/kotlin/com/featurepulse/internal/lifecycle/FragmentTracker.kt
package com.featurepulse.internal.lifecycle

import android.os.Bundle
import android.view.View
import androidx.fragment.app.Fragment
import androidx.fragment.app.FragmentManager
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.tracking.VisibilityTracker

/** Tells [ScreenRegistry] which part of the view tree belongs to which fragment. */
internal class FragmentTracker(
    private val screens: ScreenRegistry,
    private val visibilityTracker: VisibilityTracker,
    private val requestScan: () -> Unit
) : FragmentManager.FragmentLifecycleCallbacks() {

    override fun onFragmentViewCreated(fm: FragmentManager, f: Fragment, v: View, savedInstanceState: Bundle?) {
        screens.registerFragmentRoot(v, f.javaClass.simpleName)
    }

    override fun onFragmentResumed(fm: FragmentManager, f: Fragment) {
        val root = f.view ?: return
        screens.registerFragmentRoot(root, f.javaClass.simpleName)
        requestScan()
    }

    override fun onFragmentPaused(fm: FragmentManager, f: Fragment) {
        visibilityTracker.onScreenLeft(f.javaClass.simpleName)
    }

    override fun onFragmentViewDestroyed(fm: FragmentManager, f: Fragment) {
        f.view?.let { screens.unregisterFragmentRoot(it) }
    }
}
