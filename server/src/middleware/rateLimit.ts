import type { Request } from 'express'
import rateLimit, { ipKeyGenerator } from 'express-rate-limit'

const WINDOW_MS = 15 * 60 * 1000
const message = { error: 'Too many requests, please slow down' }

const ip = (req: Request) => ipKeyGenerator(req.ip ?? '127.0.0.1')

/** Protects the server from one app as a whole. Device ids come from the client, so they alone are not enough. */
export const appRateLimit = (max = Number(process.env.APP_RATE_LIMIT) || 20_000) => rateLimit({
  windowMs: WINDOW_MS,
  max,
  keyGenerator: (req) => req.get('x-api-key') ?? ip(req),
  standardHeaders: false,
  legacyHeaders: false,
  message,
})

/** Keeps one misbehaving device from using up its app's share. SDKs that send no device id share a limit per IP. */
export const deviceRateLimit = rateLimit({
  windowMs: WINDOW_MS,
  max: 100,
  keyGenerator: (req) => `${req.get('x-api-key') ?? ''}:${req.get('x-device-id') ?? ip(req)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message,
})

/** Stops password guessing. Per account and not per IP, because behind a proxy everyone shares one IP. */
export const loginRateLimit = rateLimit({
  windowMs: WINDOW_MS,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => String(req.body?.email ?? '').trim().toLowerCase(),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many wrong passwords. Try again in 15 minutes.' },
})
