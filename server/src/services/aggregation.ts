import { prisma } from '../db/client'
import { classifyAllFeatures } from './classification'
import { generateAndSaveInsights } from './insights'

export async function aggregateDay(appId: string, date: Date): Promise<void> {
  const startOfDay = new Date(date)
  startOfDay.setUTCHours(0, 0, 0, 0)
  const endOfDay = new Date(startOfDay)
  endOfDay.setUTCDate(endOfDay.getUTCDate() + 1)

  // Single query replaces the old N+1 loop
  const featureStats = await prisma.$queryRaw<{
    featureId: string
    impressions: bigint
    interactions: bigint
    uniqueViewers: bigint
    uniqueUsers: bigint
  }[]>`
    SELECT
      "featureId",
      COUNT(*) FILTER (WHERE "eventType" = 'IMPRESSION')  AS impressions,
      COUNT(*) FILTER (WHERE "eventType" != 'IMPRESSION') AS interactions,
      -- Whoever used a feature also saw it, even if they were faster than the impression threshold
      COUNT(DISTINCT "deviceId")                           AS "uniqueViewers",
      COUNT(DISTINCT "deviceId") FILTER (WHERE "eventType" != 'IMPRESSION') AS "uniqueUsers"
    FROM "RawEvent"
    WHERE "appId" = ${appId}
      AND "timestamp" >= ${startOfDay}
      AND "timestamp" < ${endOfDay}
      -- Events may arrive for a feature that was never registered; DailyAggregate requires one
      AND EXISTS (SELECT 1 FROM "Feature" f WHERE f."id" = "RawEvent"."featureId")
    GROUP BY "featureId"
  `

  if (featureStats.length > 0) {
    await Promise.all(
      featureStats.map(row => {
        const impressions     = Number(row.impressions)
        const interactions    = Number(row.interactions)
        const uniqueViewers   = Number(row.uniqueViewers)
        const uniqueUsers     = Number(row.uniqueUsers)
        const interactionRate = impressions > 0 ? interactions / impressions : 0
        return prisma.dailyAggregate.upsert({
          where: { featureId_date: { featureId: row.featureId, date: startOfDay } },
          update: { impressions, interactions, uniqueViewers, uniqueUsers, interactionRate, appId },
          create: { featureId: row.featureId, appId, date: startOfDay, impressions, interactions, uniqueViewers, uniqueUsers, interactionRate },
        })
      })
    )
  }

  // App-level DAU — one query, not a sum of per-feature uniqueUsers (avoids double-counting)
  const [appStats] = await prisma.$queryRaw<{
    uniqueUsers: bigint
    totalImpressions: bigint
    totalInteractions: bigint
  }[]>`
    SELECT
      COUNT(DISTINCT "deviceId")                           AS "uniqueUsers",
      COUNT(*) FILTER (WHERE "eventType" = 'IMPRESSION')  AS "totalImpressions",
      COUNT(*) FILTER (WHERE "eventType" != 'IMPRESSION') AS "totalInteractions"
    FROM "RawEvent"
    WHERE "appId" = ${appId}
      AND "timestamp" >= ${startOfDay}
      AND "timestamp" < ${endOfDay}
  `

  await prisma.appDailyStats.upsert({
    where: { appId_date: { appId, date: startOfDay } },
    update: {
      dailyActiveUsers:  Number(appStats?.uniqueUsers ?? 0),
      totalImpressions:  Number(appStats?.totalImpressions ?? 0),
      totalInteractions: Number(appStats?.totalInteractions ?? 0),
    },
    create: {
      appId, date: startOfDay,
      dailyActiveUsers:  Number(appStats?.uniqueUsers ?? 0),
      totalImpressions:  Number(appStats?.totalImpressions ?? 0),
      totalInteractions: Number(appStats?.totalInteractions ?? 0),
    },
  })
}

export async function updateLastInteractions(appId: string): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "Feature" f
    SET "lastInteraction" = e."latest"
    FROM (
      SELECT "featureId", MAX("timestamp") AS "latest"
      FROM "RawEvent"
      WHERE "appId" = ${appId} AND "eventType" != 'IMPRESSION'
      GROUP BY "featureId"
    ) e
    WHERE f."id" = e."featureId"
      AND (f."lastInteraction" IS NULL OR f."lastInteraction" < e."latest")
  `
}

/** Remembers when each device last saw and used each feature. Safe to repeat over the same events. */
async function recordDevices(appId: string): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "FeatureDevice" ("featureId", "deviceId", "lastSeen", "lastUsed")
    SELECT e."featureId", e."deviceId", MAX(e."timestamp"), MAX(e."timestamp") FILTER (WHERE e."eventType" != 'IMPRESSION')
    FROM "RawEvent" e
    JOIN "Feature" f ON f."id" = e."featureId"
    WHERE e."appId" = ${appId} AND e."deviceId" IS NOT NULL
    GROUP BY e."featureId", e."deviceId"
    ON CONFLICT ("featureId", "deviceId") DO UPDATE SET
      "lastSeen" = GREATEST("FeatureDevice"."lastSeen", EXCLUDED."lastSeen"),
      "lastUsed" = GREATEST("FeatureDevice"."lastUsed", EXCLUDED."lastUsed")
  `
  await prisma.$executeRaw`
    INSERT INTO "AppDevice" ("appId", "deviceId", "lastActive")
    SELECT "appId", "deviceId", MAX("timestamp")
    FROM "RawEvent"
    WHERE "appId" = ${appId} AND "deviceId" IS NOT NULL
    GROUP BY "appId", "deviceId"
    ON CONFLICT ("appId", "deviceId") DO UPDATE SET
      "lastActive" = GREATEST("AppDevice"."lastActive", EXCLUDED."lastActive")
  `
}

/** Verdicts look back two windows, so nothing older is kept. */
async function forgetOldDevices(appId: string, windowDays: number): Promise<void> {
  const cutoff = new Date(Date.now() - 2 * windowDays * 86_400_000)
  await prisma.$transaction([
    prisma.featureDevice.deleteMany({ where: { feature: { appId }, lastSeen: { lt: cutoff } } }),
    prisma.appDevice.deleteMany({ where: { appId, lastActive: { lt: cutoff } } }),
    // If the window grows later, features wait until the longer period has been recorded
    prisma.app.updateMany({ where: { id: appId, deviceDataSince: { lt: cutoff } }, data: { deviceDataSince: cutoff } }),
  ])
}

/** Ingestion accepts events up to this old, so a finished day can still change. */
const LATE_EVENT_DAYS = 7

function startOfUtcDay(daysAgo: number): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - daysAgo)
  return d
}

/** Recomputes yesterday, and any earlier day that still has all of its raw events. */
async function aggregateRecentDays(appId: string, retentionDays: number): Promise<void> {
  const oldest = startOfUtcDay(Math.max(1, Math.min(retentionDays, LATE_EVENT_DAYS)))
  const rows = await prisma.$queryRaw<{ day: Date }[]>`
    SELECT DISTINCT date_trunc('day', "timestamp") AS day
    FROM "RawEvent"
    WHERE "appId" = ${appId} AND "timestamp" >= ${oldest} AND "timestamp" < ${startOfUtcDay(1)}
    ORDER BY day
  `
  for (const { day } of rows) await aggregateDay(appId, day)
  // Always written, so a day without any activity shows as zero
  await aggregateDay(appId, startOfUtcDay(1))
}

/** Processes every app even if some fail, and returns the ids of the apps that failed. */
export async function runNightlyAggregation(appIds?: string[]): Promise<string[]> {
  console.log('[Cron] Starting nightly aggregation…')
  const apps = await prisma.app.findMany({
    where: appIds ? { id: { in: appIds } } : undefined,
    select: { id: true, eventRetentionDays: true, windowDays: true, aiInsightsEnabled: true, aiInsightsMode: true },
  })

  const failed: string[] = []
  for (const app of apps) {
    try {
      const retentionDays = app.eventRetentionDays ?? 7
      await aggregateRecentDays(app.id, retentionDays)
      await updateLastInteractions(app.id)
      await recordDevices(app.id)
      await forgetOldDevices(app.id, app.windowDays)
      await classifyAllFeatures(app.id)

      // Whole days only: a partly deleted day would be recomputed with numbers that are too low
      const cutoff = startOfUtcDay(retentionDays)
      await prisma.rawEvent.deleteMany({ where: { appId: app.id, timestamp: { lt: cutoff } } })
    } catch (e) {
      console.error(`[Cron] Aggregation failed for ${app.id}:`, e)
      failed.push(app.id)
      continue
    }

    if (app.aiInsightsEnabled && app.aiInsightsMode === 'nightly') {
      await generateAndSaveInsights(app.id).catch(e =>
        console.error(`[Cron] AI insights failed for ${app.id}:`, e)
      )
    }
  }

  console.log(`[Cron] Done. ${apps.length - failed.length}/${apps.length} apps processed.`)
  return failed
}
