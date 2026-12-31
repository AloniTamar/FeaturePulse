// What the SDK actually sends, through ingestion and the nightly job, to the stored result
import request from 'supertest'
import { randomUUID } from 'crypto'
import { app } from '../src/index'
import { prisma } from '../src/db/client'
import { runNightlyAggregation } from '../src/services/aggregation'
import * as classification from '../src/services/classification'

const DAY = 86_400_000

beforeEach(async () => {
  await prisma.rawEvent.deleteMany()
  await prisma.feature.deleteMany()
  await prisma.app.deleteMany()
  await prisma.user.deleteMany()
})

afterEach(() => jest.restoreAllMocks())
afterAll(async () => { await prisma.$disconnect() })

async function createApp(name: string) {
  const user = await prisma.user.create({ data: { email: `${name}@test.com`, passwordHash: 'x' } })
  return prisma.app.create({
    data: { name, packageName: `com.${name}`, apiKey: `fp_${name}`, apiKeyHash: 'x', userId: user.id },
  })
}

function discover(apiKey: string, featureId: string) {
  return request(app).post('/api/v1/events/discover').set('x-api-key', apiKey).send({
    features: [{ featureId, elementType: 'Button', resourceName: 'btn_checkout', screenName: 'Cart', hierarchyPath: 'Button[0]' }],
  })
}

function send(target: { id: string; apiKey: string }, featureId: string, types: string[], timestamp = Date.now() - DAY, deviceId = 'd') {
  return request(app).post('/api/v1/events/batch').set('x-api-key', target.apiKey).send({
    appId: target.id, deviceId: 'sdk', sdkVersion: '1.0.0',
    events: types.map(eventType => ({ eventId: randomUUID(), featureId, eventType, timestamp, sessionId: 's', deviceId })),
  })
}

test('a feature used yesterday is not DEAD, even if it was discovered over 30 days ago', async () => {
  const a = await createApp('active')
  await discover(a.apiKey, 'checkout')
  await prisma.feature.updateMany({ data: { firstSeen: new Date(Date.now() - 31 * DAY) } })
  await send(a, 'checkout', ['IMPRESSION', 'TAP'])

  expect(await runNightlyAggregation([a.id])).toEqual([])

  const feature = await prisma.feature.findFirstOrThrow({ where: { appId: a.id } })
  expect(feature.lastInteraction).not.toBeNull()
  expect(feature.state).toBe('THRIVING')
})

test('impressions alone do not count as use', async () => {
  const a = await createApp('ignored')
  await discover(a.apiKey, 'checkout')
  await prisma.feature.updateMany({ data: { firstSeen: new Date(Date.now() - 31 * DAY) } })
  await send(a, 'checkout', ['IMPRESSION'])

  await runNightlyAggregation([a.id])

  const feature = await prisma.feature.findFirstOrThrow({ where: { appId: a.id } })
  expect(feature.lastInteraction).toBeNull()
  expect(feature.state).toBe('DEAD')
})

test('an older event does not move lastInteraction back', async () => {
  const a = await createApp('older')
  await discover(a.apiKey, 'checkout')
  const recent = new Date()
  await prisma.feature.updateMany({ data: { lastInteraction: recent } })
  await send(a, 'checkout', ['TAP'], Date.now() - 2 * DAY)

  await runNightlyAggregation([a.id])

  const feature = await prisma.feature.findFirstOrThrow({ where: { appId: a.id } })
  expect(feature.lastInteraction).toEqual(recent)
})

test('events for an unregistered feature do not fail the nightly job', async () => {
  const a = await createApp('unregistered')
  await send(a, 'never_discovered', ['TAP'])
  expect(await runNightlyAggregation([a.id])).toEqual([])
})

test('one failing app is reported and does not stop the others', async () => {
  const bad = await createApp('bad')
  const good = await createApp('good')
  await discover(good.apiKey, 'checkout')
  await send(good, 'checkout', ['TAP'])
  const real = classification.classifyAllFeatures
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(classification, 'classifyAllFeatures').mockImplementation(async id => {
    if (id === bad.id) throw new Error('boom')
    return real(id)
  })

  expect(await runNightlyAggregation([bad.id, good.id])).toEqual([bad.id])
  expect(await prisma.dailyAggregate.count({ where: { appId: good.id } })).toBe(1)
})

test('an event that arrives 3 days late is counted on the day it happened', async () => {
  const a = await createApp('late')
  await discover(a.apiKey, 'checkout')
  const happened = new Date(Date.now() - 3 * DAY)
  await send(a, 'checkout', ['TAP'], happened.getTime())

  await runNightlyAggregation([a.id])

  const rows = await prisma.dailyAggregate.findMany({ where: { appId: a.id } })
  expect(rows.map(r => [r.date.toISOString().slice(0, 10), r.interactions])).toEqual([[happened.toISOString().slice(0, 10), 1]])
})

test('running the nightly job again after raw events expired keeps the daily numbers', async () => {
  const a = await createApp('expired')
  await prisma.app.update({ where: { id: a.id }, data: { eventRetentionDays: 2 } })
  await discover(a.apiKey, 'checkout')
  await send(a, 'checkout', ['TAP', 'TAP'], Date.now() - 2 * DAY)
  await runNightlyAggregation([a.id])
  await runNightlyAggregation([a.id])

  const [row] = await prisma.dailyAggregate.findMany({ where: { appId: a.id } })
  expect(row.interactions).toBe(2)
})

test('people who saw a feature and people who used it are counted separately', async () => {
  const a = await createApp('people')
  await discover(a.apiKey, 'checkout')
  const yesterday = Date.now() - DAY
  for (const device of ['1', '2', '3']) await send(a, 'checkout', ['IMPRESSION'], yesterday, device)
  await send(a, 'checkout', ['TAP'], yesterday, '1')
  // Tapped before the one-second impression threshold: they still saw it
  await send(a, 'checkout', ['TAP'], yesterday, '4')

  await runNightlyAggregation([a.id])

  const day = await prisma.dailyAggregate.findFirstOrThrow({ where: { appId: a.id } })
  expect({ viewers: day.uniqueViewers, users: day.uniqueUsers }).toEqual({ viewers: 4, users: 2 })
  const week = await prisma.weeklyAggregate.findFirstOrThrow({ where: { featureId: day.featureId } })
  expect({ viewers: week.uniqueViewers, users: week.uniqueUsers }).toEqual({ viewers: 4, users: 2 })
})

test('a feature without a reliable id is stored as unstable, and older SDKs default to stable', async () => {
  const a = await createApp('identity')
  const base = { elementType: 'Button', resourceName: null, screenName: 'Cart', hierarchyPath: 'Button[0]' }
  await request(app).post('/api/v1/events/discover').set('x-api-key', a.apiKey)
    .send({ features: [{ ...base, featureId: 'x', stableId: false }] })
  await discover(a.apiKey, 'checkout')

  const stored = await prisma.feature.findMany({ where: { appId: a.id }, orderBy: { resourceName: 'asc' } })
  expect(stored.map(f => [f.resourceName, f.stableId])).toEqual([['btn_checkout', true], [null, false]])
})

test('sorting by newest interaction puts features that were never used last', async () => {
  const email = 'sort@test.com'
  await request(app).post('/api/v1/auth/register').send({ email, password: 'Password1!' })
  const { token } = (await request(app).post('/api/v1/auth/login').send({ email, password: 'Password1!' })).body
  const user = await prisma.user.findUniqueOrThrow({ where: { email } })
  const a = await prisma.app.create({ data: { name: 's', packageName: 's', apiKey: 'fp_sort', apiKeyHash: 'x', userId: user.id } })
  const base = { appId: a.id, elementType: 'Button', screenName: 'Cart' }
  await prisma.feature.createMany({ data: [
    { ...base, id: 'never', lastInteraction: null }, { ...base, id: 'used', lastInteraction: new Date() },
  ] })

  const res = await request(app).get(`/api/v1/apps/${a.id}/features?sort=lastInteraction_desc`).set('Authorization', `Bearer ${token}`)
  expect(res.body.data.map((f: { id: string }) => f.id)).toEqual(['used', 'never'])
})
