package com.featurepulse

import android.app.Activity
import android.app.Application
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.test.core.app.ApplicationProvider
import com.featurepulse.internal.buffer.EventBuffer
import com.featurepulse.internal.discovery.DiscoveryQueue
import com.featurepulse.internal.discovery.IgnoreRules
import com.featurepulse.internal.discovery.ScreenRegistry
import com.featurepulse.internal.discovery.ViewTreeScanner
import com.featurepulse.internal.model.DiscoveredElement
import com.featurepulse.internal.session.SessionManager
import com.featurepulse.internal.tracking.EventRecorder
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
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

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33], application = Application::class)
class DiscoveryTest {

    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val screens = ScreenRegistry()
    private val rules = IgnoreRules()
    private val scanner = ViewTreeScanner(screens, rules)
    private lateinit var server: MockWebServer

    @Before
    fun setUp() {
        server = MockWebServer().apply { start() }
        FeaturePulse.reset()
    }

    @After
    fun tearDown() {
        server.shutdown()
        FeaturePulse.reset()
    }

    private fun initSdk() = FeaturePulse.init(
        app,
        PulseConfig.Builder()
            .setApiKey("fp_test")
            .setAppId("app").setCountDebugEvents(true)
            .setServerUrl(server.url("/").toString().trimEnd('/'))
            .build()
    )

    private fun element(id: String) = DiscoveredElement(id, "Button", null, "Main", "Button[0]", false)

    private fun recorder(buffer: EventBuffer, queue: DiscoveryQueue, isActive: () -> Boolean = { true }) =
        EventRecorder(buffer, SessionManager(), "dev", screens, rules, queue, true, isActive)

    @Test
    fun `flush registers features before sending events`() = runBlocking {
        initSdk()
        val activity = Robolectric.buildActivity(Activity::class.java).create().get()
        recorder(FeaturePulse.getBuffer(), FeaturePulse.getDiscoveries()).recordTap(Button(activity))
        server.enqueue(MockResponse().setBody("{}"))
        server.enqueue(MockResponse().setBody("{}"))

        assertTrue(FeaturePulse.flushSuspending())

        val discover = server.takeRequest(2, TimeUnit.SECONDS)!!
        assertEquals("/api/v1/events/discover", discover.path)
        val body = discover.body.readUtf8()
        assertTrue(body, body.contains("\"elementType\":\"Button\""))
        // The server schema requires the key to be present even when there is no resource id
        assertTrue(body, body.contains("\"resourceName\":null"))
        assertEquals("/api/v1/events/batch", server.takeRequest(2, TimeUnit.SECONDS)!!.path)
        assertTrue(FeaturePulse.getDiscoveries().pending().isEmpty())
    }

    @Test
    fun `failed registration keeps both features and events for the next attempt`() = runBlocking {
        initSdk()
        recorder(FeaturePulse.getBuffer(), FeaturePulse.getDiscoveries()).recordTap(Button(app))
        server.enqueue(MockResponse().setResponseCode(500))

        assertFalse(FeaturePulse.flushSuspending())

        assertEquals(1, FeaturePulse.getDiscoveries().pending().size)
        assertEquals(1, FeaturePulse.getBuffer().size())
        assertEquals(1, server.requestCount)
    }

    @Test
    fun `resuming an activity discovers its buttons`() {
        initSdk()
        val controller = Robolectric.buildActivity(Activity::class.java).create()
        controller.get().setContentView(Button(controller.get()))
        controller.start().resume().visible()

        val deadline = System.currentTimeMillis() + 5_000
        while (FeaturePulse.getDiscoveries().pending().isEmpty() && System.currentTimeMillis() < deadline) {
            shadowOf(Looper.getMainLooper()).idleFor(100, TimeUnit.MILLISECONDS)
            Thread.sleep(20)
        }
        assertTrue(FeaturePulse.getDiscoveries().pending().any { it.viewClass == "Button" && it.screenName == "Activity" })
    }

    @Test
    fun `pending features survive process death and are not queued twice`() {
        DiscoveryQueue(app, "app").add(listOf(element("a"), element("a"), element("b")))
        val restored = DiscoveryQueue(app, "app")
        assertEquals(listOf("a", "b"), restored.pending().map { it.featureId })
        restored.markSent(restored.pending())
        restored.add(listOf(element("a")))
        assertTrue(restored.pending().isEmpty())
        assertTrue(DiscoveryQueue(app, "app").pending().isEmpty())
    }

    @Test
    fun `scan and events agree on the fingerprint inside a fragment`() {
        val button = Button(app)
        val fragmentRoot = FrameLayout(app).apply { addView(button) }
        val root = LinearLayout(app).apply { addView(fragmentRoot) }
        screens.currentActivityScreen = "MainActivity"
        screens.registerFragmentRoot(fragmentRoot, "ProfileFragment")

        val scanned = scanner.scan(root, "MainActivity").single().second
        val buffer = EventBuffer()
        recorder(buffer, DiscoveryQueue(app, "app")).recordTap(button)

        assertEquals("ProfileFragment", scanned.screenName)
        assertEquals(scanned.featureId, buffer.peek().single().featureId)
    }

    @Test
    fun `rows of a list are one feature`() {
        val list = RecyclerView(app).apply {
            layoutManager = LinearLayoutManager(app)
            adapter = object : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
                override fun getItemCount() = 3
                override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {}
                override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
                    object : RecyclerView.ViewHolder(Button(parent.context)) {}
            }
            measure(
                View.MeasureSpec.makeMeasureSpec(500, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(1000, View.MeasureSpec.EXACTLY)
            )
            layout(0, 0, 500, 1000)
        }
        val rows = scanner.scan(FrameLayout(app).apply { addView(list) }, "Main").filter { it.first is Button }
        assertEquals(3, rows.size)
        assertEquals(1, rows.map { it.second.featureId }.distinct().size)
    }

    @Test
    fun `ignored views and screens are neither discovered nor recorded`() {
        val button = Button(app).apply { id = 42 }
        val other = Button(app)
        val root = LinearLayout(app).apply { addView(button); addView(other) }
        screens.currentActivityScreen = "Main"
        rules.ignoreView(42)
        assertEquals(listOf<View>(other), scanner.scan(root, "Main").map { it.first })

        rules.ignoreScreen("Main")
        assertTrue(scanner.scan(root, "Main").isEmpty())
        val buffer = EventBuffer()
        recorder(buffer, DiscoveryQueue(app, "app")).apply { recordTap(button); recordTap(other) }
        assertEquals(0, buffer.size())
    }

    @Test
    fun `nothing is recorded while tracking is off`() {
        val buffer = EventBuffer()
        val queue = DiscoveryQueue(app, "app")
        recorder(buffer, queue) { false }.recordTap(Button(app))
        assertEquals(0, buffer.size())
        assertTrue(queue.pending().isEmpty())
    }

    @Test
    fun `pausing the SDK stops taps`() {
        initSdk()
        val controller = Robolectric.buildActivity(Activity::class.java).create()
        val activity = controller.get()
        activity.setContentView(Button(activity).apply { setOnClickListener { } })
        controller.start().resume().visible()
        shadowOf(Looper.getMainLooper()).idle()

        fun tap() = listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP).forEach { action ->
            val event = MotionEvent.obtain(0, 0, action, 50f, 200f, 0)
            activity.window.callback.dispatchTouchEvent(event)
            event.recycle()
        }
        fun taps() = FeaturePulse.getBuffer().peek().count { it.eventType.name == "TAP" }

        tap()
        assertEquals(1, taps())
        FeaturePulse.pause()
        tap()
        assertEquals(1, taps())
    }
}
