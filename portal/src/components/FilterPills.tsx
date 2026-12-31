import { REASONS } from '../reasons'

const OPTIONS = [['', 'All'], ...Object.entries(REASONS).map(([value, { label }]) => [value, label])]

interface Props {
  value: string
  onChange: (v: string) => void
}

export default function FilterPills({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {OPTIONS.map(([option, label]) => (
        <button
          key={option}
          onClick={() => onChange(value === option ? '' : option)}
          aria-pressed={value === option}
          className={`rounded-full font-semibold border transition-colors flex items-center justify-center min-h-[44px] sm:min-h-0 px-3 sm:py-1 ${
            value === option
              ? 'bg-slate-700 text-white border-transparent'
              : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
          }`}
          style={{ fontSize: 12 }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
