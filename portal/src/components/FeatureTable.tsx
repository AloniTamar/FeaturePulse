import { useNavigate, useParams } from 'react-router-dom'
import ResponsiveTable, { type ResponsiveTableColumn } from './ResponsiveTable'
import StateBadge from './StateBadge'
import type { Feature } from '../api/client'

interface Props {
  features: Feature[]
  onIgnore?: (id: string, ignore: boolean) => void
}

export default function FeatureTable({ features, onIgnore }: Props) {
  const nav = useNavigate()
  const { appId } = useParams<{ appId: string }>()

  const columns: ResponsiveTableColumn<Feature>[] = [
    {
      key: 'feature', header: 'Feature', primary: true,
      render: (f) => (
        <div>
          <div className="font-mono text-slate-800 font-medium" style={{ fontSize: 11.5 }}>
            {f.resourceName ?? f.elementType}
          </div>
          <div className="text-slate-400 mt-0.5" style={{ fontSize: 11 }}>{f.screenName}{!f.stableId && ' · unstable ID'}</div>
        </div>
      ),
    },
    {
      key: 'type', header: 'Type',
      render: (f) => <span className="text-slate-700" style={{ fontSize: 12.5 }}>{f.elementType}</span>,
    },
    {
      key: 'state', header: 'State',
      render: (f) => <StateBadge state={f.state} />,
    },
    {
      key: 'lastUsed', header: 'Last Used',
      render: (f) => (
        <span className="text-slate-400" style={{ fontSize: 11.5 }}>
          {f.daysSinceLastUse !== null ? `${f.daysSinceLastUse}d ago` : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions', header: 'Actions',
      render: (f) => onIgnore ? (
        <button
          onClick={(e) => { e.stopPropagation(); onIgnore(f.id, !f.isIgnored) }}
          className="border border-slate-200 bg-white rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          style={{ fontSize: 11, padding: '5px 10px' }}
        >
          {f.isIgnored ? 'Unignore' : 'Ignore'}
        </button>
      ) : null,
    },
  ]

  return (
    <ResponsiveTable
      columns={columns}
      rows={features}
      rowKey={(f) => f.id}
      onRowClick={(f) => nav(`/apps/${appId}/features/${f.id}`)}
      emptyMessage="No features found"
    />
  )
}
