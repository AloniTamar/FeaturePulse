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
    fun isViewIgnored(view: View): Boolean = view.id != View.NO_ID && view.id in viewIds
}
