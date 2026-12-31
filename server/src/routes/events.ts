// server/src/routes/events.ts
import { Router } from 'express'
import { apiKeyAuth, AuthRequest } from '../middleware/auth'
import { appRateLimit, deviceRateLimit } from '../middleware/rateLimit'
import { ingestBatch, upsertFeatures, BatchPayloadSchema } from '../services/ingestion'
import { z } from 'zod'
import { logger } from '../lib/logger'

export const eventsRouter = Router()

eventsRouter.use(appRateLimit(), deviceRateLimit)

const DiscoverSchema = z.object({
  /** Sent by debug builds: the element exists, but nobody has to have it yet */
  debug:    z.boolean().optional(),
  features: z.array(z.object({
    featureId:     z.string().min(1).max(64),
    elementType:   z.string(),
    resourceName:  z.string().nullable(),
    screenName:    z.string(),
    hierarchyPath: z.string().nullable(),
    stableId:      z.boolean().optional(),
  })),
})

eventsRouter.post('/batch', apiKeyAuth, async (req: AuthRequest, res) => {
  const result = BatchPayloadSchema.safeParse(req.body)
  if (!result.success) return res.status(400).json({ error: result.error.flatten() })

  try {
    const ingested = await ingestBatch(req.appId!, result.data)
    res.json(ingested)
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})

eventsRouter.post('/discover', apiKeyAuth, async (req: AuthRequest, res) => {
  const result = DiscoverSchema.safeParse(req.body)
  if (!result.success) return res.status(400).json({ error: result.error.flatten() })
  try {
    const { registered } = await upsertFeatures(req.appId!, result.data.features, result.data.debug)
    res.json({ registered, errors: [] })
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})
