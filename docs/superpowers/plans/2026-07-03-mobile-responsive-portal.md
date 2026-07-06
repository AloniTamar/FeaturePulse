# Mobile-Responsive Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the entire web portal (`portal/`) — public marketing/docs pages, login, and the authenticated app — usable and well laid out on phone (< 640px) and tablet (640–1023px) widths, with full feature parity and no functionality removed.

**Architecture:** Pure CSS/layout work using Tailwind's default `sm:`/`lg:` breakpoints, no `tailwind.config.js` changes. One new shared primitive (`ResponsiveTable`) replaces every hand-rolled `<table>` so table→card collapse logic lives in one place. The nav shell gains a tablet icon-rail and a mobile slide-in `Drawer`, both rendering the same `SidebarContent`. No new dependencies, no test framework exists in `portal/` (no jest/vitest/RTL configured) — verification is TypeScript compilation (`npx tsc -b --noEmit`) plus manual browser checks at 375px / 768px / 1440px per the spec's own testing section.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3.4, react-router-dom v7, Chart.js 4 via react-chartjs-2, Vite.

## Global Constraints

- Breakpoints: mobile = `< 640px` (base, no prefix), tablet = `640–1023px` (`sm:`), desktop = `≥ 1024px` (`lg:`). No `tailwind.config.js` edits — use the default scale.
- Desktop (≥1024px) visuals must stay pixel-identical to today. Every change is additive via `sm:`/base overrides layered under existing `lg:`-equivalent behavior (in practice: base styles change, `lg:` restores/matches the old fixed values where the old code used plain, unprefixed styles).
- Full feature parity — nothing is hidden or removed on mobile, only reflowed. Exception granted explicitly by spec: reference/code tables (API reference table, Privacy Policy data tables) may scroll horizontally instead of collapsing to cards.
- No horizontal scroll anywhere else. No overlapping/clipped text. Tap targets should be ≥44px for primary interactive controls (nav items, hamburger, drawer close targets, pagination, filter pills, primary form buttons); dense secondary controls inside data tables (per-row "Ignore" buttons) get a smaller practical bump, not full 44px — flagged inline where this tradeoff applies.
- `portal/` has no automated test suite. Every task's verification step is: (1) `cd portal && npx tsc -b --noEmit` for type correctness, (2) `npm run dev` and manually check the changed page(s) in browser dev tools at 375px, 768px, 1440px widths.
- Correction to the design spec: `Histogram`, `ReachBarChart`, and `StackedBarChart` are **not** Chart.js components and do **not** have `responsive: true` — they are hand-rolled `<svg width={fixedPx} height={fixedPx}>` elements. They will NOT reflow on their own and need an explicit `viewBox` + CSS-width fix (Task 3). Only `LineChart`, `DonutChart`, and `TimelineChart` (which wrap `react-chartjs-2`) already reflow via `responsive: true`.

---

## File Structure

New files:
- `portal/src/components/ResponsiveTable.tsx` — generic table-on-desktop/cards-on-mobile primitive, used by every table in the app.
- `portal/src/components/Drawer.tsx` — mobile slide-in nav overlay (backdrop + Escape + close-on-navigate).

Modified files (grouped by task below):
- `portal/src/components/FeatureTable.tsx`, `DeadFeaturesList.tsx` — rebuilt on `ResponsiveTable`.
- `portal/src/components/LineChart.tsx`, `TimelineChart.tsx`, `Histogram.tsx`, `ReachBarChart.tsx`, `StackedBarChart.tsx` — responsive sizing.
- `portal/src/components/Layout.tsx` — icon rail, drawer wiring, responsive topbar/main padding.
- `portal/src/components/FilterPills.tsx`, `AppModal.tsx` — mobile tap-target / full-width fixes.
- `portal/src/pages/Dashboard.tsx`, `Features.tsx`, `Transitions.tsx`, `FeatureDetail.tsx`, `Analytics.tsx`, `Apps.tsx`, `Settings.tsx`, `Account.tsx`, `Login.tsx`, `Landing.tsx`, `LandingDocs.tsx`, `PrivacyPolicy.tsx`.

---

### Task 1: `ResponsiveTable` primitive + `FeatureTable` refactor

**Files:**
- Create: `portal/src/components/ResponsiveTable.tsx`
- Modify: `portal/src/components/FeatureTable.tsx`

**Interfaces:**
- Produces: `ResponsiveTableColumn<T> = { key: string; header: string; render: (row: T) => ReactNode; primary?: boolean; className?: string }` and `ResponsiveTable<T>({ columns, rows, rowKey, onRowClick?, emptyMessage? })` — used by every later table task (2, 5, 7, 9).

- [ ] **Step 1: Create `ResponsiveTable.tsx`**

```tsx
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
```

- [ ] **Step 2: Rebuild `FeatureTable.tsx` on top of it**

```tsx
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
          <div className="text-slate-400 mt-0.5" style={{ fontSize: 11 }}>{f.screenName}</div>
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
```

Note: `Ignore`/`Unignore` button padding bumped from `3px 8px` to `5px 10px` — a practical tap-target improvement for a dense per-row control (not full 44px, see Global Constraints).

- [ ] **Step 3: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 4: Manual verification**

Run: `cd portal && npm run dev`, open `/apps/:appId/features` (any app with features).
Check at 375px: rows render as stacked cards (Feature name/screen as title, Type/State/Last Used/Actions as label-value rows below), no horizontal scroll, tapping a card navigates to feature detail, tapping "Ignore" does not navigate.
Check at 768px and 1440px: renders as the original `<table>`, pixel-identical to before at 1440px.

- [ ] **Step 5: Commit**

```bash
git add portal/src/components/ResponsiveTable.tsx portal/src/components/FeatureTable.tsx
git commit -m "feat(portal): add ResponsiveTable primitive, refactor FeatureTable onto it"
```

---

### Task 2: `DeadFeaturesList` refactor

**Files:**
- Modify: `portal/src/components/DeadFeaturesList.tsx`

**Interfaces:**
- Consumes: `ResponsiveTable`, `ResponsiveTableColumn<T>` from Task 1.

- [ ] **Step 1: Rebuild `DeadFeaturesList.tsx`**

```tsx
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
```

Note: this adds a column header row on tablet/desktop that didn't exist before (the old version was a bare card list at every width). This is the intended outcome of the spec's explicit instruction to rebuild `DeadFeaturesList` on `ResponsiveTable`.

- [ ] **Step 2: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual verification**

Run dev server, open Dashboard for an app with dead features.
Check at 1440px: "Dead Features" panel now shows a small table with Feature/Dead For/Actions header — visually close to before, slightly more structured.
Check at 375px: stacked cards, no horizontal scroll, Ignore button works without triggering any row click (there's no `onRowClick` here, so no navigation regression to check).

- [ ] **Step 4: Commit**

```bash
git add portal/src/components/DeadFeaturesList.tsx
git commit -m "feat(portal): refactor DeadFeaturesList onto ResponsiveTable"
```

---

### Task 3: Chart responsiveness (LineChart, TimelineChart, Histogram, ReachBarChart, StackedBarChart)

**Files:**
- Modify: `portal/src/components/LineChart.tsx`, `portal/src/components/TimelineChart.tsx`, `portal/src/components/Histogram.tsx`, `portal/src/components/ReachBarChart.tsx`, `portal/src/components/StackedBarChart.tsx`

**Interfaces:**
- Produces: `LineChart` now takes `heightClassName?: string` (Tailwind height classes) instead of `height?: number`. Callers in Dashboard (Task 5), Analytics (Task 9), and `TimelineChart` must be updated in the same task since they'd otherwise fail to compile.
- `Histogram`/`ReachBarChart`/`StackedBarChart` keep their existing prop signatures — only their internal `<svg>` sizing changes.

This task exists because `LineChart`'s `style={{ height }}` (an inline style) cannot be overridden by a `sm:h-[Npx]` Tailwind class — inline styles always win over class-based rules regardless of media query, so a `heightClassName` prop is required to make chart height actually responsive. Separately, `Histogram`/`ReachBarChart`/`StackedBarChart` use `<svg width={fixedPx} height={fixedPx}>` (XML attributes, not CSS) which never reflow — switching to `viewBox` + CSS `width: 100%; height: auto` makes them scale with their container while preserving their internal aspect ratio.

- [ ] **Step 1: Update `LineChart.tsx` to accept `heightClassName`**

```tsx
import { Line } from 'react-chartjs-2'
import type { ChartOptions } from 'chart.js'
import { COLORS } from '../design-tokens'

interface Props {
  labels: string[]
  data: number[]
  color?: string
  heightClassName?: string
}

const BASE_OPTIONS: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { intersect: false, mode: 'index' },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#0F172A',
      titleColor: '#94A3B8',
      bodyColor: '#F8FAFC',
      borderColor: '#334155',
      borderWidth: 1,
      padding: 10,
      titleFont: { family: 'Inter', size: 11 },
      bodyFont: { family: 'Inter', size: 12 },
      callbacks: {
        label: (ctx) => `  ${(ctx.parsed.y ?? 0).toFixed(1)}% interaction rate`,
      },
    },
  },
  scales: {
    x: {
      grid: { color: '#F1F5F9' },
      ticks: {
        color: '#94A3B8',
        font: { family: 'Inter', size: 10 },
        maxTicksLimit: 8,
        maxRotation: 0,
      },
    },
    y: {
      grid: { color: '#F1F5F9' },
      ticks: {
        color: '#94A3B8',
        font: { family: 'Inter', size: 10 },
        callback: (v) => `${v}%`,
        maxTicksLimit: 5,
      },
      min: 0,
    },
  },
}

export default function LineChart({
  labels,
  data,
  color = COLORS.indigo,
  heightClassName = 'h-[196px]',
}: Props) {
  const chartData = {
    labels,
    datasets: [
      {
        data,
        borderColor: color,
        backgroundColor: color + '15',
        borderWidth: 2.5,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: color,
        pointHoverBorderColor: '#fff',
        pointHoverBorderWidth: 2,
        fill: true,
        tension: 0.4,
      },
    ],
  }

  return (
    <div className={heightClassName}>
      <Line data={chartData} options={BASE_OPTIONS} />
    </div>
  )
}
```

- [ ] **Step 2: Update `TimelineChart.tsx` to pass `heightClassName`**

```tsx
import LineChart from './LineChart'
import type { TimelineRow } from '../api/client'

interface Props { data: TimelineRow[] }

const N = 30

function buildLabels(data: TimelineRow[]): string[] {
  if (data.length > 0) {
    return data.map((r) =>
      new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    )
  }
  return Array.from({ length: N }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (N - 1 - i))
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  })
}

export default function TimelineChart({ data }: Props) {
  const labels = buildLabels(data)
  const values = data.length > 0
    ? data.map((r) => parseFloat((r.interactionRate * 100).toFixed(2)))
    : Array(N).fill(0)

  return <LineChart labels={labels} data={values} heightClassName="h-[180px] sm:h-[220px]" />
}
```

- [ ] **Step 3: Make `Histogram.tsx` responsive via viewBox**

```tsx
interface HistogramProps {
  data: { bucket: string; count: number }[]
  height?: number
}

export default function Histogram({ data, height = 160 }: HistogramProps) {
  const W         = 320
  const PAD_TOP   = 24
  const PAD_BOT   = 28
  const INNER_H   = height - PAD_TOP - PAD_BOT
  const maxCount  = Math.max(...data.map(d => d.count), 1)
  const slotW     = W / data.length
  const barW      = slotW * 0.55

  return (
    <svg viewBox={`0 0 ${W} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {data.map((d, i) => {
        const barH = (d.count / maxCount) * INNER_H
        const x    = i * slotW + (slotW - barW) / 2
        const y    = PAD_TOP + INNER_H - barH
        return (
          <g key={d.bucket}>
            <rect x={x} y={y} width={barW} height={barH || 2} rx={3} fill="#6366F1" opacity={0.85} />
            {d.count > 0 && (
              <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize={11} fill="#334155" fontWeight="600">
                {d.count}
              </text>
            )}
            <text x={x + barW / 2} y={height - 6} textAnchor="middle" fontSize={10} fill="#94A3B8">
              {d.bucket}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
```

- [ ] **Step 4: Make `ReachBarChart.tsx` responsive via viewBox**

```tsx
interface ReachRow {
  featureId: string
  resourceName: string | null
  screenName: string
  reachPct: number
}

export default function ReachBarChart({ data }: { data: ReachRow[] }) {
  const BAR_H  = 18
  const GAP    = 8
  const LABEL_W = 110
  const BAR_W  = 140
  const height = data.length * (BAR_H + GAP) + GAP
  const width  = LABEL_W + BAR_W + 44

  if (data.length === 0) {
    return <p className="text-slate-400 text-center py-6" style={{ fontSize: 13 }}>No data yet</p>
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {data.map((row, i) => {
        const y      = i * (BAR_H + GAP) + GAP
        const label  = (row.resourceName ?? row.screenName)
        const short  = label.length > 14 ? label.slice(0, 13) + '…' : label
        const filledW = (row.reachPct / 100) * BAR_W
        return (
          <g key={row.featureId}>
            <text x={LABEL_W - 6} y={y + 13} textAnchor="end" fontSize={10.5} fill="#64748B">{short}</text>
            <rect x={LABEL_W} y={y} width={BAR_W} height={BAR_H} rx={3} fill="#E2E8F0" />
            <rect x={LABEL_W} y={y} width={filledW || 1} height={BAR_H} rx={3} fill="#6366F1" />
            <text x={LABEL_W + BAR_W + 6} y={y + 13} fontSize={10.5} fill="#334155" fontWeight="600">
              {row.reachPct}%
            </text>
          </g>
        )
      })}
    </svg>
  )
}
```

- [ ] **Step 5: Make `StackedBarChart.tsx` responsive via viewBox**

```tsx
interface ScreenRow {
  screenName: string
  thriving: number
  declining: number
  dormant: number
  dead: number
  healthPct: number
}

export default function StackedBarChart({ data }: { data: ScreenRow[] }) {
  const BAR_H  = 22
  const GAP    = 10
  const LABEL_W = 120
  const BAR_W  = 240
  const height = data.length * (BAR_H + GAP) + GAP
  const width  = LABEL_W + BAR_W + 44

  if (data.length === 0) {
    return <p className="text-slate-400 text-center py-6" style={{ fontSize: 13 }}>No screen data yet</p>
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {data.map((row, i) => {
        const y     = i * (BAR_H + GAP) + GAP
        const total = row.thriving + row.declining + row.dormant + row.dead || 1
        const thrivW = (row.thriving / total) * BAR_W
        const declW  = ((row.declining + row.dormant) / total) * BAR_W
        const deadW  = (row.dead / total) * BAR_W
        const label  = row.screenName.length > 16 ? row.screenName.slice(0, 15) + '…' : row.screenName
        return (
          <g key={row.screenName}>
            <text x={LABEL_W - 8} y={y + 15} textAnchor="end" fontSize={11} fill="#64748B">{label}</text>
            <rect x={LABEL_W}                    y={y} width={BAR_W} height={BAR_H} rx={3} fill="#F1F5F9" />
            <rect x={LABEL_W}                    y={y} width={thrivW} height={BAR_H} rx={3} fill="#16A34A" />
            <rect x={LABEL_W + thrivW}           y={y} width={declW}  height={BAR_H} fill="#CA8A04" />
            <rect x={LABEL_W + thrivW + declW}   y={y} width={deadW}  height={BAR_H} fill="#DC2626" />
            <text x={LABEL_W + BAR_W + 8} y={y + 15} fontSize={11} fill="#334155" fontWeight="600">
              {row.healthPct}%
            </text>
          </g>
        )
      })}
    </svg>
  )
}
```

Note: `Dashboard.tsx` and `Analytics.tsx` call `<LineChart ... height={196} />` / `height={160}` today — those call sites will fail to type-check after Step 1 (`height` no longer exists on `Props`). They are fixed in Task 5 (Dashboard) and Task 9 (Analytics) which run after this task. Do not run the type-check step below until this task's own files are self-consistent — `TimelineChart.tsx` (Step 2) is the only other consumer of `LineChart`, and it's fixed in this same task.

- [ ] **Step 6: Type-check this task's own files**

Run: `cd portal && npx tsc -b --noEmit 2>&1 | grep -E "Dashboard|Analytics"`
Expected: exactly two errors, both `Property 'height' does not exist on type 'Props'` in `Dashboard.tsx` and `Analytics.tsx` (fixed in Tasks 5 and 9). No errors in `LineChart.tsx`, `TimelineChart.tsx`, `Histogram.tsx`, `ReachBarChart.tsx`, `StackedBarChart.tsx`.

- [ ] **Step 7: Manual verification**

Run dev server, open FeatureDetail for any feature (uses `TimelineChart`, unaffected by the pending Dashboard/Analytics errors since Vite transpiles per-file).
Check at 375px vs 1440px: line chart height visibly shrinks on mobile, no distortion.
(Histogram/ReachBarChart/StackedBarChart are visually verified in Task 9 once Analytics compiles again.)

- [ ] **Step 8: Commit**

```bash
git add portal/src/components/LineChart.tsx portal/src/components/TimelineChart.tsx portal/src/components/Histogram.tsx portal/src/components/ReachBarChart.tsx portal/src/components/StackedBarChart.tsx
git commit -m "feat(portal): make chart components responsive (viewBox scaling + heightClassName)"
```

---

### Task 4: Mobile/tablet navigation shell — Drawer + icon rail + hamburger

**Files:**
- Create: `portal/src/components/Drawer.tsx`
- Modify: `portal/src/components/Layout.tsx`

**Interfaces:**
- Produces: `Drawer({ open, onClose, children })` — generic overlay, reusable if other mobile overlays are ever needed.
- Layout's `SidebarContent` (extracted from the old `Sidebar`) takes `{ deadCount, onNavigate? }` and is rendered both inside the always-visible desktop `<aside>` and inside `<Drawer>`.

- [ ] **Step 1: Create `Drawer.tsx`**

```tsx
import { useEffect } from 'react'
import type { ReactNode } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  children: ReactNode
}

export default function Drawer({ open, onClose, children }: Props) {
  useEffect(() => {
    if (!open) return
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 sm:hidden">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        className="absolute inset-y-0 left-0 bg-white flex flex-col"
        style={{ width: 252, borderRight: '1px solid #E2E8F0' }}
      >
        {children}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Rewrite `Layout.tsx`**

Replace the file's contents from the `NavItem` function through the end with the version below (icons at the top of the file, lines 1–70, are unchanged — keep them as-is).

```tsx
function NavItem({
  to, label, Icon, badgeCount = 0, badgeColor = 'red', disabled = false, end = false, onClick,
}: {
  to: string; label: string; Icon: FC<{ className?: string }>
  badgeCount?: number; badgeColor?: 'red' | 'amber'; disabled?: boolean; end?: boolean; onClick?: () => void
}) {
  if (disabled) {
    return (
      <div
        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg mb-px text-slate-300 cursor-not-allowed font-medium"
        style={{ fontSize: 13.5 }}
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        {label}
      </div>
    )
  }
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-2.5 py-2 rounded-lg mb-px no-underline transition-colors ${
          isActive
            ? 'bg-indigo-50 text-indigo-600 font-semibold'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
        }`
      }
      style={{ fontSize: 13.5 }}
    >
      <Icon className="w-4 h-4 flex-shrink-0" />
      {label}
      {badgeCount > 0 && (
        <span
          className={`ml-auto font-bold rounded-full px-1.5 py-px ${
            badgeColor === 'red' ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600'
          }`}
          style={{ fontSize: 10 }}
        >
          {badgeCount}
        </span>
      )}
    </NavLink>
  )
}

function AppSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const nav = useNavigate()
  const { appId } = useParams<{ appId?: string }>()
  const { apps, activeApp, reloadApps } = useApp()
  const [open, setOpen]           = useState(false)
  const [showModal, setShowModal] = useState(false)

  function handleCreated(app: AppSummary) {
    setShowModal(false)
    reloadApps()
    onNavigate?.()
    nav(`/apps/${app.id}/dashboard`)
  }

  return (
    <div className="relative mb-2.5">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left rounded-xl border border-slate-200 bg-slate-50 hover:border-indigo-400 transition-colors flex items-center justify-between"
        style={{ padding: '10px 12px' }}
      >
        <div className="min-w-0 flex-1">
          <div className="text-slate-900 font-bold truncate" style={{ fontSize: 13 }}>
            {activeApp?.name ?? (appId ? 'Loading…' : 'Select App')}
          </div>
          <div className="font-mono text-slate-400 mt-0.5 truncate" style={{ fontSize: 11 }}>
            {activeApp?.packageName ?? ''}
          </div>
        </div>
        <ChevronIcon className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 ml-2 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50">
            <div className="max-h-48 overflow-y-auto">
              {apps.length === 0 && (
                <p className="text-slate-400 text-center py-4" style={{ fontSize: 12 }}>No apps yet</p>
              )}
              {apps.map(app => (
                <button
                  key={app.id}
                  onClick={() => { setOpen(false); onNavigate?.(); nav(`/apps/${app.id}/dashboard`) }}
                  className={`w-full text-left px-3 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-2 ${
                    app.id === appId ? 'bg-indigo-50' : ''
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-slate-900 font-semibold truncate" style={{ fontSize: 13 }}>{app.name}</div>
                    <div className="font-mono text-slate-400 truncate" style={{ fontSize: 11 }}>{app.packageName}</div>
                  </div>
                  {app.id === appId && <span className="text-indigo-600 text-xs">✓</span>}
                </button>
              ))}
            </div>
            <div className="border-t border-slate-100">
              <button
                onClick={() => { setOpen(false); setShowModal(true) }}
                className="w-full text-left px-3 py-2.5 text-indigo-600 font-semibold hover:bg-indigo-50 transition-colors"
                style={{ fontSize: 13 }}
              >
                + New App
              </button>
            </div>
          </div>
        </>
      )}

      {showModal && <AppModal onClose={() => setShowModal(false)} onCreated={handleCreated} />}
    </div>
  )
}

function Topbar({ lastSynced, onOpenDrawer }: { lastSynced: Date | null; onOpenDrawer: () => void }) {
  const location = useLocation()
  const { appId } = useParams<{ appId?: string }>()
  const { activeApp } = useApp()
  const { actions } = useTopbar()
  const [, forceRender] = useState(0)

  useEffect(() => {
    if (!lastSynced) return
    const id = setInterval(() => forceRender(n => n + 1), 60_000)
    return () => clearInterval(id)
  }, [lastSynced])

  function relativeTime(d: Date): string {
    const mins = Math.floor((Date.now() - d.getTime()) / 60_000)
    if (mins < 1) return 'just now'
    if (mins === 1) return '1 min ago'
    return `${mins} min ago`
  }

  const segments = location.pathname.split('/').filter(Boolean)
  const lastSegment = segments[segments.length - 1]
  const pageLabel = PAGE_LABELS[location.pathname] ?? PAGE_LABELS[lastSegment] ?? 'Detail'

  const ANALYTICS_PAGES = new Set(['dashboard', 'features', 'transitions', 'analytics'])
  const showSynced = lastSynced && segments.length === 3 && ANALYTICS_PAGES.has(segments[2])

  // suppress unused warning — appId drives activeApp via AppContext
  void appId

  return (
    <div
      className="flex items-center bg-white border-b border-slate-200 flex-shrink-0 gap-2 sm:gap-3 px-3 sm:px-5 lg:px-7"
      style={{ height: 54 }}
    >
      <button
        onClick={onOpenDrawer}
        className="sm:hidden flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 transition-colors flex-shrink-0"
        style={{ width: 40, height: 40 }}
        aria-label="Open menu"
      >
        <HamburgerIcon className="w-4.5 h-4.5" />
      </button>
      {activeApp && (
        <>
          <span className="hidden sm:inline text-slate-400" style={{ fontSize: 13 }}>{activeApp.name}</span>
          <span className="hidden sm:inline text-slate-300" style={{ fontSize: 13 }}>/</span>
        </>
      )}
      <span className="text-slate-700 font-semibold truncate" style={{ fontSize: 13 }}>{pageLabel}</span>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
        {showSynced && (
          <div
            className="flex items-center gap-1.5 bg-green-100 text-green-600 font-medium rounded-full px-2 sm:px-3 py-1"
            style={{ fontSize: 12 }}
          >
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-600 animate-breathe" />
            <span className="hidden sm:inline">Synced {relativeTime(lastSynced)}</span>
          </div>
        )}
        {actions}
      </div>
    </div>
  )
}

function SidebarContent({ deadCount, onNavigate }: { deadCount: number; onNavigate?: () => void }) {
  const nav = useNavigate()
  const { appId } = useParams<{ appId?: string }>()
  const email    = localStorage.getItem('fp_email') ?? ''
  const initials = email.slice(0, 2).toUpperCase() || 'FP'
  const effectiveAppId = appId ?? localStorage.getItem('fp_last_app_id') ?? null
  const hasApp = !!effectiveAppId

  return (
    <>
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 border-b border-slate-100" style={{ paddingTop: 18, paddingBottom: 16 }}>
        <div
          className="flex-shrink-0 flex items-center justify-center overflow-hidden"
          style={{ width: 32, height: 32, borderRadius: 9 }}
        >
          <img src="/icon.png" alt="FeaturePulse" style={{ width: 32, height: 32, objectFit: 'cover' }} />
        </div>
        <span className="text-slate-900 font-extrabold" style={{ fontSize: 15, letterSpacing: '-0.3px' }}>
          FeaturePulse
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3">
        <p className="uppercase text-slate-400 font-bold px-2 mb-1" style={{ fontSize: 10, letterSpacing: '0.09em', marginTop: 4 }}>
          Analytics
        </p>
        <NavItem to={hasApp ? `/apps/${effectiveAppId}/dashboard` : '#'} label="Dashboard" Icon={HomeIcon} disabled={!hasApp} onClick={onNavigate} />
        <NavItem to={hasApp ? `/apps/${effectiveAppId}/features` : '#'}  label="Features"  Icon={GridIcon}  badgeCount={hasApp ? deadCount : 0} badgeColor="red" disabled={!hasApp} onClick={onNavigate} />
        <NavItem to={hasApp ? `/apps/${effectiveAppId}/transitions` : '#'} label="Transitions" Icon={ClockIcon} disabled={!hasApp} onClick={onNavigate} />
        <NavItem to={hasApp ? `/apps/${effectiveAppId}/analytics` : '#'} label="Analytics" Icon={ChartIcon} disabled={!hasApp} onClick={onNavigate} />

        <div className="my-1" style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }} />

        <p className="uppercase text-slate-400 font-bold px-2 mb-1 mt-3" style={{ fontSize: 10, letterSpacing: '0.09em' }}>
          App
        </p>
        <NavItem to={hasApp ? `/apps/${effectiveAppId}/settings` : '#'} label="Settings" Icon={CogIcon} disabled={!hasApp} onClick={onNavigate} />

        <div className="my-1" style={{ height: 1, background: '#F1F5F9', margin: '4px 0' }} />

        <p className="uppercase text-slate-400 font-bold px-2 mb-1 mt-3" style={{ fontSize: 10, letterSpacing: '0.09em' }}>
          Global
        </p>
        <NavItem to="/apps"    label="Apps"    Icon={AppsIcon} end onClick={onNavigate} />
        <NavItem to="/account" label="Account" Icon={PersonIcon} onClick={onNavigate} />
        <NavItem to="/"        label="Documentation" Icon={DocIcon} end onClick={onNavigate} />
      </nav>

      {/* Footer — App Switcher + user info */}
      <div className="px-2.5 py-3 border-t border-slate-100">
        <AppSwitcher onNavigate={onNavigate} />
        <div className="flex items-center gap-2 px-0.5">
          <div
            className="flex-shrink-0 flex items-center justify-center bg-indigo-50 text-indigo-600 font-extrabold rounded-full"
            style={{ width: 28, height: 28, fontSize: 10 }}
          >
            {initials}
          </div>
          <span className="flex-1 text-slate-500 truncate" style={{ fontSize: 11.5 }}>{email}</span>
          <button
            onClick={() => { onNavigate?.(); clearToken(); nav('/login') }}
            className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
            style={{ fontSize: 11, padding: '3px 7px' }}
          >
            Log out
          </button>
        </div>
        <div className="mt-3 pt-3 border-t border-slate-100">
          <a href="/privacy" className="text-xs text-gray-500 hover:underline">Privacy Policy</a>
        </div>
      </div>
    </>
  )
}

function Sidebar({ deadCount }: { deadCount: number }) {
  return (
    <aside
      className="hidden lg:flex flex-col bg-white flex-shrink-0"
      style={{ width: 252, height: '100vh', borderRight: '1px solid #E2E8F0' }}
    >
      <SidebarContent deadCount={deadCount} />
    </aside>
  )
}

const RAIL_ITEMS = (effectiveAppId: string | null, deadCount: number) => [
  { to: effectiveAppId ? `/apps/${effectiveAppId}/dashboard` : '#', label: 'Dashboard', Icon: HomeIcon, disabled: !effectiveAppId },
  { to: effectiveAppId ? `/apps/${effectiveAppId}/features` : '#', label: 'Features', Icon: GridIcon, disabled: !effectiveAppId, badgeCount: effectiveAppId ? deadCount : 0 },
  { to: effectiveAppId ? `/apps/${effectiveAppId}/transitions` : '#', label: 'Transitions', Icon: ClockIcon, disabled: !effectiveAppId },
  { to: effectiveAppId ? `/apps/${effectiveAppId}/analytics` : '#', label: 'Analytics', Icon: ChartIcon, disabled: !effectiveAppId },
  { to: effectiveAppId ? `/apps/${effectiveAppId}/settings` : '#', label: 'Settings', Icon: CogIcon, disabled: !effectiveAppId },
  { to: '/apps', label: 'Apps', Icon: AppsIcon, end: true, disabled: false },
  { to: '/account', label: 'Account', Icon: PersonIcon, disabled: false },
  { to: '/', label: 'Documentation', Icon: DocIcon, end: true, disabled: false },
]

function IconRailSidebar({ deadCount }: { deadCount: number }) {
  const nav = useNavigate()
  const { appId } = useParams<{ appId?: string }>()
  const effectiveAppId = appId ?? localStorage.getItem('fp_last_app_id') ?? null
  const items = RAIL_ITEMS(effectiveAppId, deadCount)

  return (
    <aside
      className="hidden sm:flex lg:hidden flex-col items-center bg-white flex-shrink-0"
      style={{ width: 64, height: '100vh', borderRight: '1px solid #E2E8F0', paddingTop: 18, paddingBottom: 12 }}
    >
      <div className="flex-shrink-0 overflow-hidden mb-4" style={{ width: 30, height: 30, borderRadius: 8 }}>
        <img src="/icon.png" alt="FeaturePulse" style={{ width: 30, height: 30, objectFit: 'cover' }} />
      </div>
      <nav className="flex-1 flex flex-col items-center gap-1 overflow-y-auto w-full px-1.5">
        {items.map(({ to, label, Icon, disabled, badgeCount = 0, end }) => (
          <div key={label} className="relative group w-full flex justify-center">
            {disabled ? (
              <div className="flex items-center justify-center rounded-lg text-slate-300 cursor-not-allowed" style={{ width: 40, height: 40 }}>
                <Icon className="w-4.5 h-4.5" />
              </div>
            ) : (
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex items-center justify-center rounded-lg transition-colors ${
                    isActive ? 'bg-indigo-50 text-indigo-600' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
                style={{ width: 40, height: 40 }}
              >
                <Icon className="w-4.5 h-4.5" />
                {badgeCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 bg-red-500 rounded-full" style={{ width: 6, height: 6 }} />
                )}
              </NavLink>
            )}
            <span
              className="pointer-events-none absolute left-full ml-2 top-1/2 -translate-y-1/2 whitespace-nowrap bg-slate-900 text-white rounded opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-50"
              style={{ fontSize: 11, padding: '4px 8px' }}
            >
              {label}
            </span>
          </div>
        ))}
      </nav>
      <button
        onClick={() => { clearToken(); nav('/login') }}
        className="flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors mt-2"
        style={{ width: 40, height: 40 }}
        aria-label="Log out"
      >
        <LogoutIcon className="w-4 h-4" />
      </button>
    </aside>
  )
}

function LayoutInner() {
  const { appId } = useParams<{ appId?: string }>()
  const location = useLocation()
  const [deadCount,   setDeadCount]  = useState(0)
  const [lastSynced,  setLastSynced] = useState<Date | null>(null)
  const [drawerOpen,  setDrawerOpen] = useState(false)

  useEffect(() => { setDrawerOpen(false) }, [location.pathname])

  useEffect(() => {
    if (!appId) return
    api.getDashboard(appId)
      .then((d) => {
        setDeadCount(d.counts['DEAD'] ?? 0)
        setLastSynced(new Date())
      })
      .catch(() => {})
  }, [appId])

  return (
    <div className="flex font-sans" style={{ height: '100vh', overflow: 'hidden', background: '#F8FAFC' }}>
      <Sidebar deadCount={deadCount} />
      <IconRailSidebar deadCount={deadCount} />
      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <SidebarContent deadCount={deadCount} onNavigate={() => setDrawerOpen(false)} />
      </Drawer>
      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <Topbar lastSynced={lastSynced} onOpenDrawer={() => setDrawerOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:px-7 lg:pt-[26px] lg:pb-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default function Layout() {
  return (
    <TopbarProvider>
      <AppProvider>
        <LayoutInner />
      </AppProvider>
    </TopbarProvider>
  )
}
```

- [ ] **Step 3: Add the `HamburgerIcon` and `LogoutIcon` to the icons block at the top of the file**

Find the existing icon block (after the imports, before `PAGE_LABELS`) and add these two after `ClockIcon`:

```tsx
const HamburgerIcon: FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 15 15" fill="none" stroke="currentColor" strokeWidth="1.4">
    <line x1="1.5" y1="4" x2="13.5" y2="4" strokeLinecap="round" />
    <line x1="1.5" y1="7.5" x2="13.5" y2="7.5" strokeLinecap="round" />
    <line x1="1.5" y1="11" x2="13.5" y2="11" strokeLinecap="round" />
  </svg>
)
const LogoutIcon: FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 15 15" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d="M6 1.5H2.5a1 1 0 00-1 1v9a1 1 0 001 1H6M10 10.5l3-3-3-3M13 7.5H5.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
```

- [ ] **Step 4: Add `Drawer` import at the top of `Layout.tsx`**

```tsx
import Drawer from './Drawer'
```

- [ ] **Step 5: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors in `Layout.tsx` or `Drawer.tsx` (Dashboard/Analytics `height` errors from Task 3 are still expected until Tasks 5/9 land).

- [ ] **Step 6: Manual verification**

Run dev server, log in, open any authenticated page.
At 1440px: sidebar unchanged — 252px, all labels visible, no hamburger visible in topbar.
At 768px: sidebar collapses to a 64px icon rail; hovering/focusing an icon shows its tooltip; no hamburger visible (icon rail is always visible at this width, no drawer needed).
At 375px: no sidebar/rail visible; hamburger button appears left of the page title in the topbar; tapping it slides in the drawer with backdrop; tapping a nav item, the backdrop, or pressing Escape closes it; "Synced X min ago" pill shows only the pulsing dot (no text) on a features/dashboard/analytics/transitions page after a sync.
Confirm no horizontal scroll at any width, and the topbar hamburger + drawer close targets are ≥44px×44px (verify with dev tools' box model).

- [ ] **Step 7: Commit**

```bash
git add portal/src/components/Layout.tsx portal/src/components/Drawer.tsx
git commit -m "feat(portal): add tablet icon-rail and mobile drawer navigation"
```

---

### Task 5: Dashboard page responsive layout

**Files:**
- Modify: `portal/src/pages/Dashboard.tsx`

**Interfaces:**
- Consumes: `ResponsiveTable`/`ResponsiveTableColumn` (Task 1), `LineChart` with `heightClassName` (Task 3).

- [ ] **Step 1: Replace the stat-card grid**

Old:
```tsx
      <div className="grid grid-cols-4 gap-3.5 mb-5">
```
New:
```tsx
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mb-5">
```

- [ ] **Step 2: Replace the charts-row grid**

Old:
```tsx
      <div className="grid gap-3.5 mb-5" style={{ gridTemplateColumns: '2fr 1fr' }}>
```
New:
```tsx
      <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-3.5 mb-5">
```

- [ ] **Step 3: Replace the `LineChart` call to use `heightClassName`**

Old:
```tsx
            <LineChart labels={trend.labels} data={trend.data} color={COLORS.indigo} height={196} />
```
New:
```tsx
            <LineChart labels={trend.labels} data={trend.data} color={COLORS.indigo} heightClassName="h-[160px] sm:h-[196px]" />
```

- [ ] **Step 4: Replace the bottom grid**

Old:
```tsx
      <div className="grid gap-3.5" style={{ gridTemplateColumns: '1.15fr 1fr' }}>
```
New:
```tsx
      <div className="grid grid-cols-1 sm:grid-cols-[1.15fr_1fr] gap-3.5">
```

- [ ] **Step 5: Replace the "Recent State Changes" hand-rolled table with `ResponsiveTable`**

Add the import at the top of the file:
```tsx
import ResponsiveTable, { type ResponsiveTableColumn } from '../components/ResponsiveTable'
```

Old (the whole `<table>...</table>` block inside the "Recent state changes" card):
```tsx
          <table className="w-full" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {['Feature', 'Transition', 'When'].map((h) => (
                  <th key={h} className="text-left text-slate-400 font-bold uppercase"
                    style={{ padding: '8px 20px', fontSize: 10, letterSpacing: '0.07em' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentTransitions.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-center text-slate-400 py-8" style={{ fontSize: 13 }}>
                    No state changes yet — run the nightly cron first.
                  </td>
                </tr>
              )}
              {recentTransitions.map((t) => (
                <tr key={t.id} className="border-b border-slate-50 last:border-none hover:bg-slate-50 transition-colors">
                  <td style={{ padding: '11px 20px' }}>
                    <div className="font-mono text-slate-800" style={{ fontSize: 11.5 }}>
                      {t.feature.resourceName ?? '(unnamed)'}
                    </div>
                    <div className="text-slate-400 mt-0.5" style={{ fontSize: 11 }}>{t.feature.screenName}</div>
                  </td>
                  <td style={{ padding: '11px 20px' }}>
                    <div className="flex items-center gap-1.5">
                      <StateBadge state={t.oldState as Feature['state']} />
                      <span className="text-slate-300" style={{ fontSize: 13 }}>→</span>
                      <StateBadge state={t.newState as Feature['state']} />
                    </div>
                  </td>
                  <td className="text-slate-400" style={{ padding: '11px 20px', fontSize: 11.5 }}>
                    {formatRelativeTime(t.changedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
```
New:
```tsx
          <ResponsiveTable<RecentTransition>
            columns={[
              {
                key: 'feature', header: 'Feature', primary: true,
                render: (t) => (
                  <div>
                    <div className="font-mono text-slate-800" style={{ fontSize: 11.5 }}>
                      {t.feature.resourceName ?? '(unnamed)'}
                    </div>
                    <div className="text-slate-400 mt-0.5" style={{ fontSize: 11 }}>{t.feature.screenName}</div>
                  </div>
                ),
              },
              {
                key: 'transition', header: 'Transition',
                render: (t) => (
                  <div className="flex items-center gap-1.5">
                    <StateBadge state={t.oldState as Feature['state']} />
                    <span className="text-slate-300" style={{ fontSize: 13 }}>→</span>
                    <StateBadge state={t.newState as Feature['state']} />
                  </div>
                ),
              },
              {
                key: 'when', header: 'When',
                render: (t) => <span className="text-slate-400" style={{ fontSize: 11.5 }}>{formatRelativeTime(t.changedAt)}</span>,
              },
            ] satisfies ResponsiveTableColumn<RecentTransition>[]}
            rows={recentTransitions}
            rowKey={(t) => String(t.id)}
            emptyMessage="No state changes yet — run the nightly cron first."
          />
```

- [ ] **Step 6: Type-check**

Run: `cd portal && npx tsc -b --noEmit 2>&1 | grep Dashboard`
Expected: no output (Dashboard's `height` prop error from Task 3 is now resolved).

- [ ] **Step 7: Manual verification**

Run dev server, open Dashboard for an app with data.
At 1440px: pixel-identical to before.
At 768px: 4 stat cards fill the row, line+donut charts stack vertically? — no, at `sm:` they use `sm:grid-cols-[2fr_1fr]` so they sit side by side from 640px up; confirm they fit without overlap on the icon-rail-narrowed 768px viewport.
At 375px: 2×2 stat card grid, charts and bottom tables all stacked in one column, Recent State Changes renders as cards, no horizontal scroll.

- [ ] **Step 8: Commit**

```bash
git add portal/src/pages/Dashboard.tsx
git commit -m "feat(portal): responsive Dashboard layout (grids, chart height, ResponsiveTable)"
```

---

### Task 6: Features page responsive layout

**Files:**
- Modify: `portal/src/pages/Features.tsx`

- [ ] **Step 1: Make pagination buttons meet the 44px tap-target guideline on mobile**

Old:
```tsx
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => load(p)}
              className={`rounded-lg font-medium transition-colors ${
                p === pagination.page
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
              style={{ padding: '6px 12px', fontSize: 13 }}
            >
              {p}
            </button>
          ))}
```
New:
```tsx
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => load(p)}
              className={`rounded-lg font-medium transition-colors flex items-center justify-center min-h-[44px] min-w-[44px] px-3 sm:min-h-0 sm:min-w-0 sm:py-1.5 ${
                p === pagination.page
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
              style={{ fontSize: 13 }}
            >
              {p}
            </button>
          ))}
```

- [ ] **Step 2: Ensure the sort `<select>` doesn't force horizontal overflow when the filter row wraps**

Old:
```tsx
        <div className="flex items-center gap-3 flex-wrap">
          <FilterPills value={stateFilter} onChange={handleFilterChange} />
          <div className="ml-auto flex-shrink-0">
```
New:
```tsx
        <div className="flex items-center gap-3 flex-wrap">
          <FilterPills value={stateFilter} onChange={handleFilterChange} />
          <div className="ml-auto flex-shrink-0 w-full sm:w-auto">
```

(This makes the sort dropdown take a fresh full-width row on mobile if the filter pills wrap onto two lines, instead of being squeezed into leftover space — `FilterPills` already wraps via `flex-wrap` from the current code, and `ResponsiveTable`/pagination handle the rest.)

- [ ] **Step 3: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 4: Manual verification**

Run dev server, open Features page with an app that has >20 features (or reduce test data / add features to trigger pagination).
At 375px: filter pills wrap onto multiple lines if needed, sort dropdown sits on its own full-width row below, table renders as cards (from Task 1), pagination buttons are visibly larger/easier to tap (44px), no horizontal scroll.
At 1440px: pixel-identical to before except table row padding (Task 1) and pagination button sizing on desktop (`sm:` resets height/width to auto, only padding/font size apply, matching the old look).

- [ ] **Step 5: Commit**

```bash
git add portal/src/pages/Features.tsx
git commit -m "feat(portal): responsive Features page (pagination tap targets, filter row wrap)"
```

---

### Task 7: Transitions page responsive layout

**Files:**
- Modify: `portal/src/pages/Transitions.tsx`

- [ ] **Step 1: Add the `ResponsiveTable` import**

```tsx
import ResponsiveTable, { type ResponsiveTableColumn } from '../components/ResponsiveTable'
```

- [ ] **Step 2: Replace the hand-rolled table**

Old:
```tsx
      <div className="bg-white rounded-card border border-slate-200 overflow-hidden">
        {loading ? (
          <p className="text-center text-slate-400 py-10" style={{ fontSize: 13 }}>Loading…</p>
        ) : transitions.length === 0 ? (
          <p className="text-center text-slate-400 py-10" style={{ fontSize: 13 }}>
            No transitions yet — run the cron to classify features.
          </p>
        ) : (
          <table className="w-full" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {['Feature', 'Transition', 'When'].map((h) => (
                  <th key={h} className="text-left text-slate-400 font-bold uppercase"
                    style={{ padding: '8px 20px', fontSize: 10, letterSpacing: '0.07em' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {transitions.map((t) => (
                <tr key={t.id} className="border-b border-slate-50 last:border-none hover:bg-slate-50 transition-colors">
                  <td style={{ padding: '11px 20px' }}>
                    <div className="font-mono text-slate-800" style={{ fontSize: 11.5 }}>
                      {t.feature.resourceName ?? '(unnamed)'}
                    </div>
                    <div className="text-slate-400 mt-0.5" style={{ fontSize: 11 }}>{t.feature.screenName}</div>
                  </td>
                  <td style={{ padding: '11px 20px' }}>
                    <div className="flex items-center gap-1.5">
                      {t.oldState
                        ? <StateBadge state={t.oldState as Feature['state']} />
                        : <span className="text-slate-300 text-xs">new</span>
                      }
                      <span className="text-slate-300" style={{ fontSize: 13 }}>→</span>
                      <StateBadge state={t.newState as Feature['state']} />
                    </div>
                  </td>
                  <td className="text-slate-400" style={{ padding: '11px 20px', fontSize: 11.5 }}>
                    {formatRelativeTime(t.changedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
```
New:
```tsx
      <div className="bg-white rounded-card border border-slate-200 overflow-hidden">
        {loading ? (
          <p className="text-center text-slate-400 py-10" style={{ fontSize: 13 }}>Loading…</p>
        ) : (
          <ResponsiveTable<TransitionRecord>
            columns={[
              {
                key: 'feature', header: 'Feature', primary: true,
                render: (t) => (
                  <div>
                    <div className="font-mono text-slate-800" style={{ fontSize: 11.5 }}>
                      {t.feature.resourceName ?? '(unnamed)'}
                    </div>
                    <div className="text-slate-400 mt-0.5" style={{ fontSize: 11 }}>{t.feature.screenName}</div>
                  </div>
                ),
              },
              {
                key: 'transition', header: 'Transition',
                render: (t) => (
                  <div className="flex items-center gap-1.5">
                    {t.oldState
                      ? <StateBadge state={t.oldState as Feature['state']} />
                      : <span className="text-slate-300 text-xs">new</span>
                    }
                    <span className="text-slate-300" style={{ fontSize: 13 }}>→</span>
                    <StateBadge state={t.newState as Feature['state']} />
                  </div>
                ),
              },
              {
                key: 'when', header: 'When',
                render: (t) => <span className="text-slate-400" style={{ fontSize: 11.5 }}>{formatRelativeTime(t.changedAt)}</span>,
              },
            ] satisfies ResponsiveTableColumn<TransitionRecord>[]}
            rows={transitions}
            rowKey={(t) => String(t.id)}
            emptyMessage="No transitions yet — run the cron to classify features."
          />
        )}
      </div>
```

- [ ] **Step 3: Fix the filter row and pagination the same way as Task 6**

Old:
```tsx
        <div className="flex items-center gap-3 flex-wrap">
          <FilterPills value={toState} onChange={setToState} />
          <div className="ml-auto flex-shrink-0">
```
New:
```tsx
        <div className="flex items-center gap-3 flex-wrap">
          <FilterPills value={toState} onChange={setToState} />
          <div className="ml-auto flex-shrink-0 w-full sm:w-auto">
```

Old:
```tsx
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => load(p)}
              className={`rounded-lg font-medium transition-colors ${
                p === pagination.page
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
              style={{ padding: '6px 12px', fontSize: 13 }}
            >
              {p}
            </button>
          ))}
```
New:
```tsx
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => load(p)}
              className={`rounded-lg font-medium transition-colors flex items-center justify-center min-h-[44px] min-w-[44px] px-3 sm:min-h-0 sm:min-w-0 sm:py-1.5 ${
                p === pagination.page
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
              style={{ fontSize: 13 }}
            >
              {p}
            </button>
          ))}
```

- [ ] **Step 4: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 5: Manual verification**

Same checklist as Task 6, applied to `/apps/:appId/transitions`.

- [ ] **Step 6: Commit**

```bash
git add portal/src/pages/Transitions.tsx
git commit -m "feat(portal): responsive Transitions page (ResponsiveTable, tap targets)"
```

---

### Task 8: FeatureDetail page responsive layout

**Files:**
- Modify: `portal/src/pages/FeatureDetail.tsx`

- [ ] **Step 1: Make the hero row wrap on narrow screens instead of forcing three items onto one line**

Old:
```tsx
      {/* Hero row */}
      <div className="flex items-start gap-4 mb-6">
        <div className="flex-1">
          <h1 className="font-mono text-slate-900 font-semibold mb-1" style={{ fontSize: 24 }}>
            {feature.resourceName ?? feature.elementType}
          </h1>
          <p className="text-slate-500" style={{ fontSize: 14 }}>
            {feature.screenName} · {feature.elementType}
          </p>
        </div>
        <StateBadge state={feature.state} />
        <button
          onClick={toggleIgnore}
          className="border border-slate-200 bg-white rounded-lg text-slate-600 hover:bg-slate-50 font-medium transition-colors"
          style={{ padding: '6px 14px', fontSize: 13, color: feature.isIgnored ? '#16A34A' : undefined }}
        >
          {feature.isIgnored ? 'Unignore' : 'Ignore'}
        </button>
      </div>
```
New:
```tsx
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
```

(`break-all` on the `<h1>` prevents a long `resourceName` like `btn_add_to_wishlist_secondary_variant` from forcing horizontal scroll on a 375px screen; grouping the badge+button together with `flex-wrap` lets them drop to their own row under the title when space runs out.)

- [ ] **Step 2: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 3: Manual verification**

Run dev server, open any feature's detail page.
At 375px: pick a feature with a long `resourceName` — title wraps/breaks without causing horizontal scroll; badge+Ignore button either stay on the title's row or wrap to their own row below, never overflowing.
At 1440px: pixel-identical to before (badge/button gap and position unchanged since `flex-wrap` only activates when content doesn't fit).

- [ ] **Step 4: Commit**

```bash
git add portal/src/pages/FeatureDetail.tsx
git commit -m "feat(portal): responsive FeatureDetail hero row"
```

---

### Task 9: Analytics page responsive layout

**Files:**
- Modify: `portal/src/pages/Analytics.tsx`

**Interfaces:**
- Consumes: `ResponsiveTable`/`ResponsiveTableColumn` (Task 1), `LineChart` with `heightClassName` (Task 3), the now-responsive `Histogram`/`ReachBarChart`/`StackedBarChart` (Task 3).

- [ ] **Step 1: Add the `ResponsiveTable` import**

```tsx
import ResponsiveTable, { type ResponsiveTableColumn } from '../components/ResponsiveTable'
```

- [ ] **Step 2: Replace the "Top Declining Features" hand-rolled table**

Old:
```tsx
        <table className="w-full" style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['Feature', 'Screen', 'State', 'WoW Drop', 'Last Interaction'].map(h => (
                <th key={h} className="text-left text-slate-400 font-bold uppercase"
                  style={{ padding: '8px 20px', fontSize: 10, letterSpacing: '0.07em' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.topDeclining.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-slate-400 py-8" style={{ fontSize: 13 }}>
                  No declining features — looking good!
                </td>
              </tr>
            )}
            {data.topDeclining.map(f => (
              <tr key={f.id} onClick={() => nav(`/apps/${appId}/features/${f.id}`)}
                className="border-b border-slate-50 last:border-none hover:bg-slate-50 cursor-pointer transition-colors">
                <td style={{ padding: '11px 20px' }}>
                  <span className="font-mono text-slate-800" style={{ fontSize: 11.5 }}>
                    {f.resourceName ?? '(unnamed)'}
                  </span>
                </td>
                <td className="text-slate-500" style={{ padding: '11px 20px', fontSize: 12 }}>{f.screenName}</td>
                <td style={{ padding: '11px 20px' }}>
                  <StateBadge state={f.state as Feature['state']} />
                </td>
                <td style={{ padding: '11px 20px' }}>
                  <span className="font-bold text-red-600" style={{ fontSize: 12 }}>▼ {f.wowChangePct}%</span>
                </td>
                <td className="text-slate-400" style={{ padding: '11px 20px', fontSize: 11.5 }}>
                  {f.lastInteraction ? formatRelativeTime(f.lastInteraction) : 'Never'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
```
New:
```tsx
        <ResponsiveTable<AnalyticsDecliningRow>
          columns={[
            {
              key: 'feature', header: 'Feature', primary: true,
              render: (f) => (
                <span className="font-mono text-slate-800" style={{ fontSize: 11.5 }}>
                  {f.resourceName ?? '(unnamed)'}
                </span>
              ),
            },
            {
              key: 'screen', header: 'Screen',
              render: (f) => <span className="text-slate-500" style={{ fontSize: 12 }}>{f.screenName}</span>,
            },
            {
              key: 'state', header: 'State',
              render: (f) => <StateBadge state={f.state as Feature['state']} />,
            },
            {
              key: 'wow', header: 'WoW Drop',
              render: (f) => <span className="font-bold text-red-600" style={{ fontSize: 12 }}>▼ {f.wowChangePct}%</span>,
            },
            {
              key: 'lastInteraction', header: 'Last Interaction',
              render: (f) => (
                <span className="text-slate-400" style={{ fontSize: 11.5 }}>
                  {f.lastInteraction ? formatRelativeTime(f.lastInteraction) : 'Never'}
                </span>
              ),
            },
          ] satisfies ResponsiveTableColumn<AnalyticsDecliningRow>[]}
          rows={data.topDeclining}
          rowKey={(f) => f.id}
          onRowClick={(f) => nav(`/apps/${appId}/features/${f.id}`)}
          emptyMessage="No declining features — looking good!"
        />
```

- [ ] **Step 3: Add `AnalyticsDecliningRow` to the type import**

Old:
```tsx
import type { AnalyticsData, Feature } from '../api/client'
```
New:
```tsx
import type { AnalyticsData, AnalyticsDecliningRow, Feature } from '../api/client'
```

- [ ] **Step 4: Replace the "User Metrics" grid and the DAU `LineChart` call**

Old:
```tsx
      <div className="grid gap-3.5 mb-5" style={{ gridTemplateColumns: '1fr 1fr' }}>
```
New:
```tsx
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
```

Old:
```tsx
              <LineChart
                labels={data.dauTrend.map(r => new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}
                data={data.dauTrend.map(r => r.dailyActiveUsers)}
                color={COLORS.indigo}
                height={160}
              />
```
New:
```tsx
              <LineChart
                labels={data.dauTrend.map(r => new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}
                data={data.dauTrend.map(r => r.dailyActiveUsers)}
                color={COLORS.indigo}
                heightClassName="h-[140px] sm:h-[160px]"
              />
```

- [ ] **Step 5: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors anywhere (this resolves the last two `height`-prop errors carried since Task 3).

- [ ] **Step 6: Manual verification**

Run dev server, open Analytics for an app with data (screens, declining features, DAU trend, feature reach, histogram).
At 1440px: pixel-identical to before.
At 768px and 375px: Screen Health (`StackedBarChart`) and Feature Reach (`ReachBarChart`) shrink to fit their container width with no horizontal scroll and no clipped text (verify via Task 3's viewBox fix); Top Declining renders as cards on mobile; DAU/Reach grid stacks to one column below 640px; Interaction Rate Distribution (`Histogram`) also fits without scroll.

- [ ] **Step 7: Commit**

```bash
git add portal/src/pages/Analytics.tsx
git commit -m "feat(portal): responsive Analytics page (ResponsiveTable, grids, chart heights)"
```

---

### Task 10: Modal responsiveness — `AppModal` and inline confirm modals

**Files:**
- Modify: `portal/src/components/AppModal.tsx`, `portal/src/pages/Settings.tsx`, `portal/src/pages/Account.tsx`, `portal/src/pages/Apps.tsx`

All four files share the same modal shell pattern: `fixed inset-0 bg-black/40 flex items-center justify-center z-50` wrapping `bg-white rounded-xl shadow-xl w-full max-w-md p-6`. On a 375px screen, `max-w-md` (448px) already collapses to `w-full` correctly since the outer flex container has no horizontal padding — but the modal touches the viewport edges with zero margin, and the inner content (e.g. the "Type X to confirm" flows) has no breathing room. Add small side margins that disappear at `sm:`.

- [ ] **Step 1: `AppModal.tsx`**

Old:
```tsx
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
```
New:
```tsx
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4 sm:px-0">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
```

- [ ] **Step 2: `Apps.tsx` — both modals in `DeleteModal`**

Old:
```tsx
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
          <h2 className="text-slate-900 font-bold mb-2" style={{ fontSize: 16 }}>
            Delete "{app.name}"?
```
New:
```tsx
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4 sm:px-0">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
          <h2 className="text-slate-900 font-bold mb-2" style={{ fontSize: 16 }}>
            Delete "{app.name}"?
```

Old:
```tsx
      {showFinal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>
              Are you absolutely sure?
```
New:
```tsx
      {showFinal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] px-4 sm:px-0">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>
              Are you absolutely sure?
```

- [ ] **Step 3: `Settings.tsx` — the "Are you absolutely sure?" modal in `RenameDeleteCard`**

Old:
```tsx
      {showFinal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>Are you absolutely sure?</h2>
```
New:
```tsx
      {showFinal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4 sm:px-0">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>Are you absolutely sure?</h2>
```

- [ ] **Step 4: `Account.tsx` — `FinalDeleteModal`**

Old:
```tsx
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>
          Are you absolutely sure?
        </h2>
```
New:
```tsx
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4 sm:px-0">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-slate-900 font-bold mb-3" style={{ fontSize: 16 }}>
          Are you absolutely sure?
        </h2>
```

- [ ] **Step 5: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors (these are pure className edits).

- [ ] **Step 6: Manual verification**

Run dev server. At 375px: open each modal (New App from Apps page and from the sidebar/drawer AppSwitcher; Delete App from Apps page and Settings danger zone with both confirm steps; Delete Account from Account page) — each modal now has ~16px breathing room from the viewport edges instead of touching them, all text/buttons fit without wrapping oddly, no horizontal scroll. At 1440px: pixel-identical to before (`sm:px-0` removes the margin).

- [ ] **Step 7: Commit**

```bash
git add portal/src/components/AppModal.tsx portal/src/pages/Settings.tsx portal/src/pages/Account.tsx portal/src/pages/Apps.tsx
git commit -m "feat(portal): full-bleed-safe modals on mobile (side margins under 640px)"
```

---

### Task 11: Apps page grid fix + Settings/Account minor spot-fixes

**Files:**
- Modify: `portal/src/pages/Apps.tsx`, `portal/src/pages/Settings.tsx`

The `Apps.tsx` app-card grid uses `gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))'`. On a 375px phone, the portal's `main` padding is `p-4` (16px each side, from Task 4), leaving 343px of content width — less than the 340px minimum column, but Tailwind's `repeat(auto-fill, minmax(340px,1fr))` combined with a 343px container is borderline and, combined with any inner card padding/border, reliably overflows. Convert to explicit responsive column counts.

- [ ] **Step 1: `Apps.tsx` — responsive card grid**

Old:
```tsx
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
```
New:
```tsx
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(340px,1fr))]">
```

- [ ] **Step 2: `Settings.tsx` — wrap the `NumberInput` row so long labels never force a horizontal squeeze**

Old:
```tsx
function NumberInput({ label, description, value, onChange, min = 1, max = 365 }: {
  label: string; description: string; value: number
  onChange: (v: number) => void; min?: number; max?: number
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1 min-w-0">
```
New:
```tsx
function NumberInput({ label, description, value, onChange, min = 1, max = 365 }: {
  label: string; description: string; value: number
  onChange: (v: number) => void; min?: number; max?: number
}) {
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
      <div className="flex-1 min-w-[180px]">
```

- [ ] **Step 3: `Settings.tsx` — `RenameDeleteCard`'s rename form stacks on very narrow screens**

Old:
```tsx
        <form onSubmit={handleRename} className="flex gap-2 mb-6">
```
New:
```tsx
        <form onSubmit={handleRename} className="flex flex-col sm:flex-row gap-2 mb-6">
```

- [ ] **Step 4: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 5: Manual verification**

Run dev server. Apps page at 375px: single-column card list, no horizontal scroll; at 768px: two columns; at 1440px: `auto-fill` behavior unchanged from before.
Settings page at 375px: threshold rows wrap the label above the input if needed rather than squeezing; rename form shows input full-width with the "Rename App" button below it on its own row; at 1440px both look identical to before.

- [ ] **Step 6: Commit**

```bash
git add portal/src/pages/Apps.tsx portal/src/pages/Settings.tsx
git commit -m "feat(portal): fix Apps grid overflow at phone widths, Settings row wrapping"
```

---

### Task 12: Login page fixed-width overflow fix

**Files:**
- Modify: `portal/src/pages/Login.tsx`

This is a genuine existing bug, not just a nice-to-have: the outer wrapper and the card both use `style={{ width: 400 }}` with no responsive fallback, which overflows horizontally on any viewport narrower than ~432px (400px card + no margin).

- [ ] **Step 1: Replace the fixed widths with responsive classes**

Old:
```tsx
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans">
      <div style={{ width: 400 }}>
        <a href="/" className="flex items-center gap-1.5 text-slate-400 hover:text-slate-700 no-underline mb-4 transition-colors" style={{ fontSize: 13 }}>
          <span>←</span> Back to home
        </a>
      <div
        className="bg-white border border-slate-200 shadow-md"
        style={{ width: 400, padding: 32, borderRadius: 14 }}
      >
```
New:
```tsx
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans px-4">
      <div className="w-full" style={{ maxWidth: 400 }}>
        <a href="/" className="flex items-center gap-1.5 text-slate-400 hover:text-slate-700 no-underline mb-4 transition-colors" style={{ fontSize: 13 }}>
          <span>←</span> Back to home
        </a>
      <div
        className="bg-white border border-slate-200 shadow-md w-full"
        style={{ padding: 24, borderRadius: 14 }}
      >
```

- [ ] **Step 2: Restore the desktop padding at `sm:` and up**

Change the card's `className` again to add a responsive padding override (Tailwind classes win over the `padding: 24` inline style only if we move padding fully into classes — do that instead of mixing):

Old (from Step 1):
```tsx
      <div
        className="bg-white border border-slate-200 shadow-md w-full"
        style={{ padding: 24, borderRadius: 14 }}
      >
```
New:
```tsx
      <div
        className="bg-white border border-slate-200 shadow-md w-full p-6 sm:p-8"
        style={{ borderRadius: 14 }}
      >
```

- [ ] **Step 3: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 4: Manual verification**

Run dev server, open `/login` at 375px: card fits within the viewport with visible side margins (from the outer `px-4`), no horizontal scroll, form inputs stretch full width (unchanged flex-column stretch behavior), tab switcher and submit button unaffected.
At 1440px: card is 400px wide centered, padding restored to `32px`-equivalent (`sm:p-8` = 32px), matching the original design.

- [ ] **Step 5: Commit**

```bash
git add portal/src/pages/Login.tsx
git commit -m "fix(portal): remove fixed 400px width causing horizontal overflow on phones"
```

---

### Task 13: Landing page responsive layout

**Files:**
- Modify: `portal/src/pages/Landing.tsx`

- [ ] **Step 1: Responsive header padding and nav wrap safety**

Old:
```tsx
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200" style={{ height: 56 }}>
        <div className="flex items-center justify-between h-full" style={{ padding: '0 32px' }}>
```
New:
```tsx
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200" style={{ height: 56 }}>
        <div className="flex items-center justify-between h-full px-4 sm:px-6 lg:px-8">
```

Old:
```tsx
          <div className="flex items-center gap-3">
            <a href="/docs" className="text-slate-600 font-medium hover:text-slate-900 transition-colors no-underline" style={{ fontSize: 13 }}>
              Docs
            </a>
```
New:
```tsx
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            <a href="/docs" className="text-slate-600 font-medium hover:text-slate-900 transition-colors no-underline" style={{ fontSize: 13 }}>
              Docs
            </a>
```

- [ ] **Step 2: Responsive hero padding and heading size**

Old:
```tsx
      <div style={{ background: 'linear-gradient(135deg, #F8FAFF 0%, #EEF2FF 100%)', padding: '80px 24px 72px' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center' }}>
          <div className="inline-flex items-center bg-indigo-50 text-indigo-600 font-semibold rounded-full px-3 py-1 mb-5" style={{ fontSize: 12 }}>
            Android SDK
          </div>
          <h1 className="text-slate-900 font-extrabold mb-5" style={{ fontSize: 44, lineHeight: 1.13, letterSpacing: '-1px' }}>
            Stop shipping features<br />nobody uses
          </h1>
```
New:
```tsx
      <div className="px-4 sm:px-6 py-14 sm:py-16 lg:pt-20 lg:pb-[72px]" style={{ background: 'linear-gradient(135deg, #F8FAFF 0%, #EEF2FF 100%)' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center' }}>
          <div className="inline-flex items-center bg-indigo-50 text-indigo-600 font-semibold rounded-full px-3 py-1 mb-5" style={{ fontSize: 12 }}>
            Android SDK
          </div>
          <h1 className="text-slate-900 font-extrabold mb-5 text-[32px] sm:text-[38px] lg:text-[44px] leading-[1.18] sm:leading-[1.15] lg:leading-[1.13]" style={{ letterSpacing: '-1px' }}>
            Stop shipping features<br />nobody uses
          </h1>
```

- [ ] **Step 3: Responsive "How it works" and "Best-fit apps" grids**

Old (appears twice, once per grid):
```tsx
          <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
```
New:
```tsx
          <div className="grid gap-6 grid-cols-1 sm:grid-cols-3">
```

Old:
```tsx
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
```
New:
```tsx
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
```

- [ ] **Step 4: Responsive padding on the "Best-fit apps" section (extra bottom clearance for the stacked mobile footer, see Step 5)**

Old:
```tsx
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '64px 24px 100px' }}>
```
New:
```tsx
      <div className="px-4 sm:px-6 pt-12 sm:pt-16 pb-32 sm:pb-28 lg:pb-[100px]" style={{ maxWidth: 960, margin: '0 auto' }}>
```

- [ ] **Step 5: Footer stacks vertically on mobile**

Old:
```tsx
      <footer className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-100 bg-slate-50/95 backdrop-blur-sm" style={{ padding: '12px 32px' }}>
        <div className="flex items-center justify-between" style={{ fontSize: 12 }}>
```
New:
```tsx
      <footer className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-100 bg-slate-50/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between" style={{ fontSize: 12 }}>
```

- [ ] **Step 6: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 7: Manual verification**

Run dev server, open `/` (logged out and logged in — check both nav variants).
At 375px: header nav items don't overflow (wrap if needed), hero heading is smaller and readable without awkward line breaks, "How it works" and category cards stack to one column, footer text stacks onto two lines without overlapping the category cards above it (scroll to bottom to confirm), no horizontal scroll anywhere.
At 1440px: pixel-identical to before.

- [ ] **Step 8: Commit**

```bash
git add portal/src/pages/Landing.tsx
git commit -m "feat(portal): responsive Landing page (header, hero, grids, footer)"
```

---

### Task 14: LandingDocs page responsive layout

**Files:**
- Modify: `portal/src/pages/LandingDocs.tsx`

- [ ] **Step 1: Responsive header padding (same pattern as Landing/PrivacyPolicy)**

Old:
```tsx
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200" style={{ height: 56 }}>
        <div className="flex items-center justify-between h-full" style={{ padding: '0 32px' }}>
```
New:
```tsx
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200" style={{ height: 56 }}>
        <div className="flex items-center justify-between h-full px-4 sm:px-6 lg:px-8">
```

- [ ] **Step 2: Stop wasting horizontal space on tablet/mobile — the `paddingLeft: 200` / `paddingRight: 60` on the content column only make sense once the fixed TOC (`hidden lg:block`) is actually visible at `lg:`**

Old:
```tsx
      <div style={{ padding: '32px 0 80px 0' }}>
        <div style={{ display: 'flex', gap: 0 }}>

          {/* Spacer — matches fixed sidebar left + width + gap to content */}
          <div className="hidden lg:block flex-shrink-0" style={{ width: 340 }} />

          {/* Fixed TOC sidebar — left-border accent pattern */}
          <aside
            className="hidden lg:block"
            style={{
              position: 'fixed',
              top: 96,
              left: 60,
              width: 250,
              height: 'calc(100vh - 96px - 160px)',
              overflowY: 'auto',
              zIndex: 10,
              borderLeft: '2px solid #E2E8F0',
              paddingLeft: 0,
            }}
          >
```
New:
```tsx
      <div className="pt-6 sm:pt-8 pb-20">
        <div style={{ display: 'flex', gap: 0 }}>

          {/* Spacer — matches fixed sidebar left + width + gap to content */}
          <div className="hidden lg:block flex-shrink-0" style={{ width: 340 }} />

          {/* Fixed TOC sidebar — left-border accent pattern */}
          <aside
            className="hidden lg:block"
            style={{
              position: 'fixed',
              top: 96,
              left: 60,
              width: 250,
              height: 'calc(100vh - 96px - 160px)',
              overflowY: 'auto',
              zIndex: 10,
              borderLeft: '2px solid #E2E8F0',
              paddingLeft: 0,
            }}
          >
```

Old:
```tsx
          {/* Content — left-anchored with padding for breathing room */}
          <div style={{ flex: 1, minWidth: 0, paddingRight: 60, paddingLeft: 200 }}>
          <div style={{ width: '100%', maxWidth: 860 }}>
```
New:
```tsx
          {/* Content — left-anchored with padding for breathing room */}
          <div className="flex-1 min-w-0 px-4 sm:px-6 lg:pr-[60px] lg:pl-[200px]">
          <div style={{ width: '100%', maxWidth: 860 }}>
```

- [ ] **Step 3: Let the API reference table scroll horizontally instead of forcing card-collapse — it's a technical reference table, matching the spec's carve-out for code-like content**

Old:
```tsx
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full" style={{ borderCollapse: 'collapse' }}>
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      {['Method', 'Path', 'Auth', 'Description'].map(h => (
```
New:
```tsx
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full" style={{ borderCollapse: 'collapse', minWidth: 640 }}>
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      {['Method', 'Path', 'Auth', 'Description'].map(h => (
```

- [ ] **Step 4: Responsive footer (same pattern as Landing)**

Old:
```tsx
      <footer className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-100 bg-slate-50/95 backdrop-blur-sm" style={{ padding: '12px 32px' }}>
        <div className="flex items-center justify-between" style={{ fontSize: 12 }}>
```
New:
```tsx
      <footer className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-100 bg-slate-50/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between" style={{ fontSize: 12 }}>
```

- [ ] **Step 5: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 6: Manual verification**

Run dev server, open `/docs`.
At 1440px (≥1024px = `lg:`): pixel-identical to before — fixed TOC visible, content offset by 200px/60px exactly as it was.
At 768px and 375px: TOC hidden (unchanged prior behavior), content now uses the full width with sensible `px-4`/`px-6` side padding instead of wasted 260px of dead space; every prose section (Overview, Getting Started, SDK Integration code blocks, How It Works, Analytics) reflows without horizontal scroll; the API Reference table scrolls horizontally within its card (confirm you can swipe/scroll it sideways) without the page itself scrolling horizontally; `<Pre>` code blocks (`overflow-x-auto`, unchanged) still scroll horizontally as before.

- [ ] **Step 7: Commit**

```bash
git add portal/src/pages/LandingDocs.tsx
git commit -m "feat(portal): responsive LandingDocs page (content padding, API table scroll, footer)"
```

---

### Task 15: PrivacyPolicy page responsive layout

**Files:**
- Modify: `portal/src/pages/PrivacyPolicy.tsx`

- [ ] **Step 1: Responsive header padding**

Old:
```tsx
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200" style={{ height: 56 }}>
        <div className="flex items-center justify-between h-full" style={{ padding: '0 32px' }}>
```
New:
```tsx
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200" style={{ height: 56 }}>
        <div className="flex items-center justify-between h-full px-4 sm:px-6 lg:px-8">
```

- [ ] **Step 2: Responsive content padding**

Old:
```tsx
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '48px 24px 100px' }}>
```
New:
```tsx
      <div className="px-4 sm:px-6 pt-10 sm:pt-12 pb-24 lg:pb-[100px]" style={{ maxWidth: 720, margin: '0 auto' }}>
```

- [ ] **Step 3: Both data tables scroll horizontally instead of overflowing on mobile**

Old (first occurrence — "What data we collect"):
```tsx
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-4">
            <table className="w-full" style={{ borderCollapse: 'collapse' }}>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  {['Data', 'Description'].map(h => (
```
New:
```tsx
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto mb-4">
            <table className="w-full" style={{ borderCollapse: 'collapse', minWidth: 480 }}>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  {['Data', 'Description'].map(h => (
```

Old (second occurrence — "Who we share data with"):
```tsx
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full" style={{ borderCollapse: 'collapse' }}>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  {['Provider', 'Purpose', 'DPA'].map(h => (
```
New:
```tsx
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full" style={{ borderCollapse: 'collapse', minWidth: 480 }}>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  {['Provider', 'Purpose', 'DPA'].map(h => (
```

- [ ] **Step 4: Responsive footer**

Old:
```tsx
      <footer className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-100 bg-slate-50/95 backdrop-blur-sm" style={{ padding: '12px 32px' }}>
        <div className="flex items-center justify-between" style={{ fontSize: 12 }}>
```
New:
```tsx
      <footer className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-100 bg-slate-50/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between" style={{ fontSize: 12 }}>
```

- [ ] **Step 5: Type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 6: Manual verification**

Run dev server, open `/privacy`.
At 375px: prose sections reflow with visible side margins, both data tables scroll horizontally within their card border (page itself does not scroll horizontally), footer stacks to two lines without overlapping content above.
At 1440px: pixel-identical to before.

- [ ] **Step 7: Commit**

```bash
git add portal/src/pages/PrivacyPolicy.tsx
git commit -m "feat(portal): responsive PrivacyPolicy page (padding, table scroll, footer)"
```

---

### Task 16: Final full-portal verification pass

**Files:** none (verification only)

- [ ] **Step 1: Full type-check**

Run: `cd portal && npx tsc -b --noEmit`
Expected: zero errors across the whole project.

- [ ] **Step 2: Production build**

Run: `cd portal && npm run build`
Expected: build succeeds with no errors.

- [ ] **Step 3: Full manual sweep at 375px / 768px / 1440px**

Run: `cd portal && npm run dev`. For every route in `App.tsx` — `/`, `/docs`, `/login`, `/privacy`, `/apps`, `/account`, and (with a logged-in app) `/apps/:id/dashboard`, `/features`, `/features/:id`, `/transitions`, `/analytics`, `/settings` — confirm at all three widths per the spec's testing checklist:
- No horizontal scroll (except the intentionally-scrollable API reference / privacy tables and `<pre>` code blocks).
- No overlapping or clipped text.
- Drawer open/close (mobile) and icon-rail hover tooltips (tablet) work correctly.
- Tap targets on primary controls (hamburger, drawer nav items, pagination, filter pills, primary form buttons, modal buttons) are visibly ≥44px in dev tools' box model.

- [ ] **Step 4: No commit for this task** — it's verification-only. If any check fails, fix it as an amendment to the relevant task above (not a new ad hoc task) and re-run this checklist.

---

## Self-Review Notes

- **Spec coverage:** Breakpoints (Global Constraints) · Navigation shell icon-rail/drawer/topbar/main-padding (Task 4) · `ResponsiveTable` primitive + `FeatureTable`/`DeadFeaturesList` (Tasks 1–2) · Stat grids (Task 5) · Charts responsiveness, including the spec's incorrect assumption about SVG charts, corrected (Task 3) · Modals (Task 10) · Every page in the page-by-page scope table (Tasks 5–15) · Small shared components — `FilterPills` tap targets folded into Tasks 6–7, `StateBadge`/`InsightsCard` reviewed and found to need no changes (already wrap/flow correctly) · Testing/verification checklist (Task 16, and embedded per-task) · Out-of-scope items (SDK/server/demo-app, new mobile features, visual redesign) — untouched by this plan, consistent with spec.
- **Deviations from the literal spec, both intentional and justified above:** (1) `ResponsiveTable` used for Dashboard/Transitions/Analytics tables too, not just `FeatureTable`/`DeadFeaturesList` — required for "full feature parity, no horizontal scroll" on those pages, which the spec's own page-by-page table lists under "ResponsiveTable" treatment. (2) Chart components section corrected — `Histogram`/`ReachBarChart`/`StackedBarChart` needed real code changes, not just "already responsive" as the spec assumed. (3) `Login.tsx`'s fixed 400px width is fixed as a pre-existing overflow bug, since it directly blocks the spec's "no horizontal scroll" requirement.
- **Type consistency:** `ResponsiveTableColumn<T>`/`ResponsiveTable<T>` signature defined once in Task 1, used identically (same generic shape) in Tasks 2, 5, 7, 9. `LineChart`'s `heightClassName` prop introduced in Task 3, and every call site (`TimelineChart`, `Dashboard`, `Analytics`) is updated in the task that touches it, with Task 3 explicitly calling out the two call sites it does not yet fix and confirming they're closed out by Tasks 5 and 9.
