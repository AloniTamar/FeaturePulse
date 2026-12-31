import { REASONS, type Reason } from '../reasons'

/** Older history entries still hold states that no longer exist, such as DEAD. Those show as they are. */
export default function StateBadge({ state }: { state: string }) {
  const reason = REASONS[state as Reason]
  return (
    <span
      className={`inline-flex items-center rounded-full font-bold whitespace-nowrap ${reason?.badge ?? 'bg-slate-50 text-slate-400'}`}
      style={{ fontSize: 11, padding: '2px 9px' }}
      title={reason?.meaning}
    >
      {reason?.label ?? state}
    </span>
  )
}
