import { Line } from 'react-chartjs-2'
import type { ChartOptions } from 'chart.js'
import { COLORS } from '../design-tokens'
import type { TimelineRow } from '../api/client'

const font = { family: 'Inter', size: 11 }
const options: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { intersect: false, mode: 'index' },
  plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 10, boxHeight: 10, font, color: '#64748B' } } },
  scales: {
    x: { grid: { display: false }, ticks: { color: '#94A3B8', font, maxTicksLimit: 8, maxRotation: 0 } },
    y: { min: 0, grid: { color: '#F1F5F9' }, ticks: { color: '#94A3B8', font, maxTicksLimit: 5, precision: 0 } },
  },
}

/** How many people saw the feature each day, and how many used it. */
export default function TimelineChart({ data }: { data: TimelineRow[] }) {
  const line = (label: string, values: number[], color: string) => ({
    label, data: values, borderColor: color, backgroundColor: color, borderWidth: 2,
    // A line needs two points, so a single day would otherwise be invisible
    pointRadius: values.length === 1 ? 4 : 0,
    pointHoverRadius: 5,
  })
  return (
    <div className="h-[180px] sm:h-[220px]">
      <Line
        options={options}
        data={{
          labels: data.map(r => new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })),
          datasets: [
            line('Saw it', data.map(r => r.uniqueViewers), COLORS.slate400),
            line('Used it', data.map(r => r.uniqueUsers), COLORS.indigo),
          ],
        }}
      />
    </div>
  )
}
