// sdk/src/test/kotlin/com/featurepulse/internal/sync/SyncWorkerTest.kt
package com.featurepulse.internal.sync

import android.app.Application
import androidx.work.ListenableWorker.Result
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [30], application = Application::class)
class SyncWorkerTest {

    @Test
    fun `reports success when the flush succeeded`() {
        val result = SyncWorker.resultFor(succeeded = true, attemptCount = 0)
        assertEquals(Result.success(), result)
    }

    @Test
    fun `retries when the flush failed and attempts remain`() {
        val result = SyncWorker.resultFor(succeeded = false, attemptCount = 0)
        assertEquals(Result.retry(), result)
    }

    @Test
    fun `gives up after the flush has failed 3 times`() {
        val result = SyncWorker.resultFor(succeeded = false, attemptCount = 3)
        assertEquals(Result.failure(), result)
    }
}
