import { logger } from '../lib/logger'
import { runNightlyAggregation } from '../services/aggregation'

const DAY_MS = 86_400_000
const CHECK_HOUR_UTC = 2

function msUntilNextCheck(now = Date.now()): number {
  const today = new Date(now).setUTCHours(CHECK_HOUR_UTC, 0, 0, 0)
  return (today > now ? today : today + DAY_MS) - now
}

/**
 * With RUN_NIGHTLY_CHECK=true this server runs the nightly check itself. Turn it on for one server only.
 * Otherwise something outside has to call POST /api/v1/cron/nightly.
 */
export function startCronJobs(check: () => Promise<string[]> = runNightlyAggregation): void {
  if (process.env.RUN_NIGHTLY_CHECK !== 'true') {
    logger.info('Running in external-trigger mode — schedule POST /api/v1/cron/nightly')
    return
  }
  const scheduleNext = () => setTimeout(async () => {
    try {
      const failed = await check()
      if (failed.length > 0) logger.error({ failed }, 'Nightly check failed for some apps')
    } catch (err) {
      logger.error({ err }, 'Nightly check failed')
    }
    scheduleNext()
  }, msUntilNextCheck())
  scheduleNext()
  logger.info('Features are checked every night at 02:00 UTC')
}
