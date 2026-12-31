package com.featurepulse.internal.discovery

import android.view.View
import java.util.WeakHashMap

/**
 * Knows which screen a view belongs to: the closest enclosing fragment, or the current activity.
 *
 * The screen name is part of a feature's fingerprint, so discovery and event recording must both
 * resolve it here. If they disagree, events never match the feature that was registered.
 */
internal class ScreenRegistry {
    private val fragmentRoots = WeakHashMap<View, String>()

    @Volatile var currentActivityScreen: String = ""

    @Synchronized
    fun registerFragmentRoot(root: View, screenName: String) { fragmentRoots[root] = screenName }

    @Synchronized
    fun unregisterFragmentRoot(root: View) { fragmentRoots.remove(root) }

    /** Screen name if [view] is itself the root of a fragment, otherwise null. */
    @Synchronized
    fun fragmentScreenAt(view: View): String? = fragmentRoots[view]

    /** The screens [view] is part of, from the closest fragment out to the activity. Never empty. */
    fun screensAround(view: View): List<String> {
        val names = mutableListOf<String>()
        var current: View? = view
        while (current != null) {
            fragmentScreenAt(current)?.let { names += it }
            current = current.parent as? View
        }
        return names + currentActivityScreen
    }
}
