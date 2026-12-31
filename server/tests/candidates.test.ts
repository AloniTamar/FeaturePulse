// From device activity to a list of removal candidates and the team's decisions about them
import request from 'supertest'
import { randomUUID } from 'crypto'
import { app } from './testServer'
import { prisma } from '../src/db/client'
import { classifyAllFeatures } from '../src/services/classification'
import { runNightlyAggregation } from '../src/services/aggregation'

const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY)
let token: string
let userId: string
let appId: string

async function register(email: string) {
  await request(app).post('/api/v1/auth/register').send({ email, password: 'Password1!' })
  return (await request(app).post('/api/v1/auth/login').send({ email, password: 'Password1!' })).body.token as string
}
const as = (t: string, method: 'get' | 'patch', path: string) =>
  request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${t}`)

beforeEach(async () => {
  await prisma.rawEvent.deleteMany()
  await prisma.app.deleteMany()
  await prisma.user.deleteMany()
  token = await register('owner@test.com')
  userId = (await prisma.user.findUniqueOrThrow({ where: { email: 'owner@test.com' } })).id
  const a = await prisma.app.create({ data: {
    name: 'Shop', packageName: 'com.shop', apiKey: 'fp_shop', apiKeyHash: 'x', userId, minUsers: 10, deviceDataSince: ago(100),
  } })
  appId = a.id
  await prisma.appDevice.createMany({ data: Array.from({ length: 100 }, (_, i) => ({ appId, deviceId: `d${i}`, lastActive: ago(1) })) })
})
afterAll(async () => { await prisma.$disconnect() })

/** Devices 0..viewers-1 saw it, the first `users` used it, and the next `stopped` used it before the window. */
async function feature(id: string, seen: { viewers?: number; users?: number; stopped?: number }, extra = {}) {
  const { viewers = 0, users = 0, stopped = 0 } = seen
  await prisma.feature.create({ data: {
    id, appId, elementType: 'Button', resourceName: id, screenName: 'Cart', firstSeen: ago(100), liveSince: ago(100), ...extra,
  } })
  await prisma.featureDevice.createMany({ data: Array.from({ length: Math.max(viewers, users + stopped) }, (_, i) => ({
    featureId: id, deviceId: `d${i}`,
    lastSeen: i < viewers ? ago(2) : ago(40),
    lastUsed: i < users ? ago(2) : i < users + stopped ? ago(40) : null,
  })) })
}
const stateOf = async (id: string) => (await prisma.feature.findUniqueOrThrow({ where: { id } })).state
const candidateIds = async () => (await as(token, 'get', `/apps/${appId}/candidates`)).body.candidates.map((c: { id: string }) => c.id)

test('each feature gets its reason and the numbers behind it', async () => {
  await feature('used', { viewers: 50, users: 20 })
  await feature('ignored', { viewers: 50 })
  await feature('unreached', { viewers: 0 })
  await feature('left', { viewers: 50, users: 0, stopped: 30 })
  await feature('young', { viewers: 50 }, { liveSince: ago(5) })
  await classifyAllFeatures(appId)

  expect(await Promise.all(['used', 'ignored', 'unreached', 'left', 'young'].map(stateOf)))
    .toEqual(['in_use', 'seen_ignored', 'not_reached', 'abandoned', 'not_enough_data'])
  const left = await prisma.feature.findUniqueOrThrow({ where: { id: 'left' } })
  expect(left.evidence).toMatchObject({ windowDays: 30, activeUsers: 100, viewers: 50, users: 0, stoppedUsers: 30 })
})

test('people who left the app do not count as having stopped using a feature', async () => {
  await feature('left', { viewers: 0, stopped: 30 })
  await prisma.appDevice.updateMany({ where: { deviceId: { in: Array.from({ length: 30 }, (_, i) => `d${i}`) } }, data: { lastActive: ago(40) } })
  await classifyAllFeatures(appId)
  expect(await stateOf('left')).toBe('not_reached')
})

test('no verdict while the app has collected people for less than the window', async () => {
  await prisma.app.update({ where: { id: appId }, data: { deviceDataSince: ago(7) } })
  await feature('ignored', { viewers: 50 })
  await classifyAllFeatures(appId)
  expect(await stateOf('ignored')).toBe('not_enough_data')
})

test('the thresholds belong to the app', async () => {
  await feature('ignored', { viewers: 50 })
  await as(token, 'patch', `/apps/${appId}`).send({ minUsers: 60 }).expect(200)
  expect(await stateOf('ignored')).toBe('not_enough_data')
  await as(token, 'patch', `/apps/${appId}`).send({ windowDays: 6 }).expect(400)
})

test('events become people, late events included, and old people are forgotten', async () => {
  const events = [['IMPRESSION', 'a', 1], ['TAP', 'b', 3], ['IMPRESSION', 'b', 1]] as const
  await request(app).post('/api/v1/events/discover').set('x-api-key', 'fp_shop')
    .send({ features: [{ featureId: 'pay', elementType: 'Button', resourceName: 'pay', screenName: 'Cart', hierarchyPath: null }] })
  await request(app).post('/api/v1/events/batch').set('x-api-key', 'fp_shop').send({ appId, events: events.map(([eventType, deviceId, days]) =>
    ({ eventId: randomUUID(), featureId: 'pay', eventType, deviceId, timestamp: ago(days).getTime() })) })
  await prisma.appDevice.create({ data: { appId, deviceId: 'gone', lastActive: ago(61) } })
  await runNightlyAggregation([appId])
  await runNightlyAggregation([appId])

  const rows = await prisma.featureDevice.findMany({ orderBy: { deviceId: 'asc' } })
  expect(rows.map(r => [r.deviceId, !!r.lastUsed])).toEqual([['a', false], ['b', true]])
  expect(rows[1].lastSeen.getTime()).toBeGreaterThan(rows[1].lastUsed!.getTime())
  expect(await prisma.appDevice.count({ where: { deviceId: { in: ['a', 'b'] } } })).toBe(2)
  expect(await prisma.appDevice.count({ where: { deviceId: 'gone' } })).toBe(0)
  const { deviceDataSince } = await prisma.app.findUniqueOrThrow({ where: { id: appId } })
  expect(Math.round((Date.now() - deviceDataSince.getTime()) / DAY)).toBe(60)
})

test('debug builds register that an element exists, and its clock starts with the first real user', async () => {
  const body = { features: [{ featureId: 'pay', elementType: 'Button', resourceName: 'pay', screenName: 'Cart', hierarchyPath: null }] }
  const discover = (extra: object) => request(app).post('/api/v1/events/discover').set('x-api-key', 'fp_shop').send({ ...body, ...extra }).expect(200)
  const stored = () => prisma.feature.findFirstOrThrow({ where: { resourceName: 'pay' } })

  await discover({ debug: true })
  expect((await stored()).liveSince).toBeNull()
  await discover({})
  const first = (await stored()).liveSince
  expect(first).not.toBeNull()
  await discover({ debug: true })
  await discover({})
  expect((await stored()).liveSince).toEqual(first)
})

test('the page lists only what could be removed, strongest evidence first, with the reason in words', async () => {
  await feature('used', { viewers: 50, users: 20 })
  await feature('unstable', { viewers: 50 }, { stableId: false })
  await feature('ignored', { viewers: 50 })
  await feature('hidden', { viewers: 50 }, { isIgnored: true })
  await classifyAllFeatures(appId)

  const { body } = await as(token, 'get', `/apps/${appId}/candidates`).expect(200)
  expect(body.candidates.map((c: { id: string; confidence: string }) => [c.id, c.confidence])).toEqual([['ignored', 'medium'], ['unstable', 'low']])
  expect(body.candidates[0]).toMatchObject({ state: 'seen_ignored', summary: '50 people saw it in the last 30 days and 0 used it.' })
  expect(body.counts).toMatchObject({ in_use: 1, seen_ignored: 2 })
})

test('a decision is stored, and the candidate stays away', async () => {
  for (const id of ['a', 'b', 'c']) await feature(id, { viewers: 50 })
  await classifyAllFeatures(appId)
  await as(token, 'patch', '/features/a/decision').send({ decision: 'keep', note: 'Legal needs it' }).expect(200)
  await as(token, 'patch', '/features/b/decision').send({ decision: 'remove' }).expect(200)
  await as(token, 'patch', '/features/c/decision').send({ decision: 'check_again' }).expect(200)
  await classifyAllFeatures(appId)

  const { body } = await as(token, 'get', `/apps/${appId}/candidates`)
  expect(body.candidates).toEqual([])
  expect(body.decided.map((f: { id: string; decision: string; decisionNote: string | null }) => [f.id, f.decision, f.decisionNote]).sort())
    .toEqual([['a', 'keep', 'Legal needs it'], ['b', 'remove', null], ['c', 'check_again', null]])

  await prisma.feature.update({ where: { id: 'c' }, data: { checkAgainAt: ago(0.01) } })
  expect(await candidateIds()).toEqual(['c'])
  await as(token, 'patch', '/features/a/decision').send({ decision: null }).expect(200)
  expect((await candidateIds()).sort()).toEqual(['a', 'c'])
})

test('an approved removal shows when people have started using the feature again', async () => {
  await feature('a', { viewers: 50 })
  await classifyAllFeatures(appId)
  await as(token, 'patch', '/features/a/decision').send({ decision: 'remove' }).expect(200)
  await prisma.featureDevice.updateMany({ where: { featureId: 'a' }, data: { lastUsed: ago(1) } })
  await classifyAllFeatures(appId)
  const { body } = await as(token, 'get', `/apps/${appId}/candidates`)
  expect(body.decided[0]).toMatchObject({ id: 'a', state: 'in_use', decision: 'remove', stillCandidate: false })
})

test('marking as essential takes effect at once and can be undone', async () => {
  await feature('backup', { viewers: 50 })
  await classifyAllFeatures(appId)
  await as(token, 'patch', '/features/backup/essential').send({ essential: true }).expect(200)
  expect(await stateOf('backup')).toBe('essential')
  expect(await candidateIds()).toEqual([])
  const res = await as(token, 'patch', '/features/backup/essential').send({ essential: false }).expect(200)
  expect(res.body.state).toBe('seen_ignored')
})

test('decisions are checked, and only the owner can see or make them', async () => {
  await feature('a', { viewers: 50 })
  const other = await register('other@test.com')
  await as(other, 'get', `/apps/${appId}/candidates`).expect(403)
  await as(other, 'patch', '/features/a/decision').send({ decision: 'remove' }).expect(403)
  await as(other, 'patch', '/features/a/essential').send({ essential: true }).expect(403)
  await as(token, 'patch', '/features/a/decision').send({ decision: 'explode' }).expect(400)
  await as(token, 'patch', '/features/a/essential').send({ essential: 'yes' }).expect(400)
})
