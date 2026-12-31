import type { Reason } from '../reasons'

/** An empty VITE_API_URL means the server answers on the portal's own address, as in docker-compose.yml. */
export const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000') || window.location.origin

function getToken() { return localStorage.getItem('fp_token') }
export function setToken(t: string) { localStorage.setItem('fp_token', t) }
export function clearToken() {
  localStorage.removeItem('fp_token')
  localStorage.removeItem('fp_email')
  localStorage.removeItem('fp_last_app_id')
}
export function isLoggedIn() { return !!getToken() }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `HTTP ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; apps: AppSummary[] }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }),

  register: (email: string, password: string) =>
    request<{ token: string }>('/auth/register', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('/auth/me/password', { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) }),

  deleteAccount: () =>
    request<void>('/auth/me', { method: 'DELETE' }),

  listApps: () =>
    request<AppSummary[]>('/apps'),

  createApp: (name: string, packageName: string) =>
    request<AppSummary>('/apps', { method: 'POST', body: JSON.stringify({ name, packageName }) }),

  renameApp: (appId: string, name: string) =>
    request<AppSummary>(`/apps/${appId}`, { method: 'PATCH', body: JSON.stringify({ name }) }),

  deleteApp: (appId: string) =>
    request<void>(`/apps/${appId}`, { method: 'DELETE' }),

  updateAppSettings: (appId: string, settings: Partial<AppSettings> & { name?: string }) =>
    request<AppSummary>(`/apps/${appId}`, { method: 'PATCH', body: JSON.stringify(settings) }),

  getTransitions: (appId: string, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request<{ data: TransitionRecord[]; pagination: Pagination }>(
      `/apps/${appId}/transitions${qs ? `?${qs}` : ''}`
    )
  },

  getCandidates: (appId: string) =>
    request<CandidatesData>(`/apps/${appId}/candidates`),

  decide: (featureId: string, decision: Decision | null, note?: string) =>
    request<Feature>(`/features/${featureId}/decision`, { method: 'PATCH', body: JSON.stringify({ decision, note }) }),

  createAgentToken: (appId: string) =>
    request<{ token: string }>(`/apps/${appId}/agent-token`, { method: 'POST' }),

  revokeAgentToken: (appId: string) =>
    request<void>(`/apps/${appId}/agent-token`, { method: 'DELETE' }),

  setEssential: (featureId: string, essential: boolean) =>
    request<Feature>(`/features/${featureId}/essential`, { method: 'PATCH', body: JSON.stringify({ essential }) }),

  getFeatures: (appId: string, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request<{ data: Feature[]; pagination: Pagination }>(`/apps/${appId}/features${qs ? `?${qs}` : ''}`)
  },

  getFeature: (featureId: string) =>
    request<Feature>(`/features/${featureId}`),

  getTimeline: (featureId: string, days = 30) =>
    request<TimelineRow[]>(`/features/${featureId}/timeline?days=${days}`),

  ignoreFeature: (featureId: string, ignore: boolean) =>
    request<Feature>(`/features/${featureId}/ignore`, { method: 'PATCH', body: JSON.stringify({ ignore }) }),

  exportFeatures: (appId: string, format: 'json' | 'csv') =>
    `${BASE}/api/v1/apps/${appId}/export?format=${format}`,

  getInsights: (appId: string) =>
    request<AppInsight>(`/apps/${appId}/insights`),
}

export interface AppSummary {
  id: string
  name: string
  packageName: string
  apiKey: string
  createdAt: string
  featureCount: number
  windowDays: number
  minUsers: number
  reachPct: number
  usePct: number
  eventRetentionDays: number
  aiInsightsEnabled: boolean
  aiInsightsMode: string
  hasCustomApiKey: boolean
  hasAgentToken: boolean
  monthlyEventQuota: number
  currentMonthEvents: number
}

export type Decision = 'remove' | 'keep' | 'check_again'

/** Counted in people, over the app's window. */
export interface Evidence {
  windowDays: number; observedDays: number; activeUsers: number
  viewers: number; users: number; stoppedUsers: number
}

export interface Feature {
  id: string; appId: string; elementType: string; resourceName: string | null
  screenName: string; state: Reason
  lastInteraction: string | null; firstSeen: string; isIgnored: boolean
  daysSinceLastUse: number | null
  stableId: boolean
  isEssential: boolean
  evidence: Evidence | null
  confidence: 'high' | 'medium' | 'low' | null
  stillCandidate: boolean
  summary: string
  warnings: string[]
  decision: Decision | null
  decisionNote: string | null
  decidedAt: string | null
  checkAgainAt: string | null
  removedAt: string | null
  removalUrl: string | null
}

export interface CandidatesData {
  counts: Partial<Record<Reason, number>>
  candidates: Feature[]
  decided: Feature[]
}

export interface TimelineRow {
  featureId: string; date: string; impressions: number
  interactions: number; uniqueViewers: number; uniqueUsers: number; interactionRate: number
}

export interface Pagination { page: number; limit: number; total: number }

export interface TransitionRecord {
  id: number
  oldState: string | null
  newState: string
  changedAt: string
  reason: string | null
  feature: { id: string; resourceName: string | null; screenName: string }
}

export interface AppSettings {
  windowDays: number
  minUsers: number
  reachPct: number
  usePct: number
  eventRetentionDays: number
  aiInsightsEnabled?: boolean
  aiInsightsMode?: 'nightly' | 'on_demand'
  openRouterApiKey?: string | null
}

export type AppInsight =
  | { unavailable: true; reason: string }
  | { unavailable?: false; summary: string; bullets: string[]; generatedAt: string }
