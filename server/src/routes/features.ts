// server/src/routes/features.ts
import { Router } from 'express'
import { prisma } from '../db/client'
import { jwtAuth, type AuthRequest } from '../middleware/auth'
import { classifyAllFeatures, describeFeature } from '../services/classification'
import { z } from 'zod'
import { logger } from '../lib/logger'

export const featuresRouter = Router()

async function requireFeatureOwnership(req: AuthRequest, res: any, featureId: string) {
  const feature = await prisma.feature.findUnique({
    where: { id: featureId },
    include: { app: true },
  })
  if (!feature) { res.status(404).json({ error: 'Feature not found' }); return null }
  if (feature.app.userId !== req.userId) { res.status(403).json({ error: 'Forbidden' }); return null }
  return feature
}

// GET /api/v1/features/:featureId
featuresRouter.get('/:featureId', jwtAuth, async (req: AuthRequest, res) => {
  try {
    const feature = await requireFeatureOwnership(req, res, req.params.featureId)
    if (!feature) return
    const { app, ...rest } = feature
    res.json({
      ...describeFeature(rest, app),
      daysSinceLastUse: feature.lastInteraction
        ? Math.floor((Date.now() - feature.lastInteraction.getTime()) / 86_400_000)
        : null,
    })
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})

// GET /api/v1/features/:featureId/timeline?days=30
featuresRouter.get('/:featureId/timeline', jwtAuth, async (req: AuthRequest, res) => {
  const days = parseInt((req.query.days as string) ?? '30')
  const since = new Date(Date.now() - days * 86_400_000)
  try {
    const feature = await requireFeatureOwnership(req, res, req.params.featureId)
    if (!feature) return
    const rows = await prisma.dailyAggregate.findMany({
      where: { featureId: req.params.featureId, date: { gte: since } },
      orderBy: { date: 'asc' },
    })
    res.json(rows)
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})

// PATCH /api/v1/features/:featureId/ignore
featuresRouter.patch('/:featureId/ignore', jwtAuth, async (req: AuthRequest, res) => {
  const { ignore } = req.body as { ignore: unknown }
  if (typeof ignore !== 'boolean') {
    return res.status(400).json({ error: '`ignore` must be a boolean' })
  }
  try {
    const existing = await requireFeatureOwnership(req, res, req.params.featureId)
    if (!existing) return
    const feature = await prisma.feature.update({
      where: { id: req.params.featureId },
      data: { isIgnored: ignore },
    })
    res.json(feature)
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})

const DecisionSchema = z.object({
  decision: z.enum(['remove', 'keep', 'check_again']).nullable(),
  note:     z.string().trim().max(500).optional(),
})

// PATCH /api/v1/features/:featureId/decision — null takes a decision back
featuresRouter.patch('/:featureId/decision', jwtAuth, async (req: AuthRequest, res) => {
  const body = DecisionSchema.safeParse(req.body)
  if (!body.success) return res.status(400).json({ error: body.error.flatten() })
  const { decision, note } = body.data
  try {
    const existing = await requireFeatureOwnership(req, res, req.params.featureId)
    if (!existing) return
    const now = new Date()
    const feature = await prisma.feature.update({
      where: { id: existing.id },
      data: {
        decision,
        decisionNote: decision && note ? note : null,
        decidedAt: decision ? now : null,
        removedAt: null,
        removalUrl: null,
        // One more window, so that the next look is at new numbers
        checkAgainAt: decision === 'check_again' ? new Date(now.getTime() + existing.app.windowDays * 86_400_000) : null,
      },
    })
    res.json(describeFeature(feature, existing.app))
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})

// PATCH /api/v1/features/:featureId/essential — rarely used on purpose, never a candidate
featuresRouter.patch('/:featureId/essential', jwtAuth, async (req: AuthRequest, res) => {
  const { essential } = req.body as { essential: unknown }
  if (typeof essential !== 'boolean') {
    return res.status(400).json({ error: '`essential` must be a boolean' })
  }
  try {
    const existing = await requireFeatureOwnership(req, res, req.params.featureId)
    if (!existing) return
    await prisma.feature.update({ where: { id: existing.id }, data: { isEssential: essential } })
    await classifyAllFeatures(existing.appId)
    const feature = await prisma.feature.findUniqueOrThrow({ where: { id: existing.id } })
    res.json(describeFeature(feature, existing.app))
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})
