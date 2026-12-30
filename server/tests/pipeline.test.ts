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

function send(target: { id: string; apiKey: string }, featureId: string, types: string[], timestamp = Date.now() - DAY) {
  return request(app).post('/api/v1/events/batch').set('x-api-key', target.apiKey).send({
    appId: target.id, deviceId: 'sdk', sdkVersion: '1.0.0',
    events: types.map(eventType => ({ eventId: randomUUID(), featureId, eventType, timestamp, sessionId: 's', deviceId: 'd' })),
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
