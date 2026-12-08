/** Shared button styles for the picklist workflow (one primary action per context). */
const base =
  'inline-flex items-center justify-center gap-1.5 rounded-xs text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50'

export const btnPrimary = `${base} h-9 bg-brand px-3.5 text-white hover:bg-brand-hover`

export const btnSecondary = `${base} h-9 border border-line-strong bg-white px-3 text-ink hover:bg-paper-3`

export const btnGhost = `${base} h-9 px-2.5 text-ink hover:bg-paper-3`

export const btnDanger = `${base} h-9 bg-danger px-3.5 text-white hover:bg-danger-strong`

export const btnSmallPrimary = `${base} h-8 bg-brand px-3 text-white hover:bg-brand-hover`

/** Small primary button whose label may wrap on narrow screens (long article names). */
export const btnSmallPrimaryWrap = `${base} min-h-8 bg-brand px-3 py-1.5 text-white hover:bg-brand-hover`

export const btnSmallSecondary = `${base} h-8 border border-line-strong bg-white px-2.5 text-ink-2 hover:bg-paper-3`

export const inputBase =
  'rounded-xs border border-line-strong bg-white text-xs text-ink placeholder:text-ink-4 focus:border-ink focus:ring-2 focus:ring-ink/20 focus:outline-none'

export const focusRing =
  'focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:outline-none'
