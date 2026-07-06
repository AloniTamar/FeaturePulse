import { Line } from 'react-chartjs-2'
import type { ChartOptions } from 'chart.js'
import { COLORS } from '../design-tokens'

interface Props {
  labels: string[]
  data: number[]
  color?: string
  heightClassName?: string
  /** Appended to axis ticks and the tooltip value, e.g. '%' or '' for a raw count. */
  unit?: string
  /** Trailing label in the tooltip, e.g. 'interaction rate' or 'daily active users'. */
  tooltipLabel?: string
}

function buildOptions(unit: string, tooltipLabel: string): ChartOptions<'line'> {
  const decimals = unit === '%' ? 1 : 0
  return {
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
          label: (ctx) => `  ${(ctx.parsed.y ?? 0).toFixed(decimals)}${unit} ${tooltipLabel}`,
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
          callback: (v) => `${v}${unit}`,
          maxTicksLimit: 5,
        },
        min: 0,
      },
    },
  }
}

export default function LineChart({
  labels,
  data,
  color = COLORS.indigo,
  heightClassName = 'h-[196px]',
  unit = '%',
  tooltipLabel = 'interaction rate',
}: Props) {
  const options = buildOptions(unit, tooltipLabel)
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
      <Line data={chartData} options={options} />
    </div>
  )
}
