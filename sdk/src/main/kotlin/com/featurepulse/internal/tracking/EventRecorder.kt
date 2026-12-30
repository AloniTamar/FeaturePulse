// sdk/src/main/kotlin/com/featurepulse/internal/tracking/EventRecorder.kt
package com.featurepulse.internal.tracking

import android.view.View
import com.featurepulse.internal.PulseLog
import com.featurepulse.internal.buffer.EventBuffer
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.Fingerprinter
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.model.EventType
import com.featurepulse.internal.model.RawEvent
import com.featurepulse.internal.session.SessionManager
import java.util.UUID

internal class EventRecorder(
    private val buffer: EventBuffer,
    private val sessionManager: SessionManager,
    private val deviceId: String,
    private val screens: ScreenRegistry,
    private val rules: IgnoreRules,
    private val discoveries: DiscoveryQueue,
    private val isActive: () -> Boolean
) {
    fun recordTap(view: View)        = record(view, EventType.TAP)
    fun recordLongPress(view: View)  = record(view, EventType.LONG_PRESS)
    fun recordImpression(view: View) = record(view, EventType.IMPRESSION)

    private fun record(view: View, type: EventType) {
        if (!isActive()) return
        val screen = screens.screenFor(view)
        if (rules.isScreenIgnored(screen) || rules.isViewIgnored(view)) return

        val element = Fingerprinter.describe(view, screen)
        // A view can be used before a scan has seen it; make sure the server learns about it too
        discoveries.add(listOf(element))
        buffer.add(
            RawEvent(
                eventId   = UUID.randomUUID().toString(),
                featureId = element.featureId,
                eventType = type,
                timestamp = System.currentTimeMillis(),
                sessionId = sessionManager.getOrCreateSession(),
                deviceId  = deviceId
            )
        )
        PulseLog.d { "Recorded $type on ${element.resourceName ?: element.viewClass} ($screen), ${buffer.size()} buffered" }
    }
}
