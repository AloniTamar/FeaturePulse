import { useState } from 'react'
import { api, BASE } from '../api/client'

/** Lets a coding agent read what was approved for removal in this app. */
export default function AgentAccessCard({ appId, hasToken, onChange }: { appId: string; hasToken: boolean; onChange: () => void }) {
  const [token, setToken] = useState('')
  const [error, setError] = useState('')

  async function run(action: () => Promise<string>) {
    setError('')
    try { setToken(await action()); onChange() }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save') }
  }
  const create = () => {
    if (hasToken && !confirm('Agents that use the current token will stop working. Create a new one?')) return
    run(async () => (await api.createAgentToken(appId)).token)
  }

  const button = 'font-semibold rounded-lg transition-colors border'
  const size = { padding: '8px 16px', fontSize: 13 }
  return (
    <div className="bg-white rounded-card border border-slate-200 p-6 mb-5">
      <h2 className="text-slate-900 font-bold mb-1" style={{ fontSize: 14 }}>Coding agents</h2>
      <p className="text-slate-500 mb-4" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
        An agent such as Claude Code can read what you approved for removal in this app, with the evidence, and record that a removal is done. It cannot approve anything or see your other apps.
      </p>
      {token && (
        <div className="mb-4">
          <p className="text-slate-700 font-semibold mb-2" style={{ fontSize: 13 }}>Run this once in your project. The token is not shown again.</p>
          <pre className="bg-slate-50 border border-slate-200 rounded-lg text-slate-700 overflow-x-auto font-mono" style={{ padding: 14, fontSize: 12, lineHeight: 1.6 }}>
            {`claude mcp add --transport http featurepulse ${BASE}/mcp \\\n  --header "Authorization: Bearer ${token}"`}
          </pre>
        </div>
      )}
      <div className="flex gap-2 items-center flex-wrap">
        <button onClick={create} className={`${button} bg-indigo-600 text-white border-transparent hover:bg-indigo-700`} style={size}>
          {hasToken ? 'Replace token' : 'Create token'}
        </button>
        {hasToken && (
          <button
            onClick={() => run(async () => { await api.revokeAgentToken(appId); return '' })}
            className={`${button} bg-white text-red-600 border-red-200 hover:bg-red-50`} style={size}
          >
            Revoke
          </button>
        )}
        {error && <span className="text-red-600" style={{ fontSize: 13 }}>{error}</span>}
      </div>
    </div>
  )
}
