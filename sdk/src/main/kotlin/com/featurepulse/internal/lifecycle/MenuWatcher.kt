package com.featurepulse.internal.lifecycle

import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.AdapterView
import com.featurepulse.internal.discovery.Fingerprinter
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.tracking.VisibilityTracker

/**
 * Follows an open popup menu, such as a toolbar's overflow menu. Its rows have no resource id and
 * its window has no callback to intercept, so items are read from the list's adapter and choices
 * from its click listener. Other popups are left alone: we could see them, but not their taps, and
 * would report used features as ignored.
 */
internal class MenuWatcher(
    private val root: View,
    private val screenName: String,
    private val rules: IgnoreRules,
    private val context: WatchContext
) : ViewTreeObserver.OnGlobalLayoutListener {

    private val visibility = VisibilityTracker(minDurationMs = context.minImpressionMs) {
        context.eventRecorder.recordImpression(it)
    }

    fun start() = root.viewTreeObserver.addOnGlobalLayoutListener(this)

    fun stop() {
        visibility.onScreenChanged()
        val observer = root.viewTreeObserver
        if (observer.isAlive) observer.removeOnGlobalLayoutListener(this)
    }

    /** Runs on every layout without delay, because people choose from a menu quickly. */
    override fun onGlobalLayout() {
        if (!context.isActive() || rules.isScreenIgnored(screenName)) return
        val list = findList(root) ?: return
        val items = (0 until list.count).mapNotNull { position -> describe(list, position)?.let { position to it } }
        if (items.isEmpty()) return

        context.discoveries.add(items.map { it.second })
        visibility.trackElements(items.mapNotNull { (position, element) ->
            list.getChildAt(position - list.firstVisiblePosition)?.let { it to element }
        })

        val original = list.onItemClickListener
        if (original != null && original !is ClickListener) list.onItemClickListener = ClickListener(original)
    }

    private inner class ClickListener(private val original: AdapterView.OnItemClickListener) :
        AdapterView.OnItemClickListener {
        override fun onItemClick(parent: AdapterView<*>, view: View?, position: Int, id: Long) {
            describe(parent, position)?.let { context.eventRecorder.recordTap(it) }
            original.onItemClick(parent, view, position, id)
        }
    }

    private fun describe(list: AdapterView<*>, position: Int) =
        (list.getItemAtPosition(position) as? MenuItem)
            ?.takeUnless { rules.isIdIgnored(it.itemId) }
            ?.let { Fingerprinter.describeMenuItem(root.resources, it.itemId, screenName) }

    private fun findList(view: View): AdapterView<*>? {
        if (view is AdapterView<*>) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) findList(view.getChildAt(i))?.let { return it }
        }
        return null
    }
}
