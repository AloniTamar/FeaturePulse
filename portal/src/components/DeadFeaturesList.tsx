import ResponsiveTable, { type ResponsiveTableColumn } from './ResponsiveTable'
import type { Feature } from '../api/client'

interface Props {
  features: Feature[]
  onIgnore: (id: string, ignore: boolean) => void
}

function DeadIcon() {
  return (
    <div className="flex-shrink-0 flex items-center justify-center bg-red-100 rounded-lg" style={{ width: 26, height: 26 }}>
      <svg viewBox="0 0 14 14" style={{ width: 12, height: 12, stroke: '#DC2626', fill: 'none', strokeWidth: 1.8 }}>
        <line x1="4" y1="4" x2="10" y2="10" />
        <line x1="10" y1="4" x2="4" y2="10" />
      </svg>
    </div>
  )
}

export default function DeadFeaturesList({ features, onIgnore }: Props) {
  const columns: ResponsiveTableColumn<Feature>[] = [
    {
      key: 'feature', header: 'Feature', primary: true,
      render: (f) => (
        <div className="flex items-center gap-2.5">
          <DeadIcon />
          <div className="min-w-0">
            <div className="font-mono text-slate-800 truncate font-medium" style={{ fontSize: 11.5 }}>
              {f.resourceName ?? f.elementType}
            </div>
            <div className="text-slate-400 mt-0.5" style={{ fontSize: 10.5 }}>
              {f.screenName} · {f.elementType}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'deadFor', header: 'Dead For',
      render: (f) => (
        <span className="text-red-600 font-bold" style={{ fontSize: 11.5 }}>
          {f.daysSinceLastUse != null ? `${f.daysSinceLastUse}d` : '—'}
        </span>
      ),
    },
    {
      key: 'actions', header: 'Actions',
      render: (f) => (
        <button
          onClick={(e) => { e.stopPropagation(); onIgnore(f.id, !f.isIgnored) }}
          className="text-slate-400 border border-slate-200 bg-white rounded hover:bg-slate-100 hover:text-slate-700 transition-colors"
          style={{ fontSize: 11, padding: '5px 10px' }}
        >
          {f.isIgnored ? 'Unignore' : 'Ignore'}
        </button>
      ),
    },
  ]

  return (
    <ResponsiveTable
      columns={columns}
      rows={features}
      rowKey={(f) => f.id}
      emptyMessage="No dead features"
    />
  )
}
