// Shared class builders for buttons, fields and tabs. One place for the
// Byggritning control style: black primary action, thin grey frames, 2px corners,
// visible focus, >= 32px click targets.

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'ghostNeutral'
  | 'danger'
  | 'dangerGhost'

export const focusRing =
  'focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-1 focus-visible:outline-none'

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-hover',
  secondary: 'border border-line-strong bg-white text-ink hover:bg-paper-3',
  ghost: 'text-ink hover:bg-paper-3',
  ghostNeutral: 'text-ink-2 hover:bg-paper-3 hover:text-ink',
  danger: 'bg-danger text-white hover:bg-danger-strong',
  dangerGhost: 'text-danger hover:bg-danger-soft',
}

const buttonBase = `inline-flex shrink-0 items-center justify-center rounded-xs font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`

export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: 'sm' | 'md' = 'md',
): string {
  const sizing = size === 'sm' ? 'h-8 gap-1 px-2.5 text-xs' : 'h-8 gap-1.5 px-3.5 text-xs'
  return `${buttonBase} ${sizing} ${variantClasses[variant]}`
}

export function iconButtonClass(variant: ButtonVariant = 'ghost'): string {
  return `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xs transition-colors disabled:opacity-50 ${
    variant === 'ghost' ? 'text-ink-3 hover:bg-paper-3 hover:text-ink' : variantClasses[variant]
  } ${focusRing}`
}

// Named presets used by the picklist workflow (36px for the main step actions).
export const btnPrimary = `${buttonBase} h-9 gap-1.5 px-3.5 text-xs ${variantClasses.primary}`
export const btnSecondary = `${buttonBase} h-9 gap-1.5 px-3 text-xs ${variantClasses.secondary}`
export const btnGhost = `${buttonBase} h-9 gap-1.5 px-2.5 text-xs ${variantClasses.ghost}`
export const btnDanger = `${buttonBase} h-9 gap-1.5 px-3.5 text-xs ${variantClasses.danger}`
export const btnSmallPrimary = `${buttonBase} h-8 gap-1.5 px-3 text-xs ${variantClasses.primary}`
/** Small primary button whose label may wrap on narrow screens (long article names). */
export const btnSmallPrimaryWrap = `inline-flex min-h-8 items-center justify-center gap-1.5 rounded-xs px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${variantClasses.primary}`
export const btnSmallSecondary = `${buttonBase} h-8 gap-1.5 px-2.5 text-xs border border-line-strong bg-white text-ink-2 hover:bg-paper-3`

export const inputBase =
  'rounded-xs border border-line-strong bg-white text-xs text-ink placeholder:text-ink-4 focus:border-ink focus:ring-2 focus:ring-ink/20 focus:outline-none'

export function inputClass(hasError = false, extra = ''): string {
  return `mt-1 block w-full rounded-xs border bg-white px-2.5 py-2 text-xs text-ink placeholder:text-ink-4 focus:outline-none focus-visible:ring-2 ${
    hasError
      ? 'border-danger focus:border-danger focus-visible:ring-danger/25'
      : 'border-line-strong focus:border-ink focus-visible:ring-ink/30'
  } ${extra}`
}

/** aria-describedby value matching the ids rendered by <Field>. */
export function describedBy(
  id: string,
  hint?: unknown,
  error?: string | null,
): string | undefined {
  if (error) return `${id}-error`
  if (hint) return `${id}-hint`
  return undefined
}

export const selectFilterClass = `h-8 rounded-xs border border-line-strong bg-white px-2.5 text-xs font-medium text-ink-2 focus:border-ink ${focusRing}`

/** Page tabs: the current tab gets an ink rule and the highlighter. */
export const tabClass = (active: boolean) =>
  `inline-flex min-h-10 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs whitespace-nowrap transition-colors ${focusRing} ${
    active
      ? 'border-ink bg-marker-soft font-semibold text-ink'
      : 'border-transparent font-medium text-ink-3 hover:text-ink'
  }`
