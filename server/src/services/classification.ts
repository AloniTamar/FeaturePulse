import { Prisma, type App, type Feature } from '@prisma/client'
import { prisma } from '../db/client'

/** Why a feature could be removed, or why it should stay. Everything is counted in people, not taps. */
export type Reason =
  | 'not_enough_data' // the default: no conclusion yet
  | 'in_use'
  | 'not_reached'     // almost nobody gets to it
  | 'seen_ignored'    // people see it and do not use it
  | 'abandoned'       // people used it and stopped, though they still use the app
  | 'essential'       // the team keeps it, whatever the numbers say

export const CANDIDATE_REASONS: Reason[] = ['not_reached', 'seen_ignored', 'abandoned']

export interface Thresholds { minUsers: number; reachPct: number; usePct: number }

export interface Evidence {
  windowDays: number
  /** How long the feature has been watched, at most two windows */
  observedDays: number
  /** People who opened the app in the window */
  activeUsers: number
  viewers: number
  users: number
  /** People who used it in the window before, not in this one, and still use the app */
  stoppedUsers: number
}

export type Confidence = 'high' | 'medium' | 'low'
type Facts = Pick<Feature, 'stableId' | 'liveSince' | 'lastRegistered'>

const DAY = 86_400_000

/** True when `part` is a smaller share of `whole` than `pct` percent. */
const isBelow = (part: number, whole: number, pct: number) => part * 100 < whole * pct

export function determineReason(e: Evidence, t: Thresholds, essential: boolean): Reason {
  if (essential) return 'essential'
  if (e.observedDays < e.windowDays || e.activeUsers < t.minUsers) return 'not_enough_data'

  const enoughStopped = e.stoppedUsers * 10 >= t.minUsers && !isBelow(e.stoppedUsers, e.activeUsers, t.usePct)
  // At least four of every five of its users are gone
  if (enoughStopped && e.stoppedUsers >= 4 * e.users && isBelow(e.users, e.activeUsers, t.usePct)) return 'abandoned'

  if (e.viewers === 0 || isBelow(e.viewers, e.activeUsers, t.reachPct)) return 'not_reached'
  if (!isBelow(e.users, e.viewers, t.usePct)) return 'in_use'
  return e.viewers < t.minUsers ? 'not_enough_data' : 'seen_ignored'
}

function warningsFor(e: Evidence, f: Facts, now: Date): string[] {
  const warnings: string[] = []
  if (!f.stableId) {
    warnings.push('It has no resource ID or test tag, so a layout change may have split its numbers between two entries.')
  }
  if (!f.liveSince) {
    warnings.push('Only debug builds have reported it. Check that it has been released.')
  } else if (now.getTime() - f.lastRegistered.getTime() > e.windowDays * DAY) {
    warnings.push(`No device has reported it since ${f.lastRegistered.toISOString().slice(0, 10)}. It may already be gone from the app.`)
  }
  return warnings
}

export function confidenceOf(reason: Reason, e: Evidence, t: Thresholds, f: Facts, now = new Date()): Confidence {
  if (warningsFor(e, f, now).length > 0) return 'low'
  const strong =
    reason === 'seen_ignored' ? e.viewers >= 10 * t.minUsers :
    reason === 'abandoned'    ? e.stoppedUsers >= t.minUsers :
    e.activeUsers >= 10 * t.minUsers
  return strong ? 'high' : 'medium'
}

const n = (value: number) => value.toLocaleString('en-US')
const people = (value: number) => `${n(value)} ${value === 1 ? 'person' : 'people'}`

export function explain(reason: Reason, e: Evidence, t: Thresholds, f: Facts, now = new Date()): { summary: string; warnings: string[] } {
  const window = `in the last ${e.windowDays} days`
  const seenAndUsed = `${people(e.viewers)} saw it ${window} and ${n(e.users)} used it.`
  const summary = {
    essential: `Marked as essential by the team. ${seenAndUsed}`,
    in_use: seenAndUsed,
    seen_ignored: seenAndUsed,
    not_reached: `${n(e.viewers)} of ${n(e.activeUsers)} active people saw it ${window}.`,
    abandoned: `${people(e.stoppedUsers)} who still use the app used it before, but not ${window}. ${n(e.users)} used it in that time.`,
    not_enough_data:
      e.observedDays < e.windowDays ? `Watched for ${e.observedDays} of ${e.windowDays} days.` :
      e.activeUsers < t.minUsers    ? `${people(e.activeUsers)} used the app ${window}. At least ${n(t.minUsers)} are needed.` :
      `${people(e.viewers)} saw it ${window}. At least ${n(t.minUsers)} are needed to say it is ignored.`,
  }[reason]
  return { summary, warnings: warningsFor(e, f, now) }
}

/** Decides the reason for every feature of an app, and stores it with the numbers behind it. */
export async function classifyAllFeatures(appId: string): Promise<void> {
  const app = await prisma.app.findUnique({ where: { id: appId } })
  if (!app) return
  const now = Date.now()
  const start = new Date(now - app.windowDays * DAY)
  const previousStart = new Date(now - 2 * app.windowDays * DAY)

  const [features, activeUsers, counts] = await Promise.all([
    prisma.feature.findMany({ where: { appId, isIgnored: false } }),
    prisma.appDevice.count({ where: { appId, lastActive: { gte: start } } }),
    prisma.$queryRaw<{ featureId: string; viewers: bigint; users: bigint; stoppedUsers: bigint }[]>`
      SELECT
        d."featureId",
        COUNT(*) FILTER (WHERE d."lastSeen" >= ${start}) AS viewers,
        COUNT(*) FILTER (WHERE d."lastUsed" >= ${start}) AS users,
        COUNT(*) FILTER (WHERE d."lastUsed" < ${start} AND d."lastUsed" >= ${previousStart} AND a."lastActive" >= ${start}) AS "stoppedUsers"
      FROM "FeatureDevice" d
      JOIN "Feature" f ON f."id" = d."featureId"
      LEFT JOIN "AppDevice" a ON a."appId" = f."appId" AND a."deviceId" = d."deviceId"
      WHERE f."appId" = ${appId}
      GROUP BY d."featureId"
    `,
  ])
  const countsById = new Map(counts.map(c => [c.featureId, c]))

  const updates = features.flatMap(feature => {
    const c = countsById.get(feature.id)
    // Both the feature and the record of people must be old enough
    const watchedSince = Math.max((feature.liveSince ?? feature.firstSeen).getTime(), app.deviceDataSince.getTime())
    const evidence: Evidence = {
      windowDays: app.windowDays,
      observedDays: Math.min(2 * app.windowDays, Math.max(0, Math.floor((now - watchedSince) / DAY))),
      activeUsers,
      viewers: Number(c?.viewers ?? 0),
      users: Number(c?.users ?? 0),
      stoppedUsers: Number(c?.stoppedUsers ?? 0),
    }
    const state = determineReason(evidence, app, feature.isEssential)
    const data = { state, evidence: evidence as unknown as Prisma.InputJsonObject }
    const update = prisma.feature.update({ where: { id: feature.id }, data })
    if (state === feature.state) return [update]
    const { summary } = explain(state, evidence, app, feature)
    return [update, prisma.stateTransition.create({ data: { featureId: feature.id, oldState: feature.state, newState: state, reason: summary } })]
  })
  await prisma.$transaction(updates)
}

/** What the portal shows about one feature: the reason in words, how sure it is, and the team's decision. */
export function describeFeature(feature: Feature, app: App) {
  const evidence = feature.evidence as unknown as Evidence | null
  const reason = feature.state as Reason
  const stillCandidate = CANDIDATE_REASONS.includes(reason) && !feature.isIgnored
  return {
    ...feature,
    stillCandidate,
    confidence: evidence && stillCandidate ? confidenceOf(reason, evidence, app, feature) : null,
    ...(evidence ? explain(reason, evidence, app, feature) : { summary: 'Not checked yet. Features are checked once a night.', warnings: [] }),
  }
}
