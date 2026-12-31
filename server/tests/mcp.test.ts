// A coding agent's view: a real MCP client over HTTP, with a token that belongs to one app
import request from 'supertest'
import type { AddressInfo } from 'net'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { app } from './testServer'
import { prisma } from '../src/db/client'

const evidence = { windowDays: 30, observedDays: 60, activeUsers: 1500, viewers: 1240, users: 3, stoppedUsers: 0 }
let jwt: string
let appId: string
const clients: Client[] = []

const as = (token: string, method: 'post' | 'delete' | 'patch', path: string) => request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`)

async function register(email: string) {
  await request(app).post('/api/v1/auth/register').send({ email, password: 'Password1!' })
  return (await request(app).post('/api/v1/auth/login').send({ email, password: 'Password1!' })).body.token as string
}
async function newApp(owner: string, name: string) {
  return (await as(owner, 'post', '/apps').send({ name, packageName: `com.${name}` })).body as { id: string; apiKey: string }
}
const newToken = async (owner: string, id: string) => (await as(owner, 'post', `/apps/${id}/agent-token`).expect(201)).body.token as string

function feature(id: string, extra = {}, ofApp = appId) {
  return prisma.feature.create({ data: {
    id, appId: ofApp, elementType: 'Button', resourceName: id, screenName: 'Cart', hierarchyPath: 'Button[0]', liveSince: new Date(), state: 'seen_ignored', evidence, ...extra,
  } })
}
async function connect(token: string) {
  const { port } = app.address() as AddressInfo
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  clients.push(client)
  return client
}
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const res = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: { text: string }[] }
  return { isError: !!res.isError, text: res.content[0].text, json: () => JSON.parse(res.content[0].text) }
}

beforeEach(async () => {
  await prisma.app.deleteMany()
  await prisma.user.deleteMany()
  jwt = await register('owner@test.com')
  appId = (await newApp(jwt, 'shop')).id
})
afterEach(async () => { await Promise.all(clients.splice(0).map(c => c.close())) })
afterAll(async () => { await prisma.$disconnect() })

test('offers four tools, and only one of them changes anything', async () => {
  const { tools } = await (await connect(await newToken(jwt, appId))).listTools()
  expect(tools.map(t => [t.name, t.annotations?.readOnlyHint]).sort()).toEqual([
    ['get_decision', true], ['get_evidence', true], ['list_removal_candidates', true], ['mark_removed', false],
  ])
})

test('lists candidates by what the team decided, approved ones by default', async () => {
  await feature('approved', { decision: 'remove', decisionNote: 'Nobody needs it' })
  await feature('open')
  await feature('kept', { decision: 'keep' })
  await feature('used', { state: 'in_use' })
  const client = await connect(await newToken(jwt, appId))
  const ids = async (args = {}) => (await call(client, 'list_removal_candidates', args)).json().features.map((f: { id: string }) => f.id)

  expect(await ids()).toEqual(['approved'])
  expect(await ids({ status: 'undecided' })).toEqual(['open'])
})

test('gives the evidence for one feature in words and numbers', async () => {
  await feature('share')
  const res = (await call(await connect(await newToken(jwt, appId)), 'get_evidence', { id: 'share' })).json()
  expect(res).toMatchObject({
    id: 'share', screen: 'Cart', resourceName: 'share', reason: 'seen_ignored', confidence: 'high',
    summary: '1,240 people saw it in the last 30 days and 3 used it.', warnings: [], evidence,
  })
})

test('says whether a removal may go ahead, and why not', async () => {
  await feature('approved', { decision: 'remove' })
  await feature('open')
  await feature('back', { decision: 'remove', state: 'in_use' })
  const client = await connect(await newToken(jwt, appId))
  const mayRemove = async (id: string) => (await call(client, 'get_decision', { id })).json()

  expect(await mayRemove('approved')).toMatchObject({ decision: 'remove', mayRemove: true })
  expect(await mayRemove('open')).toMatchObject({ decision: null, mayRemove: false, why: expect.stringContaining('not approved') })
  expect(await mayRemove('back')).toMatchObject({ decision: 'remove', mayRemove: false, why: expect.stringContaining('in_use') })
})

test('a finished removal is recorded, and only for something the team approved', async () => {
  await feature('approved', { decision: 'remove' })
  await feature('open')
  const client = await connect(await newToken(jwt, appId))

  expect((await call(client, 'mark_removed', { id: 'open' })).isError).toBe(true)
  const url = 'https://github.com/acme/shop/pull/7'
  expect((await call(client, 'mark_removed', { id: 'approved', pullRequest: url })).isError).toBe(false)
  expect((await call(client, 'mark_removed', { id: 'approved', pullRequest: 'javascript:alert(1)' })).isError).toBe(true)

  const stored = await prisma.feature.findUniqueOrThrow({ where: { id: 'approved' } })
  expect(stored).toMatchObject({ decision: 'remove', removalUrl: url })
  expect(stored.removedAt).not.toBeNull()
  expect((await call(client, 'list_removal_candidates')).json().features).toEqual([])
  expect((await call(client, 'get_decision', { id: 'approved' })).json()).toMatchObject({ mayRemove: false, why: expect.stringContaining('already') })

  // Taking the decision back also clears the record
  await as(jwt, 'patch', '/features/approved/decision').send({ decision: null }).expect(200)
  expect((await prisma.feature.findUniqueOrThrow({ where: { id: 'approved' } })).removedAt).toBeNull()
})

test('a token opens one app only', async () => {
  const other = await newApp(jwt, 'other')
  await feature('theirs', { decision: 'remove' }, other.id)
  const client = await connect(await newToken(jwt, appId))
  expect((await call(client, 'list_removal_candidates', { status: 'all' })).json().features).toEqual([])
  for (const tool of ['get_evidence', 'get_decision', 'mark_removed']) expect((await call(client, tool, { id: 'theirs' })).isError).toBe(true)
  expect((await prisma.feature.findUniqueOrThrow({ where: { id: 'theirs' } })).removedAt).toBeNull()
})

test('the SDK key, which is inside every APK, does not open it', async () => {
  const { apiKey } = await newApp(jwt, 'apk')
  for (const token of [apiKey, jwt, '', 'fpa_wrong']) {
    await request(app).post('/mcp').set('Authorization', `Bearer ${token}`).send({}).expect(401)
  }
  await request(app).post('/mcp').send({}).expect(401)
})

test('a token is stored only as a hash, replaced by a new one, and can be revoked by the owner', async () => {
  const first = await newToken(jwt, appId)
  expect(first).toMatch(/^fpa_/)
  expect(JSON.stringify(await prisma.app.findUnique({ where: { id: appId } }))).not.toContain(first)
  const second = await newToken(jwt, appId)
  await expect(connect(first)).rejects.toThrow()
  await connect(second)

  const stranger = await register('stranger@test.com')
  await as(stranger, 'post', `/apps/${appId}/agent-token`).expect(403)
  await as(stranger, 'delete', `/apps/${appId}/agent-token`).expect(403)
  await as(jwt, 'delete', `/apps/${appId}/agent-token`).expect(204)
  await expect(connect(second)).rejects.toThrow()
})

test('updating the SDK config returns the config, not the keys of the app', async () => {
  const res = await request(app).put(`/api/v1/apps/${appId}/config`).set('Authorization', `Bearer ${jwt}`).send({ samplingRate: 0.5 })
  expect(res.body).toEqual({ samplingRate: 0.5 })
})
