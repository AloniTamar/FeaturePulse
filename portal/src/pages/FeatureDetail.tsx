import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import DecisionButtons from '../components/DecisionButtons'
import StateBadge from '../components/StateBadge'
import TimelineChart from '../components/TimelineChart'
import type { Feature, TimelineRow } from '../api/client'

export default function FeatureDetail() {
  const { featureId } = useParams<{ featureId: string }>()
  const nav = useNavigate()
  const [feature,  setFeature]  = useState<Feature | null>(null)
  const [timeline, setTimeline] = useState<TimelineRow[]>([])
  const [error, setError]       = useState('')

  useEffect(() => {
    if (!featureId) return
    Promise.all([api.getFeature(featureId), api.getTimeline(featureId, 30)])
      .then(([f, t]) => { setFeature(f); setTimeline(t) })
      .catch((e) => setError(e.message))
  }, [featureId])

  async function toggleIgnore() {
    if (!feature) return
    const updated = await api.ignoreFeature(feature.id, !feature.isIgnored)
    setFeature({ ...feature, isIgnored: updated.isIgnored })
  }

  if (error)    return <p className="text-red-600 p-8">{error}</p>
  if (!feature) return <p className="text-slate-400 p-8">Loading…</p>

  const meta = [
    {
      label: 'Last Interaction',
      value: feature.daysSinceLastUse !== null ? `${feature.daysSinceLastUse}d ago` : 'Never',
    },
    { label: 'First Seen',   value: new Date(feature.firstSeen).toLocaleDateString() },
    { label: 'Element Type', value: feature.elementType },
    { label: 'Screen',       value: feature.screenName },
    { label: 'Identity',     value: feature.stableId ? 'Stable' : 'Unstable, no resource ID. May restart as a new feature when the layout changes' },
  ]

  return (
    <div>
      {/* Back */}
      <button
        onClick={() => nav(-1)}
        className="text-slate-500 hover:text-slate-900 font-medium mb-5 transition-colors"
        style={{ fontSize: 13 }}
      >
        ← Features
      </button>

      {/* Hero row */}
      <div className="flex flex-wrap items-start gap-4 mb-6">
        <div className="flex-1 min-w-[200px]">
          <h1 className="font-mono text-slate-900 font-semibold mb-1 break-all" style={{ fontSize: 24 }}>
            {feature.resourceName ?? feature.elementType}
          </h1>
          <p className="text-slate-500" style={{ fontSize: 14 }}>
            {feature.screenName} · {feature.elementType}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <StateBadge state={feature.state} />
          <button
            onClick={toggleIgnore}
            className="border border-slate-200 bg-white rounded-lg text-slate-600 hover:bg-slate-50 font-medium transition-colors"
            style={{ padding: '8px 16px', fontSize: 13, color: feature.isIgnored ? '#16A34A' : undefined }}
          >
            {feature.isIgnored ? 'Unignore' : 'Ignore'}
          </button>
        </div>
      </div>

      {/* Why, and what the team decided */}
      <div className="bg-white rounded-card border border-slate-200 p-6 mb-5">
        <p className="text-slate-800" style={{ fontSize: 14.5, lineHeight: 1.55 }}>{feature.summary}</p>
        {feature.warnings.map(w => (
          <p key={w} className="text-orange-700 mt-1.5" style={{ fontSize: 13 }}>Check first: {w}</p>
        ))}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <DecisionButtons feature={feature} onChange={updated => setFeature({ ...feature, ...updated })} />
        </div>
      </div>

      {/* Timeline chart */}
      <div className="bg-white rounded-card border border-slate-200 p-6 mb-5">
        <h2 className="text-slate-900 font-bold mb-4" style={{ fontSize: 14 }}>
          People per day, last 30 days
        </h2>
        {timeline.length > 0 ? (
          <TimelineChart data={timeline} />
        ) : (
          <p className="text-center text-slate-400 py-8" style={{ fontSize: 13 }}>No data yet</p>
        )}
      </div>

      {/* Metadata */}
      <div className="bg-white rounded-card border border-slate-200 overflow-hidden">
        {meta.map(({ label, value }) => (
          <div
            key={label}
            className="flex justify-between items-center border-b border-slate-50 last:border-none"
            style={{ padding: '14px 20px' }}
          >
            <span className="text-slate-500" style={{ fontSize: 14 }}>{label}</span>
            <span
              className="font-semibold"
              style={{ fontSize: 14, color: '#334155' }}
            >
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
