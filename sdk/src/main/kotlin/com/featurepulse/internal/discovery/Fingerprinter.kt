package com.featurepulse.internal.discovery

import android.content.res.Resources
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import androidx.recyclerview.widget.RecyclerView
import com.featurepulse.internal.HostedElement
import com.featurepulse.internal.model.DiscoveredElement
import java.security.MessageDigest

internal object Fingerprinter {

    internal fun describe(view: View, screenName: String): DiscoveredElement {
        val viewClass = view.javaClass.simpleName
        val resourceName = getResourceName(view)
        val hierarchyPath = getHierarchyPath(view)
        return DiscoveredElement(
            featureId     = generate(screenName, resourceName, viewClass, hierarchyPath),
            viewClass     = viewClass,
            resourceName  = resourceName,
            screenName    = screenName,
            hierarchyPath = hierarchyPath,
            stableId      = resourceName != null && !isFrameworkId(view.id)
        )
    }

    /** Same id as a view whose resource id equals the tag, so moving a button to Compose keeps its history. */
    internal fun describe(host: View, hosted: HostedElement, screenName: String): DiscoveredElement {
        val hierarchyPath = getHierarchyPath(host) + hosted.path
        return DiscoveredElement(
            featureId     = generate(screenName, hosted.tag, hosted.type, hierarchyPath),
            viewClass     = hosted.type,
            resourceName  = hosted.tag,
            screenName    = screenName,
            hierarchyPath = hierarchyPath,
            stableId      = hosted.tag != null
        )
    }

    /** Same id as a toolbar button for this item, so moving it into the overflow menu changes nothing. */
    internal fun describeMenuItem(resources: Resources, itemId: Int, screenName: String): DiscoveredElement? {
        val resourceName = resourceName(resources, itemId) ?: return null
        return DiscoveredElement(
            featureId     = generate(screenName, resourceName, "MenuItem", "Menu"),
            viewClass     = "MenuItem",
            resourceName  = resourceName,
            screenName    = screenName,
            hierarchyPath = "Menu",
            stableId      = !isFrameworkId(itemId)
        )
    }

    /** Framework ids such as button1 are shared by every alert dialog, so they do not identify a feature. */
    private fun isFrameworkId(id: Int) = id ushr 24 == 0x01

    internal fun generate(screenName: String, resourceName: String?, viewClass: String, hierarchyPath: String): String {
        val input = if (resourceName != null) {
            "$screenName:$resourceName"
        } else {
            "$screenName:$viewClass:$hierarchyPath"
        }
        return sha256(input)
    }

    internal fun getResourceName(view: View): String? =
        if (view.id == View.NO_ID) null else view.resources?.let { resourceName(it, view.id) }

    private fun resourceName(resources: Resources, id: Int): String? = try {
        resources.getResourceEntryName(id)
    } catch (e: Resources.NotFoundException) {
        null
    }

    internal fun getHierarchyPath(view: View): String {
        val parts = ArrayDeque<String>()
        var current: View = view
        var parent = view.parent
        while (parent is ViewGroup) {
            val vg: ViewGroup = parent
            // List rows are recycled and reordered, so every row counts as the same feature
            val index = if (vg is RecyclerView) "*" else (0 until vg.childCount)
                .firstOrNull { vg.getChildAt(it) === current } ?: 0
            parts.addFirst("${current.javaClass.simpleName}[$index]")
            current = vg
            parent = vg.parent
        }
        val window = current.layoutParams as? WindowManager.LayoutParams
        if (window?.type == WindowManager.LayoutParams.TYPE_APPLICATION) parts.addFirst("Dialog")
        return parts.joinToString("/")
    }

    // internal visibility so tests can call it directly
    internal fun sha256(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val hash = digest.digest(input.toByteArray(Charsets.UTF_8))
        return hash.joinToString("") { "%02x".format(it) }
    }
}
