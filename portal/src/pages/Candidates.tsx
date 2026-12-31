import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type CandidatesData, type Feature } from '../api/client'
import CronButton from '../components/CronButton'
import DecisionButtons from '../components/DecisionButtons'
import InsightsCard from '../components/InsightsCard'
import StateBadge from '../components/StateBadge'
import { useTopbar } from '../components/TopbarContext'
import { useApp } from '../context/AppContext'
import { useCron } from '../hooks/useCron'
import { REASONS, type Reason } from '../reasons'

const CONFIDENCE = {
  high:   { label: 'High confidence',   className: 'text-green-700' },
  medium: { label: 'Medium confidence', className: 'text-slate-600' },
  low:    { label: 'Low confidence',    className: 'text-orange-700' },
}

function Count({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="text-slate-900 font-extrabold leading-tight" style={{ fontSize: 22 }}>{value.toLocaleString('en-US')}</div>
      <div className="text-slate-500" style={{ fontSize: 12 }}>{label}</div>
    </div>
  )
}

function CandidateCard({ feature, appId, onChange }: { feature: Feature; appId: string; onChange: () => void }) {
  const { evidence, confidence } = feature
  return (
    <article className="bg-white rounded-card border border-slate-200 p-5">
      <div className="flex items-start gap-3 flex-wrap mb-3">
        <div className="flex-1 min-w-[180px]">
          <Link
            to={`/apps/${appId}/features/${feature.id}`}
            className="font-mono text-slate-900 font-semibold hover:text-indigo-600 no-underline break-all" style={{ fontSize: 15 }}
          >
            {feature.resourceName ?? feature.elementType}
          </Link>
          <p className="text-slate-500 mt-0.5" style={{ fontSize: 12.5 }}>{feature.screenName} · {feature.elementType}</p>
        </div>
        <div className="flex items-center gap-2.5">
          {confidence && (
            <span className={`font-semibold ${CONFIDENCE[confidence].className}`} style={{ fontSize: 12 }}>
              {CONFIDENCE[confidence].label}
            </span>
          )}
          <StateBadge state={feature.state} />
        </div>
      </div>

      {evidence && (
        <div className="flex gap-8 mb-3">
          <Count value={evidence.viewers} label="people saw it" />
          <Count value={evidence.users} label="used it" />
          {evidence.stoppedUsers > 0 && <Count value={evidence.stoppedUsers} label="stopped using it" />}
        </div>
      )}
      <p className="text-slate-700" style={{ fontSize: 13.5, lineHeight: 1.55 }}>{feature.summary}</p>
      {feature.warnings.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {feature.warnings.map(w => (
            <li key={w} className="text-orange-700" style={{ fontSize: 12.5 }}>Check first: {w}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 pt-4 border-t border-slate-100">
        <DecisionButtons feature={feature} onChange={onChange} />
      </div>
    </article>
  )
}

export default function Candidates() {
  const { appId = '' } = useParams<{ appId: string }>()
  const { activeApp } = useApp()
  const { setActions } = useTopbar()
  const { cronState, runCron } = useCron(appId)
  const [data, setData]   = useState<(CandidatesData & { appId: string }) | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.getCandidates(appId).then(d => { setData({ ...d, appId }); setError('') }).catch(e => setError(e.message))
  }, [appId])

  useEffect(load, [load])
  useEffect(() => { if (cronState === 'ok') load() }, [cronState, load])
  useEffect(() => {
    setActions(<CronButton state={cronState} onClick={runCron} />)
    return () => setActions(null)
  }, [setActions, cronState, runCron])

  if (error) return <p className="text-red-600 p-8">{error}</p>
  if (data?.appId !== appId) return <p className="text-slate-400 p-8">Loading…</p>

  const { candidates, decided, counts } = data
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const backInUse = decided.filter(f => f.decision === 'remove' && !f.removedAt && f.state === 'in_use')

  return (
    <div style={{ maxWidth: 860 }}>
      <h1 className="text-slate-900 font-extrabold mb-1" style={{ fontSize: 24, letterSpacing: '-0.5px' }}>
        What can be removed
      </h1>
      <p className="text-slate-500 mb-4" style={{ fontSize: 13.5 }}>
        {candidates.length} of {total} features, based on how many people saw and used each one
        {activeApp ? ` in the last ${activeApp.windowDays} days` : ''}.
        Your decisions are saved here. Nothing is removed from the app itself.
      </p>

      <div className="flex gap-2 flex-wrap mb-6">
        {(Object.keys(REASONS) as Reason[]).filter(r => counts[r]).map(r => (
          <Link key={r} to={`/apps/${appId}/features?state=${r}`} className="no-underline flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 hover:bg-slate-50">
            <span className="text-slate-900 font-bold" style={{ fontSize: 13 }}>{counts[r]}</span>
            <StateBadge state={r} />
          </Link>
        ))}
      </div>

      {backInUse.length > 0 && (
        <div className="rounded-card border border-orange-200 bg-orange-50 text-orange-800 p-4 mb-5" style={{ fontSize: 13 }}>
          People are using {backInUse.map(f => f.resourceName ?? f.elementType).join(', ')} again, after you decided to remove {backInUse.length === 1 ? 'it' : 'them'}. Look again before removing.
        </div>
      )}

      <div className="flex flex-col gap-3.5">
        {candidates.map(f => <CandidateCard key={f.id} feature={f} appId={appId} onChange={load} />)}
      </div>
      {candidates.length === 0 && (
        <div className="bg-white rounded-card border border-slate-200 p-8 text-center text-slate-500" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
          {total === 0
            ? 'No features yet. They appear once an app with the SDK is opened.'
            : counts.not_enough_data
              ? `Nothing to remove for now. ${counts.not_enough_data} ${counts.not_enough_data === 1 ? 'feature needs' : 'features need'} more time or more people before there is an answer.`
              : 'Nothing to remove for now.'}
        </div>
      )}

      {decided.length > 0 && (
        <section className="mt-9">
          <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>Already decided</h2>
          <div className="bg-white rounded-card border border-slate-200 divide-y divide-slate-100">
            {decided.map(f => (
              <div key={f.id} className="px-5 py-3.5 flex items-center gap-x-5 gap-y-2 flex-wrap">
                <Link to={`/apps/${appId}/features/${f.id}`} className="font-mono text-slate-800 hover:text-indigo-600 no-underline break-all" style={{ fontSize: 13 }}>
                  {f.resourceName ?? f.elementType}
                </Link>
                <StateBadge state={f.state} />
                <DecisionButtons feature={f} onChange={load} />
              </div>
            ))}
          </div>
        </section>
      )}

      {activeApp && (
        <div className="mt-9">
          <InsightsCard appId={appId} enabled={activeApp.aiInsightsEnabled} mode={activeApp.aiInsightsMode as 'nightly' | 'on_demand'} />
        </div>
      )}
    </div>
  )
}
