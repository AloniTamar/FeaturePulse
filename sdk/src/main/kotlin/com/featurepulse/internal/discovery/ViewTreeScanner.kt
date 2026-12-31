// sdk/src/main/kotlin/com/featurepulse/internal/discovery/ViewTreeScanner.kt
package com.featurepulse.internal.discovery

import android.view.View
import android.view.ViewGroup
import com.featurepulse.internal.model.DiscoveredElement

internal class ViewTreeScanner(
    private val screens: ScreenRegistry,
    private val rules: IgnoreRules
) {

    /**
     * Recursively scans [root] and returns all interactive views paired with their DiscoveredElement.
     * Views inside a fragment are attributed to that fragment, everything else to [screenName].
     * Max depth 50 to guard against infinite loops in malformed hierarchies.
     */
    fun scan(root: View, screenName: String, maxDepth: Int = 50): List<Pair<View, DiscoveredElement>> {
        val result = mutableListOf<Pair<View, DiscoveredElement>>()
        traverse(root, screenName, result, 0, maxDepth)
        return result
    }

    private fun traverse(
        view: View,
        parentScreen: String,
        result: MutableList<Pair<View, DiscoveredElement>>,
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

        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                val child = view.getChildAt(i) ?: continue
                traverse(child, screen, result, depth + 1, maxDepth)
            }
        }
    }
}
