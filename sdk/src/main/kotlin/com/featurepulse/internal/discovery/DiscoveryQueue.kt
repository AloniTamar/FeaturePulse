package com.featurepulse.internal.discovery

import android.content.Context
import com.featurepulse.internal.model.DiscoveredElement
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.util.concurrent.TimeUnit

/**
 * Elements the server has not been told about yet. Without this registration the server has no
 * feature to attach events to. Pending elements are persisted so they survive process death.
 *
 * Sent ids are remembered too, so a restart does not register everything again. They are forgotten
 * weekly, and when [server] changes, in case the server no longer has them.
 */
internal class DiscoveryQueue(
    context: Context,
    private val server: String,
    private val onNew: () -> Unit = {},
    private val now: () -> Long = System::currentTimeMillis
) {

    private val prefs = context.applicationContext.getSharedPreferences("fp_discovery", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val sent = HashSet<String>()
    private val pending = LinkedHashMap<String, DiscoveredElement>()

    init {
        val age = now() - prefs.getLong(SENT_SINCE, 0)
        if (prefs.getString(SERVER, null) == server && age in 0 until TimeUnit.DAYS.toMillis(7)) {
            sent += prefs.getStringSet(SENT, null).orEmpty()
        } else {
            prefs.edit().putString(SERVER, server).putLong(SENT_SINCE, now()).remove(SENT).apply()
        }
        load().forEach { if (it.featureId !in sent) pending[it.featureId] = it }
    }

    fun add(elements: List<DiscoveredElement>) {
        synchronized(this) {
            val new = elements.filter { it.featureId !in sent && it.featureId !in pending }
            if (new.isEmpty()) return
            new.forEach { pending[it.featureId] = it }
            savePending()
        }
        onNew()
    }

    @Synchronized
    fun pending(): List<DiscoveredElement> = pending.values.toList()

    @Synchronized
    fun markSent(elements: List<DiscoveredElement>) {
        elements.forEach {
            pending.remove(it.featureId)
            sent += it.featureId
        }
        savePending()
        prefs.edit().putStringSet(SENT, HashSet(sent)).apply()
    }

    @Synchronized
    fun clear() {
        pending.clear()
        sent.clear()
        prefs.edit().remove(KEY).remove(SENT).apply()
    }

    private fun savePending() {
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

    private companion object {
        const val KEY = "pending_elements"
        const val SENT = "sent_ids"
        const val SENT_SINCE = "sent_since"
        const val SERVER = "server"
    }
}
