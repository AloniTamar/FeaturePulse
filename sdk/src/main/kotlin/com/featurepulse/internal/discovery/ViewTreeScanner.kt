// sdk/src/main/kotlin/com/featurepulse/internal/discovery/ViewTreeScanner.kt
package com.featurepulse.internal.discovery

import android.view.View
import android.view.ViewGroup
import com.featurepulse.internal.ElementSource
import com.featurepulse.internal.HostedElement
import com.featurepulse.internal.model.DiscoveredElement

internal class ViewTreeScanner(
    private val screens: ScreenRegistry,
    private val rules: IgnoreRules,
    private val sources: List<ElementSource> = ElementSource.installed
) {

    /**
     * Recursively scans [root] and returns all interactive views paired with their DiscoveredElement.
     * Views inside a fragment are attributed to that fragment, everything else to [screenName].
     * Views that draw their own elements are added to [hosts], to be read with [scanHost].
     * Max depth 50 to guard against infinite loops in malformed hierarchies.
     */
    fun scan(
        root: View,
        screenName: String,
        maxDepth: Int = 50,
        hosts: MutableList<View> = mutableListOf()
    ): List<Pair<View, DiscoveredElement>> {
        val result = mutableListOf<Pair<View, DiscoveredElement>>()
        traverse(root, screenName, result, hosts, 0, maxDepth)
        return result
    }

    /** Main thread only, unlike [scan]: Compose does not allow reading its tree from elsewhere. */
    fun scanHost(host: View): List<Pair<HostedElement, DiscoveredElement>> =
        sourceFor(host)?.elements(host).orEmpty().mapNotNull { hosted -> describe(host, hosted)?.let { hosted to it } }

    fun hostedElementAt(host: View, x: Float, y: Float): DiscoveredElement? =
        sourceFor(host)?.elementAt(host, x, y)?.let { describe(host, it) }

    private fun sourceFor(view: View) = sources.firstOrNull { it.handles(view) }

    /** Null when a screen around the element is ignored. */
    private fun describe(host: View, hosted: HostedElement): DiscoveredElement? {
        val enclosing = listOfNotNull(hosted.screen) + screens.screensAround(host)
        if (enclosing.any(rules::isScreenIgnored)) return null
        return Fingerprinter.describe(host, hosted, enclosing.first())
    }

    private fun traverse(
        view: View,
        parentScreen: String,
        result: MutableList<Pair<View, DiscoveredElement>>,
        hosts: MutableList<View>,
        depth: Int,
        maxDepth: Int
    ) {
        if (depth > maxDepth) return
        val screen = screens.fragmentScreenAt(view) ?: parentScreen
        // Everything inside an ignored screen is ignored, nested fragments included
        if (rules.isScreenIgnored(screen)) return

        if (InteractiveViewFilter.isInteractive(view) && !rules.isViewIgnored(view)) {
            result.add(Pair(view, Fingerprinter.describe(view, screen)))
        }

        if (sourceFor(view) != null) hosts += view

        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                val child = view.getChildAt(i) ?: continue
                traverse(child, screen, result, hosts, depth + 1, maxDepth)
            }
        }
    }
}
