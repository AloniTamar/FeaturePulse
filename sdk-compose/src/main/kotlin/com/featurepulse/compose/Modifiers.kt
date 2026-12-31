package com.featurepulse.compose

import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.semantics

internal val ScreenKey = SemanticsPropertyKey<String>("FeaturePulseScreen")
internal val IgnoreKey = SemanticsPropertyKey<Boolean>("FeaturePulseIgnore")

/**
 * Names the screen that everything inside belongs to. Without it, elements belong to their fragment
 * or activity, so an app with a single activity would show all its Compose screens as one.
 */
fun Modifier.featurePulseScreen(name: String): Modifier = semantics { this[ScreenKey] = name }

/** Leaves out this element and everything inside it. */
fun Modifier.featurePulseIgnore(): Modifier = semantics { this[IgnoreKey] = true }
