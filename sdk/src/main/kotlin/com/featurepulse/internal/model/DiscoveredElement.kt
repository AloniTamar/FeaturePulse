package com.featurepulse.internal.model

import com.google.gson.annotations.SerializedName

internal data class DiscoveredElement(
    @SerializedName("featureId")     val featureId: String,
    @SerializedName("elementType")   val viewClass: String,
    @SerializedName("resourceName")  val resourceName: String?,
    @SerializedName("screenName")    val screenName: String,
    @SerializedName("hierarchyPath") val hierarchyPath: String
)

internal data class DiscoverPayload(
    @SerializedName("features") val features: List<DiscoveredElement>
)
