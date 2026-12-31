// sdk/src/main/kotlin/com/featurepulse/internal/sync/SyncWorker.kt
package com.featurepulse.internal.sync

import android.content.Context
import androidx.work.*
import com.featurepulse.FeaturePulse
import com.featurepulse.PulseConfig
import java.util.concurrent.TimeUnit

internal class SyncWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val succeeded = try {
            FeaturePulse.flushSuspending()
        } catch (e: Exception) {
            false
        }
        return resultFor(succeeded, runAttemptCount)
    }

    companion object {
        private const val WORK_NAME = "fp_sync_worker"
        private const val SYNC_NOW = "fp_sync_now"

        internal fun resultFor(succeeded: Boolean, attemptCount: Int): Result =
            when {
                succeeded -> Result.success()
                attemptCount < 3 -> Result.retry()
                else -> Result.failure()
            }

        /** Sends soon instead of waiting for the periodic run, still respecting the network settings. */
        fun syncNow(context: Context, config: PulseConfig, delaySeconds: Long = 0) {
            val request = OneTimeWorkRequestBuilder<SyncWorker>()
                .setInitialDelay(delaySeconds, TimeUnit.SECONDS)
                .setConstraints(constraints(config))
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(SYNC_NOW, ExistingWorkPolicy.KEEP, request)
        }

        private fun constraints(config: PulseConfig) = Constraints.Builder()
                .apply {
                    if (config.syncOnWifiOnly) {
                        setRequiredNetworkType(NetworkType.UNMETERED)
                    } else {
                        setRequiredNetworkType(NetworkType.CONNECTED)
                    }
                }
                .build()

        fun schedule(context: Context, config: PulseConfig) {
            val request = PeriodicWorkRequestBuilder<SyncWorker>(
                config.syncIntervalMs, TimeUnit.MILLISECONDS,
                (config.syncIntervalMs * 0.2).toLong().coerceAtLeast(5 * 60_000L), TimeUnit.MILLISECONDS
            )
                .setConstraints(constraints(config))
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }

        fun cancelAll(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
            WorkManager.getInstance(context).cancelUniqueWork(SYNC_NOW)
        }
    }
}
