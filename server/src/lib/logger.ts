import pino, { type Logger } from 'pino'
import pinoHttp from 'pino-http'

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  transport: process.env.NODE_ENV === 'development'
    ? { target: 'pino-pretty' }
    : undefined,
})

/** One line per request. Never the headers or the address: they hold keys, tokens, device ids and IPs. */
export const requestLogger = (log: Logger = logger) => pinoHttp({
  logger: log,
  serializers: {
    req: ({ id, method, url }) => ({ id, method, url }),
    res: ({ statusCode }) => ({ statusCode }),
  },
})
