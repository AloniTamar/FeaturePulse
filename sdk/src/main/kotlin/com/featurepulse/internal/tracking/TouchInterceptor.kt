// sdk/src/main/kotlin/com/featurepulse/internal/tracking/TouchInterceptor.kt
package com.featurepulse.internal.tracking

import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window

/**
 * Proxies Window.Callback to intercept touch events without modifying the host app.
 * Implements Window.Callback by delegation — only overrides dispatchTouchEvent.
 */
internal class TouchInterceptor(
    private val original: Window.Callback,
    private val rootView: View,
    /** Returns true if the view draws its own elements and one of them was tapped. */
    private val onTapInside: (View, Float, Float) -> Boolean = { _, _, _ -> false },
    private val onTap: (View) -> Unit
) : Window.Callback by original {
    private val touchSlop = android.view.ViewConfiguration.get(rootView.context).scaledTouchSlop.toFloat()
    private var downX = 0f
    private var downY = 0f

    override fun dispatchTouchEvent(event: MotionEvent?): Boolean {
        when (event?.action) {
            MotionEvent.ACTION_DOWN -> {
                downX = event.rawX
                downY = event.rawY
            }
            MotionEvent.ACTION_UP -> {
                val dx = event.rawX - downX
                val dy = event.rawY - downY
                val moved = Math.sqrt((dx * dx + dy * dy).toDouble()).toFloat()
                if (moved <= touchSlop) {
                    reportTapAt(rootView, event.rawX, event.rawY)
                }
            }
        }
        return original.dispatchTouchEvent(event)
    }

    /** Reports the topmost clickable element at this point. False if there is none inside [root]. */
    private fun reportTapAt(root: View, x: Float, y: Float): Boolean {
        if (root.visibility != View.VISIBLE) return false
        val loc = IntArray(2)
        root.getLocationOnScreen(loc)
        val inBounds = x >= loc[0] && x < loc[0] + root.width
                && y >= loc[1] && y < loc[1] + root.height
        if (!inBounds) return false

        if (root is ViewGroup) {
            // iterate children in reverse (top-most drawn last = highest z-order)
            for (i in root.childCount - 1 downTo 0) {
                if (reportTapAt(root.getChildAt(i) ?: continue, x, y)) return true
            }
        }
        if (onTapInside(root, x, y)) return true
        if (root.isClickable) onTap(root)
        return root.isClickable
    }
}
