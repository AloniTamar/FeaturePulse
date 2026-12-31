// sdk/src/main/kotlin/com/featurepulse/internal/tracking/VisibilityTracker.kt
package com.featurepulse.internal.tracking

import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.view.View
import com.featurepulse.internal.model.DiscoveredElement

/** Main thread only. Counts at most one impression per feature per visit to a screen. */
internal class VisibilityTracker(
    private val minVisibleRatio: Float = 0.5f,
    private val minDurationMs: Long = 1000L,
    private val onImpression: (DiscoveredElement) -> Unit
) {
    private data class Key(val screen: String, val featureId: String)

    private val handler = Handler(Looper.getMainLooper())
    private val pending = mutableMapOf<Key, Runnable>()
    private val impressed = mutableSetOf<Key>()              // already fired this visit

    /** Rows of a list share a feature id, so a list of 20 rows is one impression, not 20. */
    fun trackElements(elements: List<Pair<View, DiscoveredElement>>) {
        elements.forEach { (view, element) -> track(view, element) }
    }

    fun onScreenChanged() {
        pending.values.forEach { handler.removeCallbacks(it) }
        pending.clear()
        impressed.clear()
    }

    /** Ends the visit to a single screen, leaving other visible screens alone. */
    fun onScreenLeft(screen: String) {
        pending.keys.filter { it.screen == screen }.forEach { key ->
            pending.remove(key)?.let { handler.removeCallbacks(it) }
        }
        impressed.removeAll { it.screen == screen }
    }

    fun isViewSufficientlyVisible(view: View): Boolean {
        if (!view.isShown) return false
        val rect = Rect()
        if (!view.getGlobalVisibleRect(rect)) return false
        val total = view.width * view.height
        if (total == 0) return false
        val visible = rect.width() * rect.height()
        return visible.toFloat() / total.toFloat() >= minVisibleRatio
    }

    private fun track(view: View, element: DiscoveredElement) {
        val key = Key(element.screenName, element.featureId)
        if (key in impressed || key in pending || !isViewSufficientlyVisible(view)) return
        val runnable = Runnable {
            pending.remove(key)
            if (key !in impressed && isViewSufficientlyVisible(view)) {
                impressed.add(key)
                onImpression(element)
            }
        }
        pending[key] = runnable
        handler.postDelayed(runnable, minDurationMs)
    }
}
