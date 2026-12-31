package com.featurepulse.internal.lifecycle

import android.os.Looper
import android.view.View
import android.view.WindowManager
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.tracking.TouchInterceptor
import curtains.Curtains
import curtains.OnRootViewsChangedListener
import curtains.phoneWindow
import java.util.WeakHashMap

/**
 * Dialogs, bottom sheets and menus open in windows of their own, outside the activity's view tree.
 * Activity windows are followed by [ActivityTracker], which knows when they resume and pause.
 */
internal class WindowTracker(
    private val screens: ScreenRegistry,
    private val rules: IgnoreRules,
    private val context: WatchContext
) : OnRootViewsChangedListener {

    private val open = WeakHashMap<View, () -> Unit>()

    fun start() { Curtains.onRootViewsChangedListeners += this }
    fun stop()  { Curtains.onRootViewsChangedListeners -= this }

    override fun onRootViewsChanged(view: View, added: Boolean) {
        if (Looper.myLooper() != Looper.getMainLooper()) return
        if (!added) {
            open.remove(view)?.invoke()
            return
        }
        val type = (view.layoutParams as? WindowManager.LayoutParams)?.type ?: return
        val screen = screens.currentActivityScreen
        when (type) {
            WindowManager.LayoutParams.TYPE_APPLICATION -> watchDialog(view, screen)
            in WindowManager.LayoutParams.FIRST_SUB_WINDOW..WindowManager.LayoutParams.LAST_SUB_WINDOW ->
                MenuWatcher(view, screen, rules, context).also { open[view] = it::stop }.start()
        }
    }

    private fun watchDialog(view: View, screen: String) {
        val window = view.phoneWindow ?: return
        val callback = window.callback ?: return
        if (callback !is TouchInterceptor) {
            window.callback = TouchInterceptor(callback, view) { context.eventRecorder.recordTap(it) }
        }
        RootWatcher(view, screen, context).also { open[view] = it::stop }.start()
    }
}
