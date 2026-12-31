// sdk/src/main/kotlin/com/featurepulse/internal/lifecycle/FragmentTracker.kt
package com.featurepulse.internal.lifecycle

import android.os.Bundle
import android.view.View
import androidx.fragment.app.Fragment
import androidx.fragment.app.FragmentManager
import com.featurepulse.internal.discovery.ScreenRegistry

/** Tells [ScreenRegistry] which part of the view tree belongs to which fragment. */
internal class FragmentTracker(
    private val screens: ScreenRegistry,
    private val onEntered: () -> Unit,
    private val onLeft: (String) -> Unit
) : FragmentManager.FragmentLifecycleCallbacks() {

    override fun onFragmentViewCreated(fm: FragmentManager, f: Fragment, v: View, savedInstanceState: Bundle?) {
        screens.registerFragmentRoot(v, f.javaClass.simpleName)
    }

    override fun onFragmentResumed(fm: FragmentManager, f: Fragment) {
        val root = f.view ?: return
        screens.registerFragmentRoot(root, f.javaClass.simpleName)
        onEntered()
    }

    override fun onFragmentPaused(fm: FragmentManager, f: Fragment) {
        onLeft(f.javaClass.simpleName)
    }

    override fun onFragmentViewDestroyed(fm: FragmentManager, f: Fragment) {
        f.view?.let { screens.unregisterFragmentRoot(it) }
    }
}
