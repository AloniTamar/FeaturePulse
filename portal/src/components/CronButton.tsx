import type { CronState } from '../hooks/useCron'

const LABELS: Record<CronState, string> = { idle: 'Check now', loading: 'Checking…', ok: '✓ Done', error: 'Error' }
const CLASSES: Record<CronState, string> = {
  idle:    'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
  loading: 'border-slate-200 bg-white text-slate-600',
  ok:      'border-green-300 bg-green-50 text-green-600',
  error:   'border-red-300 bg-red-50 text-red-600',
}

/** Runs the nightly check right away. */
export default function CronButton({ state, onClick }: { state: CronState; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={state === 'loading'}
      className={`border font-semibold rounded-lg transition-colors ${CLASSES[state]}`}
      style={{ padding: '6px 13px', fontSize: 12.5 }}
    >
      {LABELS[state]}
    </button>
  )
}
