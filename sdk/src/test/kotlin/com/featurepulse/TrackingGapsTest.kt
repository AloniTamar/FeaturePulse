package com.featurepulse

import android.app.Activity
import android.app.Application
import android.app.Dialog
import android.content.pm.ApplicationInfo
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupMenu
import androidx.test.core.app.ApplicationProvider
import androidx.work.WorkManager
import androidx.work.testing.WorkManagerTestInitHelper
import com.featurepulse.internal.ElementSource
import com.featurepulse.internal.HostedElement
import com.featurepulse.internal.buffer.EventBuffer
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.Fingerprinter
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.discovery.ViewTreeScanner
import com.featurepulse.internal.model.DiscoveredElement
import com.featurepulse.internal.model.EventType
import com.featurepulse.internal.model.RawEvent
import com.featurepulse.internal.session.SessionManager
import com.featurepulse.internal.tracking.EventRecorder
import com.featurepulse.internal.tracking.TouchInterceptor
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.concurrent.TimeUnit

/** Cases where missing data would make a used feature look safe to remove. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33], application = Application::class)
class TrackingGapsTest {

    private val app = ApplicationProvider.getApplicationContext<Application>()
    private lateinit var server: MockWebServer

    @Before
    fun setUp() {
        server = MockWebServer().apply {
            dispatcher = object : Dispatcher() {
                override fun dispatch(request: RecordedRequest) = MockResponse().setBody("{}")
            }
            start()
        }
        FeaturePulse.reset()
    }

    @After
    fun tearDown() {
        FeaturePulse.reset()
        server.shutdown()
    }

    private fun initSdk(batchSize: Int = 500, countDebugEvents: Boolean = true) = FeaturePulse.init(
        app,
        PulseConfig.Builder().setApiKey("fp_test").setAppId("app").setBatchSize(batchSize).setCountDebugEvents(countDebugEvents)
            .setServerUrl(server.url("/").toString().trimEnd('/')).build()
    )

    private fun element(id: String) = DiscoveredElement(id, "Button", null, "Main", "Button[0]", false)
    private fun event(i: Int) = RawEvent("e$i", "f", EventType.TAP, System.currentTimeMillis(), "s", "d")
    private fun taps() = FeaturePulse.getBuffer().peek().filter { it.eventType == EventType.TAP }

    /** Scans run on a background thread, so let both loopers make progress. */
    private fun waitUntil(condition: () -> Boolean) {
        val deadline = System.currentTimeMillis() + 5_000
        while (!condition() && System.currentTimeMillis() < deadline) {
            shadowOf(Looper.getMainLooper()).idleFor(100, TimeUnit.MILLISECONDS)
            Thread.sleep(20)
        }
        assertTrue("condition not met in time", condition())
    }

    private fun resumedActivity(): Activity {
        val controller = Robolectric.buildActivity(Activity::class.java).create()
        controller.get().setContentView(FrameLayout(controller.get()))
        controller.start().resume().visible()
        return controller.get()
    }

    // --- dialogs and menus ---
    // Curtains hooks into the platform's window list once per process, but Robolectric replaces that
    // list after every test. An SDK level that no other test uses gives each of these a fresh start.

    @Test
    @Config(sdk = [31])
    fun `a dialog button is discovered and its taps are recorded`() {
        initSdk()
        val activity = resumedActivity()
        val dialog = Dialog(activity)
        val button = Button(activity).apply { id = android.R.id.copy; setOnClickListener { } }
        dialog.setContentView(button)
        dialog.show()

        waitUntil { FeaturePulse.getDiscoveries().pending().any { it.resourceName == "copy" } }
        val found = FeaturePulse.getDiscoveries().pending().first { it.resourceName == "copy" }
        assertEquals("Activity", found.screenName)

        val location = IntArray(2).also(button::getLocationOnScreen)
        listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP).forEach { action ->
            val e = MotionEvent.obtain(0, 0, action, location[0] + 1f, location[1] + 1f, 0)
            dialog.window!!.callback.dispatchTouchEvent(e)
            e.recycle()
        }
        assertEquals(listOf(found.featureId), taps().map { it.featureId })
    }

    @Test
    @Config(sdk = [32])
    fun `menu items are discovered and choosing one is recorded without breaking the menu`() {
        initSdk()
        val activity = resumedActivity()
        val anchor = Button(activity)
        (activity.findViewById<View>(android.R.id.content) as FrameLayout).addView(anchor)
        shadowOf(Looper.getMainLooper()).idle()
        var chosen = 0
        val menu = PopupMenu(activity, anchor).apply {
            menu.add(0, android.R.id.copy, 0, "Private title")
            menu.add(0, android.R.id.paste, 1, "Other")
            setOnMenuItemClickListener { chosen = it.itemId; true }
            show()
        }
        waitUntil { FeaturePulse.getDiscoveries().pending().count { it.viewClass == "MenuItem" } == 2 }
        val copy = FeaturePulse.getDiscoveries().pending().first { it.resourceName == "copy" }
        assertFalse(FeaturePulse.getDiscoveries().pending().toString().contains("Private title"))

        val list = android.view.inspector.WindowInspector.getGlobalWindowViews().firstNotNullOf { findList(it) }
        list.performItemClick(list.getChildAt(0), 0, 0)

        assertEquals(android.R.id.copy, chosen)
        assertEquals(listOf(copy.featureId), taps().map { it.featureId })
        menu.dismiss()
    }

    private fun findList(view: View): android.widget.ListView? {
        if (view is android.widget.ListView) return view
        if (view is android.view.ViewGroup) for (i in 0 until view.childCount) findList(view.getChildAt(i))?.let { return it }
        return null
    }

    // --- losing events ---

    @Test
    fun `reaching the batch size asks for a sync and drops nothing`() {
        WorkManagerTestInitHelper.initializeTestWorkManager(app)
        initSdk(batchSize = 50)
        fun queued() = WorkManager.getInstance(app).getWorkInfosForUniqueWork("fp_sync_now").get().size

        repeat(49) { FeaturePulse.getBuffer().add(event(it)) }
        assertEquals(0, queued())
        repeat(11) { FeaturePulse.getBuffer().add(event(49 + it)) }

        assertEquals(1, queued())
        assertEquals(60, FeaturePulse.getBuffer().size())
    }

    @Test
    fun `a backlog is sent in requests the server accepts`() = runBlocking {
        initSdk()
        repeat(1200) { FeaturePulse.getBuffer().add(event(it)) }
        assertTrue(FeaturePulse.flushSuspending())
        assertEquals(0, FeaturePulse.getBuffer().size())
        val sizes = List(server.requestCount) { server.takeRequest().body.readUtf8().split("\"eventId\"").size - 1 }
        assertEquals(listOf(500, 500, 200), sizes)
    }

    // --- identity ---

    @Test
    fun `only app resource ids count as a stable identity`() {
        val framework = Fingerprinter.describe(Button(app).apply { id = android.R.id.button1 }, "Main")
        val none = Fingerprinter.describe(Button(app), "Main")
        val own = Fingerprinter.describe(Button(app).apply { id = androidx.fragment.R.id.fragment_container_view_tag }, "Main")
        assertEquals(listOf(false, false, true), listOf(framework, none, own).map { it.stableId })
    }

    @Test
    fun `a sent feature is not registered again after a restart`() {
        DiscoveryQueue(app, "app").apply { add(listOf(element("x"))); markSent(pending()) }
        assertTrue(DiscoveryQueue(app, "app").apply { add(listOf(element("x"))) }.pending().isEmpty())
    }

    @Test
    fun `features are registered again for another app and after a week`() {
        DiscoveryQueue(app, "app").apply { add(listOf(element("x"))); markSent(pending()) }
        assertEquals(1, DiscoveryQueue(app, "other").apply { add(listOf(element("x"))) }.pending().size)

        DiscoveryQueue(app, "app").apply { add(listOf(element("y"))); markSent(pending()) }
        val nextWeek = System.currentTimeMillis() + TimeUnit.DAYS.toMillis(8)
        assertEquals(1, DiscoveryQueue(app, "app") { nextWeek }.apply { add(listOf(element("y"))) }.pending().size)
    }

    @Test
    fun `requests carry the device id used for rate limiting`() = runBlocking {
        initSdk()
        FeaturePulse.getBuffer().add(event(1))
        FeaturePulse.flushSuspending()
        assertEquals(16, server.takeRequest().getHeader("X-Device-Id")!!.length)
    }

    // --- opting out ---

    @Test
    fun `ignoring an activity also ignores fragments inside it`() {
        val screens = ScreenRegistry()
        val rules = IgnoreRules()
        val button = Button(app)
        val fragment = FrameLayout(app).apply { addView(button) }
        val root = LinearLayout(app).apply { addView(fragment) }
        screens.currentActivityScreen = "PaymentActivity"
        screens.registerFragmentRoot(fragment, "CardFragment")
        rules.ignoreScreen("PaymentActivity")

        val buffer = EventBuffer()
        EventRecorder(buffer, SessionManager(), "d", screens, rules, DiscoveryQueue(app, "app"), true) { true }.recordTap(button)

        assertEquals(0, buffer.size())
        assertTrue(ViewTreeScanner(screens, rules).scan(root, "PaymentActivity").isEmpty())
    }

    @Test
    fun `disable survives a restart and resume until enable is called`() {
        initSdk()
        FeaturePulse.disable()
        FeaturePulse.reset()   // process death: memory is gone, preferences stay
        initSdk()
        assertFalse(FeaturePulse.isEnabled())
        FeaturePulse.resume()
        assertFalse(FeaturePulse.isEnabled())
        FeaturePulse.enable()
        assertTrue(FeaturePulse.isEnabled())
        FeaturePulse.reset()
        initSdk()
        assertTrue(FeaturePulse.isEnabled())
    }

    @Test
    fun `disable before init is respected`() {
        FeaturePulse.disable()
        initSdk()
        assertFalse(FeaturePulse.isEnabled())
    }

    // --- elements inside views that draw their own content ---

    private class FakeSource(val host: View, val tag: String?, val screen: String? = null) : ElementSource {
        private val element get() = HostedElement("Button", tag, "/Button[0]", screen) { true }
        override fun handles(view: View) = view === host
        override fun elements(host: View) = listOf(element)
        override fun elementAt(host: View, screenX: Float, screenY: Float) = element
    }

    @Test
    fun `a hosted element keeps the id of a view with the same name, and is unstable without one`() {
        val screens = ScreenRegistry().apply { currentActivityScreen = "Main" }
        val host = View(app)
        val root = FrameLayout(app).apply { addView(host) }
        val hosts = mutableListOf<View>()
        val tagged = ViewTreeScanner(screens, IgnoreRules(), listOf(FakeSource(host, "btn_save")))
        tagged.scan(root, "Main", hosts = hosts)

        assertEquals(listOf(host), hosts)
        val found = tagged.scanHost(host).single().second
        assertEquals(Fingerprinter.sha256("Main:btn_save"), found.featureId)
        assertTrue(found.stableId)
        assertFalse(ViewTreeScanner(screens, IgnoreRules(), listOf(FakeSource(host, null))).scanHost(host).single().second.stableId)
    }

    @Test
    fun `a hosted element uses its own screen name, and is ignored with any screen around it`() {
        val screens = ScreenRegistry().apply { currentActivityScreen = "Main" }
        val host = View(app)
        val rules = IgnoreRules()
        val scanner = ViewTreeScanner(screens, rules, listOf(FakeSource(host, "a", "Details")))
        assertEquals("Details", scanner.hostedElementAt(host, 0f, 0f)!!.screenName)
        rules.ignoreScreen("Main")
        assertNull(scanner.hostedElementAt(host, 0f, 0f))
        assertTrue(scanner.scanHost(host).isEmpty())
    }

    @Test
    fun `a tap goes to the hosted element, or to the clickable view around it`() {
        val activity = resumedActivity()
        val host = View(activity)
        val parent = FrameLayout(activity).apply { isClickable = true; addView(host) }
        activity.setContentView(parent)
        shadowOf(Looper.getMainLooper()).idle()
        val log = mutableListOf<String>()
        fun tap(hostHasElement: Boolean) {
            val interceptor = TouchInterceptor(
                activity.window.callback, parent,
                onTapInside = { view, _, _ -> (view === host && hostHasElement).also { if (it) log += "hosted" } },
                onTap = { log += if (it === parent) "parent" else "other" }
            )
            val at = IntArray(2).also(host::getLocationOnScreen)
            listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP).forEach { action ->
                val e = MotionEvent.obtain(0, 0, action, at[0] + 5f, at[1] + 5f, 0)
                interceptor.dispatchTouchEvent(e)
                e.recycle()
            }
        }
        tap(true)
        tap(false)
        assertEquals(listOf("hosted", "parent"), log)
    }

    // --- debug builds ---

    private fun useAButtonIn(debuggable: Boolean, countDebugEvents: Boolean = false): Pair<Int, String> {
        app.applicationInfo.flags = if (debuggable) app.applicationInfo.flags or ApplicationInfo.FLAG_DEBUGGABLE
            else app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE.inv()
        initSdk(countDebugEvents = countDebugEvents)
        val activity = resumedActivity()
        val button = Button(activity).apply { id = android.R.id.copy; setOnClickListener { } }
        (activity.findViewById<View>(android.R.id.content) as FrameLayout).addView(button)
        shadowOf(Looper.getMainLooper()).idle()
        val time = android.os.SystemClock.uptimeMillis()
        val at = IntArray(2).also(button::getLocationOnScreen).let { it[0] + 1f to it[1] + 1f }
        listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP).forEach {
            activity.window.callback.dispatchTouchEvent(MotionEvent.obtain(time, time, it, at.first, at.second, 0))
        }
        waitUntil { FeaturePulse.getDiscoveries().pending().isNotEmpty() }
        val taps = taps().size
        runBlocking { FeaturePulse.flushSuspending() }
        val requests = generateSequence { server.takeRequest(100, TimeUnit.MILLISECONDS) }.toList()
        return taps to requests.first { it.path!!.endsWith("/discover") }.body.readUtf8()
    }

    @Test
    fun `a debug build registers what exists without counting use`() {
        val (taps, discover) = useAButtonIn(debuggable = true)
        assertEquals(0, taps)
        assertTrue(discover, discover.contains("\"debug\":true"))
    }

    @Test
    fun `a release build counts use`() {
        val (taps, discover) = useAButtonIn(debuggable = false)
        assertEquals(1, taps)
        assertTrue(discover, discover.contains("\"debug\":false"))
    }

    @Test
    fun `a debug build can be told to count use, to try the whole flow`() {
        val (taps, discover) = useAButtonIn(debuggable = true, countDebugEvents = true)
        assertEquals(1, taps)
        assertTrue(discover, discover.contains("\"debug\":false"))
    }

    @Test
    fun `a release build registers again what a debug build on the same device had registered`() {
        useAButtonIn(debuggable = true)
        FeaturePulse.reset()
        assertTrue(useAButtonIn(debuggable = false).second.contains("copy"))
    }

    private fun syncsAskedForByANewElement(debuggable: Boolean): Int {
        app.applicationInfo.flags = if (debuggable) app.applicationInfo.flags or ApplicationInfo.FLAG_DEBUGGABLE
            else app.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE.inv()
        WorkManagerTestInitHelper.initializeTestWorkManager(app)
        initSdk(countDebugEvents = false)
        FeaturePulse.getDiscoveries().add(listOf(element("new")))
        return WorkManager.getInstance(app).getWorkInfosForUniqueWork("fp_sync_now").get().size
    }

    @Test
    fun `a debug build registers new elements right away, so the developer sees them in the portal`() {
        assertEquals(1, syncsAskedForByANewElement(debuggable = true))
    }

    @Test
    fun `a release build waits for the next sync, to save battery`() {
        assertEquals(0, syncsAskedForByANewElement(debuggable = false))
    }
}
