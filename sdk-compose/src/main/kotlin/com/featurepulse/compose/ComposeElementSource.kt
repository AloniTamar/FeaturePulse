package com.featurepulse.compose

import android.graphics.Rect
import android.view.View
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import com.featurepulse.internal.ElementSource
import com.featurepulse.internal.HostedElement

/**
 * Reads clickable elements from Compose's semantics tree, the one accessibility services and UI
 * tests use. It is public API, so this keeps working in minified builds and across Compose versions.
 * Created by name from the main SDK.
 */
class ComposeElementSource : ElementSource {

    override fun handles(view: View) = view is RootForTest

    override fun elements(host: View): List<HostedElement> {
        val result = mutableListOf<HostedElement>()
        fun visit(at: Position) {
            if (at.isIgnored) return
            if (at.isClickable) result += at.toElement(host)
            if (at.depth < MAX_DEPTH) at.children().forEach(::visit)
        }
        root(host)?.let(::visit)
        return result
    }

    override fun elementAt(host: View, screenX: Float, screenY: Float): HostedElement? {
        val onScreen = IntArray(2).also(host::getLocationOnScreen)
        val inWindow = IntArray(2).also(host::getLocationInWindow)
        val point = Offset(screenX - onScreen[0] + inWindow[0], screenY - onScreen[1] + inWindow[1])

        // From the outside in, following the topmost child at each level
        fun pathTo(at: Position): List<Position>? {
            if (at.depth < MAX_DEPTH) {
                at.children().asReversed().forEach { child -> pathTo(child)?.let { return listOf(at) + it } }
            }
            return if (at.node.boundsInWindow.contains(point)) listOf(at) else null
        }
        val path = root(host)?.let(::pathTo) ?: return null
        if (path.any { it.isIgnored }) return null
        val target = path.lastOrNull { it.isClickable } ?: return null
        return if (SemanticsProperties.Disabled in target.node.config) null else target.toElement(host)
    }

    private fun root(host: View) =
        (host as? RootForTest)?.let { Position(it.semanticsOwner.unmergedRootSemanticsNode, "", null, false, 0) }

    /** A node, with what it inherits from the nodes around it. */
    private class Position(
        val node: SemanticsNode,
        val path: String,
        outerScreen: String?,
        val inLazyList: Boolean,
        val depth: Int
    ) {
        val screen: String? = node.config.getOrNull(ScreenKey) ?: outerScreen
        val isIgnored   get() = node.config.getOrNull(IgnoreKey) == true
        val isClickable get() = SemanticsActions.OnClick in node.config

        fun children(): List<Position> {
            // Rows come and go while scrolling, so every row counts as the same feature
            val isList = SemanticsProperties.IndexForKey in node.config
            return node.children.mapIndexed { index, child ->
                Position(child, "$path/${child.type()}[${if (isList) "*" else index}]", screen, inLazyList || isList, depth + 1)
            }
        }

        fun toElement(host: View): HostedElement {
            val node = node
            return HostedElement(
                type      = node.type(),
                tag       = node.config.getOrNull(SemanticsProperties.TestTag)?.takeIf { it.isNotBlank() }?.let(::withoutIds),
                path      = path,
                screen    = screen,
                isVisible = { node.isMostlyVisible(host) }
            )
        }

        /** Tags are often built from the data they show. Keeping the data would make every row a feature. */
        private fun withoutIds(tag: String): String {
            val clean = tag.replace(UUID, "*")
            return if (inLazyList) clean.replace(NUMBER, "*") else clean
        }
    }

    private companion object {
        const val MAX_DEPTH = 100
        val UUID = Regex("[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}")
        val NUMBER = Regex("[0-9]+")

        fun SemanticsNode.type(): String =
            config.getOrNull(SemanticsProperties.Role)?.toString()?.takeIf { it != "Unknown" }
                ?: if (SemanticsActions.SetText in config) "TextField" else "Clickable"

        /** Same rule as for views: at least half of the element is on screen. */
        fun SemanticsNode.isMostlyVisible(host: View): Boolean {
            val area = size.width.toFloat() * size.height
            val hostRect = Rect()
            if (area <= 0f || !host.isShown || !host.getGlobalVisibleRect(hostRect)) return false
            val bounds = boundsInWindow   // already clipped by the Compose containers around it
            val width  = minOf(bounds.right, hostRect.right.toFloat()) - maxOf(bounds.left, hostRect.left.toFloat())
            val height = minOf(bounds.bottom, hostRect.bottom.toFloat()) - maxOf(bounds.top, hostRect.top.toFloat())
            return width > 0 && height > 0 && width * height / area >= 0.5f
        }
    }
}
