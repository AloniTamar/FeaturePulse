package com.featurepulse.internal.lifecycle

import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewTreeObserver
import android.view.Window
import com.featurepulse.internal.PulseLog
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.ViewTreeScanner
import com.featurepulse.internal.tracking.EventRecorder
import com.featurepulse.internal.tracking.TouchInterceptor
import com.featurepulse.internal.tracking.VisibilityTracker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** What the watchers of activities, dialogs and menus have in common. */
internal class WatchContext(
    val scanner: ViewTreeScanner,
    val discoveries: DiscoveryQueue,
    val eventRecorder: EventRecorder,
    val minImpressionMs: Long,
    val scope: CoroutineScope,
    val isActive: () -> Boolean
) {
    fun touchInterceptor(original: Window.Callback, root: View) = TouchInterceptor(
        original, root,
        onTapInside = { host, x, y ->
            scanner.hostedElementAt(host, x, y)?.let { eventRecorder.recordTap(it) } != null
        },
        onTap = { eventRecorder.recordTap(it) }
    )
}

/**
 * Follows one window from the moment it opens until it closes. Rescans after scrolling and layout
 * changes, so content below the fold is counted when reached.
 */
internal class RootWatcher(
    val root: View,
    private val screenName: String,
    private val context: WatchContext
) : ViewTreeObserver.OnScrollChangedListener, ViewTreeObserver.OnGlobalLayoutListener, ViewTreeObserver.OnPreDrawListener {

    private companion object { const val RESCAN_DELAY_MS = 500L }

    // One per window: closing a dialog ends the visit to it, not to the screen behind it
    private val visibility = VisibilityTracker(minDurationMs = context.minImpressionMs) {
        context.eventRecorder.recordImpression(it)
    }
    private val handler = Handler(Looper.getMainLooper())
    private var stopped = false
    private var scanQueued = false
    private var watchesDrawing = false
    private val scanRunnable = Runnable {
        scanQueued = false
        scan()
    }

    fun start() {
        root.viewTreeObserver.addOnScrollChangedListener(this)
        root.viewTreeObserver.addOnGlobalLayoutListener(this)
        scan()
    }

    fun stop() {
        stopped = true
        handler.removeCallbacks(scanRunnable)
        visibility.onScreenChanged()
        val observer = root.viewTreeObserver
        if (observer.isAlive) {
            observer.removeOnScrollChangedListener(this)
            observer.removeOnGlobalLayoutListener(this)
            observer.removeOnPreDrawListener(this)
        }
    }

    fun onFragmentLeft(name: String) = visibility.onScreenLeft(name)

    override fun onScrollChanged() = requestScan()
    override fun onGlobalLayout()  = requestScan()
    override fun onPreDraw(): Boolean { requestScan(); return true }

    fun requestScan() {
        if (stopped || scanQueued) return
        scanQueued = true
        handler.postDelayed(scanRunnable, RESCAN_DELAY_MS)
    }

    private fun scan() {
        if (!context.isActive()) return
        // Scan view tree off main thread
        context.scope.launch(Dispatchers.Default) {
            try {
                val hosts = mutableListOf<View>()
                val elements = context.scanner.scan(root, screenName, hosts = hosts)
                if (!context.isActive()) return@launch
                context.discoveries.add(elements.map { it.second })
                PulseLog.d { "Scanning $screenName, found ${elements.size} interactive elements" }
                withContext(Dispatchers.Main) {
                    if (stopped) return@withContext
                    visibility.trackElements(elements)
                    if (hosts.isNotEmpty()) scanHosts(hosts)
                }
            } catch (_: Exception) {
                // View tree read on background thread can rarely race with layout; skip this scan
            }
        }
    }

    private fun scanHosts(hosts: List<View>) {
        if (!watchesDrawing) {
            // Compose scrolls and changes screens without a view layout, but never without drawing
            watchesDrawing = true
            root.viewTreeObserver.addOnPreDrawListener(this)
        }
        val elements = hosts.flatMap(context.scanner::scanHost)
        context.discoveries.add(elements.map { it.second })
        elements.forEach { (hosted, element) -> visibility.track(element, hosted.isVisible) }
        PulseLog.d { "Scanning $screenName, found ${elements.size} Compose elements" }
    }
}
