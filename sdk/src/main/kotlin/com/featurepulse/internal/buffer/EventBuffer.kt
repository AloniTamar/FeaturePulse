package com.featurepulse.internal.buffer

import com.featurepulse.internal.model.RawEvent
import java.util.ArrayDeque

/**
 * Holds events until they are sent. [onBatchReady] is called after every [batchSize] recorded
 * events; [maxSize] only matters when sending keeps failing, for example during a long time offline.
 */
internal class EventBuffer(
    private val maxSize: Int = 500,
    private val batchSize: Int = maxSize,
    private val onBatchReady: () -> Unit = {}
) {
    init {
        require(maxSize > 0) { "EventBuffer: maxSize must be positive, got $maxSize" }
    }

    private val buffer = ArrayDeque<RawEvent>()
    private var sinceLastBatch = 0

    fun add(event: RawEvent) {
        if (offer(event)) onBatchReady()
    }

    @Synchronized
    private fun offer(event: RawEvent): Boolean {
        if (buffer.size >= maxSize) buffer.poll()  // drop oldest
        buffer.offer(event)
        sinceLastBatch++
        if (sinceLastBatch < batchSize) return false
        sinceLastBatch = 0
        return true
    }

    /**
     * Re-queues [events] (older than anything currently buffered, e.g. a failed
     * send batch) ahead of the buffer's current contents, then trims from the
     * front so the newest [maxSize] events are kept — never lets older re-queued
     * events evict newer ones that arrived while the send was in flight.
     */
    @Synchronized
    fun restore(events: List<RawEvent>) {
        val merged = (events + buffer).takeLast(maxSize)
        buffer.clear()
        buffer.addAll(merged)
    }

    @Synchronized
    fun drainAll(): List<RawEvent> {
        val events = buffer.toList()
        buffer.clear()
        sinceLastBatch = 0
        return events
    }

    @Synchronized
    fun peek(): List<RawEvent> = buffer.toList()

    @Synchronized
    fun size(): Int = buffer.size

    @Synchronized
    fun isFull(): Boolean = buffer.size == maxSize

    @Synchronized
    fun clear() = buffer.clear()
}
