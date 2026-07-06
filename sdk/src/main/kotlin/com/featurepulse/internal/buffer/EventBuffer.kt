package com.featurepulse.internal.buffer

import com.featurepulse.internal.model.RawEvent
import java.util.ArrayDeque

internal class EventBuffer(private val maxSize: Int = 500) {
    init {
        require(maxSize > 0) { "EventBuffer: maxSize must be positive, got $maxSize" }
    }

    private val buffer = ArrayDeque<RawEvent>(maxSize)

    @Synchronized
    fun add(event: RawEvent) {
        if (buffer.size >= maxSize) buffer.poll()  // drop oldest
        buffer.offer(event)
    }

    /**
     * Re-queues [events] (older than anything currently buffered, e.g. a failed
     * send batch) ahead of the buffer's current contents, then trims from the
     * front so the newest [maxSize] events are kept — never lets older re-queued
     * events evict newer ones that arrived while the send was in flight.
     */
    @Synchronized
    fun restore(events: List<RawEvent>) {
        val merged = events + buffer
        buffer.clear()
        buffer.addAll(if (merged.size > maxSize) merged.subList(merged.size - maxSize, merged.size) else merged)
    }

    @Synchronized
    fun drainAll(): List<RawEvent> {
        val events = buffer.toList()
        buffer.clear()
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
