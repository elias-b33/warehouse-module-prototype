/**
 * Status tones shared by every status tag. Tags read like stamps on a delivery
 * note: a thin frame in the status colour. Only states that stop the work are filled.
 */
export const TONE = {
  strong: 'border-ink bg-paper text-ink',
  neutral: 'border-line-strong bg-paper text-ink-2',
  muted: 'border-line bg-paper text-ink-4',
  ok: 'border-ok/60 bg-paper text-ok',
  warn: 'border-warn/60 bg-paper text-warn',
  info: 'border-info/50 bg-paper text-info',
  stop: 'border-danger bg-danger font-semibold text-white',
} as const

export type ToneName = keyof typeof TONE

/** Base classes for a status tag; combine with one TONE entry. */
export const TAG_BASE =
  'inline-flex shrink-0 items-center rounded-xs border px-1.5 py-px text-xs font-medium whitespace-nowrap'
