import OpenAI from 'openai'
import { prisma } from '../db/client'
import { logger } from '../lib/logger'
import { CANDIDATE_REASONS } from './classification'

export type InsightResult = {
  summary: string
  bullets: string[]
  generatedAt: string
} | null

export async function generateAndSaveInsights(appId: string): Promise<InsightResult> {
  const [app, stateCounts, dauRow, candidates] = await Promise.all([
    prisma.app.findUnique({
      where: { id: appId },
      select: { name: true, openRouterApiKey: true },
    }),
    prisma.feature.groupBy({ by: ['state'], where: { appId, isIgnored: false }, _count: true }),
    prisma.appDailyStats.findFirst({ where: { appId }, orderBy: { date: 'desc' } }),
    prisma.feature.findMany({
      where: { appId, state: { in: CANDIDATE_REASONS }, isIgnored: false, decision: null },
      take: 6,
      select: { resourceName: true, screenName: true, state: true, evidence: true },
    }),
  ])

  const apiKey = app?.openRouterApiKey ?? process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    logger.warn({ appId }, 'No OpenRouter API key available — skipping AI insights')
    return null
  }

  const openai = new OpenAI({ apiKey, baseURL: 'https://openrouter.ai/api/v1' })

  const counts: Record<string, number> = {}
  for (const g of stateCounts) counts[g.state] = g._count

  const dataContext = [
    `App: ${app?.name ?? appId}`,
    `Feature counts: ${JSON.stringify(counts)}`,
    `Daily active users (latest): ${dauRow?.dailyActiveUsers ?? 'no data'}`,
    `Possible removals: ${candidates.map(f => `${f.resourceName ?? f.screenName} (${f.state}, ${JSON.stringify(f.evidence)})`).join('; ') || 'none'}`,
  ].join('\n')

  try {
    const response = await openai.chat.completions.create({
      model: 'google/gemma-4-31b-it:free',
      max_tokens: 512,
      messages: [
        {
          role: 'system',
          content: `You are a mobile app analytics assistant. Given feature usage data, respond ONLY with valid JSON matching this shape exactly:
{"summary":"2-3 sentence health overview","bullets":["actionable item 1","actionable item 2","actionable item 3"]}
State meanings: not_enough_data = no conclusion yet, in_use = people use it, not_reached = almost nobody gets to it, seen_ignored = people see it and do not use it, abandoned = people used it and stopped, essential = the team keeps it. Numbers count people, not taps. Use specific feature names from the data. No markdown, no extra text.`,
        },
        { role: 'user', content: dataContext },
      ],
    })

    const raw = response.choices[0]?.message?.content?.trim() ?? '{}'
    const json = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}') as { summary?: string; bullets?: string[] }

    const summary = json.summary ?? 'Unable to generate summary.'
    const bullets = Array.isArray(json.bullets)
      ? (json.bullets as unknown[]).filter((b): b is string => typeof b === 'string')
      : []

    await prisma.appInsight.upsert({
      where: { appId },
      update: { summary, bullets, generatedAt: new Date() },
      create: { appId, summary, bullets },
    })

    return { summary, bullets, generatedAt: new Date().toISOString() }
  } catch (err) {
    logger.warn({ appId, err }, 'AI insights generation failed — skipping, existing insight preserved')
    return null
  }
}
