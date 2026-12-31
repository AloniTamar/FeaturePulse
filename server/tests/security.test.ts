import request from 'supertest'
import { Writable } from 'stream'
import express from 'express'
import pino from 'pino'
import { app } from './testServer'
import { prisma } from '../src/db/client'
import { logger, requestLogger } from '../src/lib/logger'
import { startupProblem } from '../src/lib/startup'

async function clean() {
  await prisma.app.deleteMany()
  await prisma.user.deleteMany()
}
beforeEach(clean)
afterAll(async () => { await clean(); await prisma.$disconnect() })

async function team(name: string) {
  const email = `${name}@test.com`
  const { token } = (await request(app).post('/api/v1/auth/register').send({ email, password: 'password123' })).body
  const auth = { Authorization: `Bearer ${token}` }
  const created = (await request(app).post('/api/v1/apps').set(auth).send({ name, packageName: `com.${name}` })).body
  const featureId = `${name}-feature`
  await prisma.feature.create({ data: { id: featureId, appId: created.id, elementType: 'Button', screenName: 'Main', resourceName: 'btn' } })
  return { auth, email, appId: created.id as string, apiKey: created.apiKey as string, featureId }
}

test('one team cannot read or change anything that belongs to another', async () => {
  const [mine, theirs] = [await team('mine'), await team('theirs')]
  const { appId, featureId } = theirs
  const routes: ['get' | 'post' | 'put' | 'patch' | 'delete', string, object?][] = [
    ['patch', `/apps/${appId}`, { name: 'x' }],
    ['post', `/apps/${appId}/rotate-key`],
    ['post', `/apps/${appId}/agent-token`],
    ['delete', `/apps/${appId}/agent-token`],
    ['put', `/apps/${appId}/config`, { enabled: false }],
    ['get', `/apps/${appId}/features`],
    ['get', `/apps/${appId}/export`],
    ['get', `/apps/${appId}/candidates`],
    ['get', `/apps/${appId}/transitions`],
    ['get', `/apps/${appId}/insights`],
    ['get', `/features/${featureId}`],
    ['get', `/features/${featureId}/timeline`],
    ['patch', `/features/${featureId}/ignore`, { ignore: true }],
    ['patch', `/features/${featureId}/decision`, { decision: 'remove' }],
    ['patch', `/features/${featureId}/essential`, { essential: true }],
    ['delete', `/apps/${appId}`],
  ]
  const before = await prisma.app.findUnique({ where: { id: appId }, include: { features: true } })
  for (const [method, path, body] of routes) {
    const res = await request(app)[method](`/api/v1${path}`).set(mine.auth).send(body)
    expect([method, path, res.status]).toEqual([method, path, 403])
  }
  expect(await prisma.app.findUnique({ where: { id: appId }, include: { features: true } })).toEqual(before)
  expect((await request(app).get('/api/v1/apps').set(mine.auth)).body.map((a: { id: string }) => a.id)).toEqual([mine.appId])
})

test('deleting an account leaves nothing behind', async () => {
  const { auth, appId, featureId } = await team('leaving')
  const now = new Date()
  await prisma.rawEvent.create({ data: { id: 'e', featureId, appId, eventType: 'TAP', timestamp: now } })
  await prisma.dailyAggregate.create({ data: { featureId, appId, date: now } })
  await prisma.featureDevice.create({ data: { featureId, deviceId: 'd', lastSeen: now } })
  await prisma.appDevice.create({ data: { appId, deviceId: 'd', lastActive: now } })
  await prisma.appDailyStats.create({ data: { appId, date: now } })
  await prisma.stateTransition.create({ data: { featureId, newState: 'in_use' } })
  await prisma.appInsight.create({ data: { appId, summary: 's', bullets: [] } })

  expect((await request(app).delete('/api/v1/auth/me').set(auth)).status).toBe(204)

  const left = await Promise.all([
    prisma.user.count(), prisma.app.count(), prisma.feature.count(), prisma.rawEvent.count(), prisma.dailyAggregate.count(),
    prisma.featureDevice.count(), prisma.appDevice.count(), prisma.appDailyStats.count(), prisma.stateTransition.count(), prisma.appInsight.count(),
  ])
  expect(left).toEqual(left.map(() => 0))
})

test('request logs contain no keys, tokens, device ids or addresses', async () => {
  let log = ''
  const logged = express().use(requestLogger(pino(new Writable({ write(chunk, _enc, done) { log += chunk; done() } }))))
   .get('/', (_req, res) => res.json({}))
  await request(logged).get('/').set({ Authorization: 'Bearer secret-token', 'X-API-Key': 'fp_secret', 'X-Device-Id': 'secret-device', 'X-Forwarded-For': '203.0.113.7' })
  expect(log).toContain('request completed')
  expect(log).not.toContain('secret')
  expect(log).not.toMatch(/203\.0\.113\.7|127\.0\.0\.1/)
})

test('guessing a password is stopped after 10 wrong tries, and other accounts still work', async () => {
  const [target, other] = [await team('target'), await team('other')]
  const login = (email: string, password: string) => request(app).post('/api/v1/auth/login').send({ email, password })
  for (let i = 0; i < 10; i++) expect((await login(target.email, `wrong${i}`)).status).toBe(401)
  expect((await login(target.email.toUpperCase(), 'wrong')).status).toBe(429)
  expect((await login(target.email, 'password123')).status).toBe(429)
  expect((await login(other.email, 'password123')).status).toBe(200)
})

test('names in the CSV export cannot run as spreadsheet formulas', async () => {
  const { auth, appId, featureId } = await team('sheet')
  await prisma.feature.update({ where: { id: featureId }, data: { resourceName: '=HYPERLINK("http://evil","x")', screenName: '@SUM(1)' } })
  const csv = (await request(app).get(`/api/v1/apps/${appId}/export?format=csv`).set(auth)).text
  expect(csv).toContain(`"'=HYPERLINK(""http://evil"",""x"")"`)
  expect(csv).toContain(`"'@SUM(1)"`)
})

test('a production server does not start with a missing or well-known login secret', () => {
  const env = { NODE_ENV: 'production', CORS_ORIGIN: 'https://portal.example.com', JWT_SECRET: 'f3b1c9d2a7e84650b1c2d3e4f5061728' }
  expect(startupProblem(env)).toBeNull()
  expect(startupProblem({ ...env, JWT_SECRET: undefined })).toMatch('JWT_SECRET')
  expect(startupProblem({ ...env, JWT_SECRET: 'change_me_to_a_64_char_random_string' })).toMatch('JWT_SECRET')
  expect(startupProblem({ ...env, CORS_ORIGIN: undefined })).toMatch('CORS_ORIGIN')
  expect(startupProblem({ NODE_ENV: 'development' })).toBeNull()
})

test('a database failure is logged and not only answered with an error', async () => {
  const { auth } = await team('failing')
  const logged = jest.spyOn(logger, 'error').mockImplementation(() => undefined)
  const down = jest.spyOn(prisma.app, 'findMany').mockRejectedValueOnce(new Error('database is down'))
  expect((await request(app).get('/api/v1/apps').set(auth)).status).toBe(500)
  expect(logged).toHaveBeenCalledWith({ err: expect.objectContaining({ message: 'database is down' }) }, 'Request failed')
  down.mockRestore(); logged.mockRestore()
})
