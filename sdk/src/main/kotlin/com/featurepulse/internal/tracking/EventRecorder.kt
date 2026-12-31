// sdk/src/main/kotlin/com/featurepulse/internal/tracking/EventRecorder.kt
package com.featurepulse.internal.tracking

import android.view.View
import com.featurepulse.internal.PulseLog
import com.featurepulse.internal.buffer.EventBuffer
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.Fingerprinter
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.model.DiscoveredElement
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
    /** False in debug builds: a developer trying a feature is not a user of it. */
    private val countUse: Boolean,
    private val isActive: () -> Boolean
) {
    fun recordTap(view: View) {
        if (!isActive()) return
        val enclosing = screens.screensAround(view)
        if (enclosing.any(rules::isScreenIgnored) || rules.isViewIgnored(view)) return
        recordTap(Fingerprinter.describe(view, enclosing.first()))
    }

    fun recordTap(element: DiscoveredElement)        = record(element, EventType.TAP)
    fun recordImpression(element: DiscoveredElement) = record(element, EventType.IMPRESSION)

    private fun record(element: DiscoveredElement, type: EventType) {
        if (!isActive()) return
        // A view can be used before a scan has seen it; make sure the server learns about it too
        discoveries.add(listOf(element))
        val name = "${element.resourceName ?: element.viewClass} (${element.screenName})"
        if (!countUse) {
            PulseLog.d { "Saw $type on $name, not counted in a debug build" }
            return
        }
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
        PulseLog.d { "Recorded $type on $name, ${buffer.size()} buffered" }
    }
}
