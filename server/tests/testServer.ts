import type { Server } from 'http'
import { app as expressApp } from '../src/index'

/**
 * One server per test file. Given the Express app itself, supertest opens a new random port for every
 * request, and on macOS that port may already belong to another program, which then answers instead.
 */
export let app: Server

beforeAll(done => { app = expressApp.listen(0, '127.0.0.1', done) })
afterAll(done => { app.close(done) })
