package com.featurepulse.compose

import android.view.View
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import com.featurepulse.internal.HostedElement
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33], qualifiers = "w400dp-h800dp")
class ComposeElementSourceTest {

    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val source = ComposeElementSource()

    private fun show(content: @Composable () -> Unit) { compose.setContent(content); compose.waitForIdle() }

    private fun host(): View {
        fun find(v: View): View? = if (source.handles(v)) v else
            (v as? ViewGroup)?.let { g -> (0 until g.childCount).firstNotNullOfOrNull { find(g.getChildAt(it)) } }
        return find(compose.activity.window.decorView) ?: throw AssertionError("no Compose host found")
    }

    private fun elements(): List<HostedElement> = compose.runOnIdle { source.elements(host()) }

    private fun tapOn(tag: String): HostedElement? {
        val center = compose.onNodeWithTag(tag).fetchSemanticsNode().boundsInWindow.center
        return compose.runOnIdle { source.elementAt(host(), center.x, center.y) }
    }

    @Test
    fun `a tagged button is identified by its tag, and a tap finds the same element`() {
        show { Column { Button({}, Modifier.testTag("btn_save")) { Text("Private text") }; Text("Not clickable") } }
        val found = elements().single()
        assertEquals(listOf("Button", "btn_save"), listOf(found.type, found.tag))
        assertEquals("btn_save", tapOn("btn_save")!!.tag)
    }

    @Test
    fun `an untagged element is found by position and never carries its text`() {
        show { Column { Button({}) { Text("Dana Levi") }; Switch(true, {}) } }
        val found = elements()
        assertEquals(listOf(null, null), found.map { it.tag })
        assertEquals(2, found.map { it.path }.distinct().size)
        assertFalse(found.any { (it.path + it.type).contains("Dana") })
    }

    @Test
    fun `rows of a lazy list are one feature, with or without a tag`() {
        show {
            LazyColumn {
                items(3) { Box(Modifier.size(50.dp).testTag("row_$it").clickable { }) }
                items(3) { Box(Modifier.size(50.dp).clickable { }) }
            }
        }
        val found = elements()
        assertEquals(6, found.size)
        assertEquals(setOf("row_*", null), found.map { it.tag }.toSet())
        assertEquals(1, found.filter { it.tag == null }.map { it.path }.distinct().size)
    }

    @Test
    fun `numbers in tags outside a list are kept, ids are not`() {
        show {
            Column {
                Button({}, Modifier.testTag("tab_1")) { }
                Button({}, Modifier.testTag("order_123e4567-e89b-12d3-a456-426614174000")) { }
            }
        }
        assertEquals(listOf("tab_1", "order_*"), elements().map { it.tag })
    }

    @Test
    fun `an element below the fold exists but is not visible`() {
        show {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Button({}, Modifier.testTag("top")) { }
                Box(Modifier.height(2000.dp))
                Button({}, Modifier.testTag("bottom")) { }
            }
        }
        val visible = elements().associate { it.tag to compose.runOnIdle { it.isVisible() } }
        assertEquals(mapOf("top" to true, "bottom" to false), visible)
    }

    @Test
    fun `a tap on a disabled button is not use`() {
        show { Button({}, Modifier.testTag("off"), enabled = false) { } }
        assertEquals("off", elements().single().tag)
        assertNull(tapOn("off"))
    }

    @Test
    fun `the closest screen name wins and ignored content is left out`() {
        show {
            Column(Modifier.featurePulseScreen("Home")) {
                Button({}, Modifier.testTag("a")) { }
                Column(Modifier.featurePulseScreen("Details")) { Button({}, Modifier.testTag("b")) { } }
                Column(Modifier.featurePulseIgnore()) { Button({}, Modifier.testTag("secret")) { } }
            }
        }
        assertEquals(mapOf("a" to "Home", "b" to "Details"), elements().associate { it.tag to it.screen })
        assertNull(tapOn("secret"))
    }
}
