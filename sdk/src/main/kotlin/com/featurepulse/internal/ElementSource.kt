package com.featurepulse.internal

import android.view.View

/**
 * Finds elements inside views that draw their own content, such as Jetpack Compose. Public only so
 * the optional sdk-compose module can implement it; apps should not use it. Main thread only.
 */
interface ElementSource {
    fun handles(view: View): Boolean
    fun elements(host: View): List<HostedElement>

    /** The enabled element that a tap at this position on the screen reaches, if any. */
    fun elementAt(host: View, screenX: Float, screenY: Float): HostedElement?

    companion object {
        /** Empty in apps that do not include the Compose module. */
        internal val installed: List<ElementSource> by lazy {
            try {
                listOf(Class.forName("com.featurepulse.compose.ComposeElementSource").getDeclaredConstructor().newInstance() as ElementSource)
            } catch (_: Throwable) {
                emptyList()
            }
        }
    }
}

/** An element that is not a [View]. Must never carry text from the screen. */
class HostedElement(
    val type: String,
    /** Chosen by the developer. Null when there is none, and then [path] identifies the element. */
    val tag: String?,
    val path: String,
    /** Screen name set in code, when one activity shows several screens. */
    val screen: String?,
    val isVisible: () -> Boolean
)
