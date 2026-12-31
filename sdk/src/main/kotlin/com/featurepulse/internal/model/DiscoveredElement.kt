package com.featurepulse.internal.model

import com.google.gson.annotations.SerializedName

internal data class DiscoveredElement(
    @SerializedName("featureId")     val featureId: String,
    @SerializedName("elementType")   val viewClass: String,
    @SerializedName("resourceName")  val resourceName: String?,
    @SerializedName("screenName")    val screenName: String,
    @SerializedName("hierarchyPath") val hierarchyPath: String,
    /** False when the id depends on the element's position in the layout. */
    @SerializedName("stableId")      val stableId: Boolean
)

internal data class DiscoverPayload(
    /** True when a debug build reports it: the element exists, but may not be released yet. */
    @SerializedName("debug")    val debug: Boolean,
    @SerializedName("features") val features: List<DiscoveredElement>
)
