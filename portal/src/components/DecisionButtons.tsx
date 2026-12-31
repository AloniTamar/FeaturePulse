import { useState } from 'react'
import { api, type Decision, type Feature } from '../api/client'

const DECISIONS: { value: Decision; label: string; className: string }[] = [
  { value: 'remove',      label: 'Remove',      className: 'bg-red-600 text-white border-transparent hover:bg-red-700' },
  { value: 'keep',        label: 'Keep',        className: 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50' },
  { value: 'check_again', label: 'Check again', className: 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50' },
]

interface Props {
  feature: Feature
  onChange: (updated: Feature) => void
}

/** The team's decision about one feature. Nothing is removed from the app here. */
export default function DecisionButtons({ feature, onChange }: Props) {
  const [note, setNote]     = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  async function save(change: Promise<Feature>) {
    setSaving(true)
    setError('')
    try { onChange(await change) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save') }
    finally { setSaving(false) }
  }

  const button = 'border font-semibold rounded-lg transition-colors disabled:opacity-50 min-h-[44px] sm:min-h-0'
  const size = { padding: '7px 14px', fontSize: 12.5 }

  return (
    <div>
      {feature.decision ? (
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-slate-600" style={{ fontSize: 13 }}>
            Decided: <strong>{DECISIONS.find(d => d.value === feature.decision)?.label}</strong>
            {feature.decidedAt && ` on ${new Date(feature.decidedAt).toLocaleDateString()}`}
            {feature.checkAgainAt && `, back on ${new Date(feature.checkAgainAt).toLocaleDateString()}`}
            {feature.decisionNote && ` · ${feature.decisionNote}`}
            {feature.removedAt && ` · Removed on ${new Date(feature.removedAt).toLocaleDateString()} `}
            {feature.removalUrl && <a href={feature.removalUrl} target="_blank" rel="noreferrer" className="text-indigo-600">See the change</a>}
          </span>
          <button
            onClick={() => save(api.decide(feature.id, null))} disabled={saving}
            className={`${button} bg-white text-slate-600 border-slate-200 hover:bg-slate-50`} style={size}
          >
            Undo
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          {DECISIONS.map(({ value, label, className }) => (
            <button
              key={value} onClick={() => save(api.decide(feature.id, value, note))} disabled={saving}
              className={`${button} ${className}`} style={size}
            >
              {label}
            </button>
          ))}
          <button
            onClick={() => save(api.setEssential(feature.id, !feature.isEssential))} disabled={saving}
            className={`${button} bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-50`} style={size}
            title="Rarely used on purpose, such as account recovery. It will never be suggested for removal."
          >
            {feature.isEssential ? 'Not essential' : 'Essential'}
          </button>
          <input
            value={note} onChange={e => setNote(e.target.value)} maxLength={500}
            placeholder="Why? (optional)" aria-label="Reason for the decision"
            className="flex-1 min-w-[150px] border border-slate-200 rounded-lg text-slate-700 outline-none focus:ring-2 focus:ring-indigo-600"
            style={{ padding: '7px 10px', fontSize: 12.5 }}
          />
        </div>
      )}
      {error && <p className="text-red-600 mt-2" style={{ fontSize: 12.5 }}>{error}</p>}
    </div>
  )
}
