import type { ReactNode } from 'react'

export interface ResponsiveTableColumn<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** Marks the column shown as the card title on mobile. Defaults to the first column. */
  primary?: boolean
  className?: string
}

interface Props<T> {
  columns: ResponsiveTableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  emptyMessage?: string
}

export default function ResponsiveTable<T>({
  columns, rows, rowKey, onRowClick, emptyMessage = 'No data found',
}: Props<T>) {
  if (rows.length === 0) {
    return (
      <p className="text-center text-slate-400 py-8" style={{ fontSize: 13 }}>
        {emptyMessage}
      </p>
    )
  }

  const primaryCol = columns.find((c) => c.primary) ?? columns[0]
  const restCols = columns.filter((c) => c !== primaryCol)

  return (
    <>
      {/* Tablet/desktop — real table */}
      <table className="hidden sm:table w-full" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="bg-slate-50 border-b border-slate-100">
            {columns.map((c) => (
              <th
                key={c.key}
                className="text-left text-slate-400 font-bold uppercase"
                style={{ padding: '8px 20px', fontSize: 10, letterSpacing: '0.07em' }}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`border-b border-slate-50 last:border-none transition-colors ${
                onRowClick ? 'cursor-pointer hover:bg-slate-50' : ''
              }`}
            >
              {columns.map((c) => (
                <td key={c.key} className={c.className} style={{ padding: '11px 20px' }}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Mobile — stacked cards */}
      <div className="sm:hidden divide-y divide-slate-50">
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={`px-4 py-3 ${onRowClick ? 'cursor-pointer active:bg-slate-50' : ''}`}
          >
            <div className="mb-1.5">{primaryCol.render(row)}</div>
            <div className="flex flex-col gap-1">
              {restCols.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3">
                  <span
                    className="text-slate-400 uppercase font-bold flex-shrink-0"
                    style={{ fontSize: 9.5, letterSpacing: '0.06em' }}
                  >
                    {c.header}
                  </span>
                  <span className="text-right min-w-0">{c.render(row)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
