package com.featurepulse.internal.discovery

import android.content.Context
import com.featurepulse.internal.model.DiscoveredElement
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

/**
 * Elements the server has not been told about yet. Without this registration the server has no
 * feature to attach events to. Pending elements are persisted so they survive process death.
 */
internal class DiscoveryQueue(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences("fp_discovery", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val known = HashSet<String>()
    private val pending = LinkedHashMap<String, DiscoveredElement>()

    init {
        load().forEach { if (known.add(it.featureId)) pending[it.featureId] = it }
    }

    @Synchronized
    fun add(elements: List<DiscoveredElement>) {
        var changed = false
        elements.forEach {
            if (known.add(it.featureId)) {
                pending[it.featureId] = it
                changed = true
            }
        }
        if (changed) save()
    }

    @Synchronized
    fun pending(): List<DiscoveredElement> = pending.values.toList()

    @Synchronized
    fun markSent(elements: List<DiscoveredElement>) {
        elements.forEach { pending.remove(it.featureId) }
        save()
    }

    @Synchronized
    fun clear() {
        pending.clear()
        known.clear()
        save()
    }

    private fun save() {
        if (pending.isEmpty()) prefs.edit().remove(KEY).apply()
        else prefs.edit().putString(KEY, gson.toJson(pending.values.toList())).apply()
    }

    private fun load(): List<DiscoveredElement> {
        val json = prefs.getString(KEY, null) ?: return emptyList()
        return try {
            val type = object : TypeToken<List<DiscoveredElement>>() {}.type
            gson.fromJson<List<DiscoveredElement>>(json, type) ?: emptyList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    private companion object { const val KEY = "pending_elements" }
}
