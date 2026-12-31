package com.featurepulse.internal.discovery

import android.view.View
import java.util.concurrent.CopyOnWriteArraySet

/** Screens and views the host app asked us not to track. Read from the main and scan threads. */
internal class IgnoreRules(excludedScreens: Collection<String> = emptyList()) {
    private val screens = CopyOnWriteArraySet(excludedScreens)
    private val viewIds = CopyOnWriteArraySet<Int>()

    fun ignoreScreen(name: String) { screens.add(name) }
    fun ignoreView(viewId: Int)    { if (viewId != View.NO_ID) viewIds.add(viewId) }

    fun isScreenIgnored(name: String): Boolean = name in screens
    fun isIdIgnored(id: Int): Boolean = id != View.NO_ID && id in viewIds
    fun isViewIgnored(view: View): Boolean =
        isIdIgnored(view.id) || Fingerprinter.getResourceName(view) == BOTTOM_SHEET_BACKDROP

    /** Material's clickable area behind a bottom sheet. Tapping it closes the sheet; it is not a feature. */
    private companion object { const val BOTTOM_SHEET_BACKDROP = "touch_outside" }
}
