/** Shared look of the merchants registry: one colour per status (antd Tag colours + tile dots). */
export const MERCHANT_STATUS_COLORS = {
  prospect: 'default',
  contacted: 'blue',
  awaiting_docs: 'gold',
  joined: 'green',
  rejected: 'red',
  paused: 'purple',
}

export const MERCHANT_STATUS_ACCENTS = {
  prospect: 'bg-slate-400',
  contacted: 'bg-sky-500',
  awaiting_docs: 'bg-amber-500',
  joined: 'bg-emerald-500',
  rejected: 'bg-rose-500',
  paused: 'bg-violet-500',
}
