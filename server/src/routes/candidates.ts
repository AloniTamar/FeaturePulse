// server/src/routes/candidates.ts
import { Router } from 'express'
import { prisma } from '../db/client'
import { jwtAuth, type AuthRequest } from '../middleware/auth'
import { describeFeature } from '../services/classification'
import { logger } from '../lib/logger'

export const candidatesRouter = Router()

const CONFIDENCE_ORDER = { high: 0, medium: 1, low: 2 }

// GET /api/v1/apps/:appId/candidates — what could be removed, and what was already decided
candidatesRouter.get('/apps/:appId/candidates', jwtAuth, async (req: AuthRequest, res) => {
  const { appId } = req.params
  try {
    const app = await prisma.app.findUnique({ where: { id: appId } })
    if (!app) return res.status(404).json({ error: 'App not found' })
    if (app.userId !== req.userId) return res.status(403).json({ error: 'Forbidden' })

    const features = (await prisma.feature.findMany({ where: { appId, isIgnored: false }, orderBy: { firstSeen: 'asc' } }))
      .map(f => describeFeature(f, app))
    const now = new Date()
    const isDecided = (f: typeof features[number]) =>
      f.decision !== null && !(f.decision === 'check_again' && f.checkAgainAt !== null && f.checkAgainAt <= now)

    const counts: Record<string, number> = {}
    for (const f of features) counts[f.state] = (counts[f.state] ?? 0) + 1

    res.json({
      counts,
      candidates: features
        .filter(f => f.stillCandidate && !isDecided(f))
        .sort((a, b) => CONFIDENCE_ORDER[a.confidence ?? 'low'] - CONFIDENCE_ORDER[b.confidence ?? 'low']),
      decided: features.filter(isDecided),
    })
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})

// GET /api/v1/apps/:appId/transitions
candidatesRouter.get('/apps/:appId/transitions', jwtAuth, async (req: AuthRequest, res) => {
  const { appId } = req.params
  const { toState, sort = 'desc', page = '1', limit = '20' } = req.query as Record<string, string>
  const pageNum  = Math.max(1, parseInt(page, 10) || 1)
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20))
  const skip     = (pageNum - 1) * limitNum

  try {
    const app = await prisma.app.findUnique({ where: { id: appId } })
    if (!app) return res.status(404).json({ error: 'App not found' })
    if (app.userId !== req.userId) return res.status(403).json({ error: 'Forbidden' })

    const where = {
      feature: { appId },
      ...(toState ? { newState: toState } : {}),
    }

    const [data, total] = await Promise.all([
      prisma.stateTransition.findMany({
        where,
        orderBy: { changedAt: sort === 'asc' ? 'asc' : 'desc' },
        skip,
        take: limitNum,
        include: { feature: { select: { id: true, resourceName: true, screenName: true } } },
      }),
      prisma.stateTransition.count({ where }),
    ])

    res.json({
      data,
      pagination: { page: pageNum, limit: limitNum, total },
    })
  } catch (err) {
    logger.error({ err }, 'Request failed')
    res.status(503).json({ error: 'Service unavailable' })
  }
})
