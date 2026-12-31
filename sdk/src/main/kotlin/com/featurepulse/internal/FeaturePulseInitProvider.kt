package com.featurepulse.internal

import android.content.ContentProvider
import android.content.ContentValues
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import com.featurepulse.FeaturePulse
import com.featurepulse.PulseConfig

/** Reads the `com.featurepulse.sdk.*` entries of the app's manifest. Null when there is no API key. */
internal fun manifestConfig(metaData: Bundle?, packageName: String): PulseConfig? {
    fun text(name: String) = metaData?.getString("com.featurepulse.sdk.$name")?.takeIf { it.isNotBlank() }

    val builder = PulseConfig.Builder()
        .setApiKey(text("API_KEY") ?: return null)
        .setAppId(text("APP_ID") ?: packageName)
        .setCountDebugEvents(metaData?.getBoolean("com.featurepulse.sdk.COUNT_DEBUG_EVENTS") ?: false)
    text("SERVER_URL")?.let(builder::setServerUrl)
    return builder.build()
}

class FeaturePulseInitProvider : ContentProvider() {

    override fun onCreate(): Boolean {
        val ctx = context?.applicationContext ?: return false
        val application = ctx as? android.app.Application ?: return false

        val appInfo = try {
            ctx.packageManager.getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
        } catch (_: PackageManager.NameNotFoundException) {
            return false
        }

        val config = manifestConfig(appInfo.metaData, ctx.packageName) ?: return false
        FeaturePulse.init(application, config)
        return true
    }

    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null
    override fun getType(uri: Uri): String? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
