export type Reason = 'not_enough_data' | 'in_use' | 'not_reached' | 'seen_ignored' | 'abandoned' | 'essential'

export const REASONS: Record<Reason, { label: string; meaning: string; badge: string }> = {
  seen_ignored:    { label: 'Seen but ignored', meaning: 'People see it and do not use it.',                       badge: 'bg-red-100 text-red-700' },
  not_reached:     { label: 'Not reached',      meaning: 'Almost nobody gets to it.',                              badge: 'bg-orange-100 text-orange-700' },
  abandoned:       { label: 'Abandoned',        meaning: 'People used it and stopped, but still use the app.',     badge: 'bg-yellow-100 text-yellow-700' },
  in_use:          { label: 'In use',           meaning: 'Enough of the people who see it use it.',                badge: 'bg-green-100 text-green-700' },
  essential:       { label: 'Essential',        meaning: 'Rarely used, but your team marked it as one to keep.',   badge: 'bg-indigo-100 text-indigo-700' },
  not_enough_data: { label: 'Not enough data',  meaning: 'Too early, or too few people, to say anything.',         badge: 'bg-slate-100 text-slate-600' },
}
