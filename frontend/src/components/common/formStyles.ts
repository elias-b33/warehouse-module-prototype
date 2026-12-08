// Shared Tailwind class builders for buttons and inputs on the logistics pages.
// Keeps the existing visual language (petrol #134E4A, 4–5px radii) while
// guaranteeing visible focus rings and >= 32px click targets.

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'ghostNeutral'
  | 'danger'
  | 'dangerGhost'

const focusRing =
  'focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:ring-offset-1 focus-visible:outline-none'

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-[#134E4A] text-white hover:bg-[#0F3F3C]',
  secondary:
    'border border-[#CFD5D2] bg-white text-[#1F2937] hover:bg-[#F3F4F2]',
  ghost: 'text-[#134E4A] hover:bg-[#134E4A]/[0.07]',
  ghostNeutral: 'text-[#374151] hover:bg-[#F3F4F2] hover:text-[#111827]',
  danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
  dangerGhost: 'text-[#B91C1C] hover:bg-[#FEF2F2]',
}

export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: 'sm' | 'md' = 'md',
): string {
  const sizing =
    size === 'sm'
      ? 'h-8 gap-1 rounded-[4px] px-2.5 text-[11.5px]'
      : 'h-8 gap-1.5 rounded-[5px] px-3.5 text-xs'
  return `inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${sizing} ${variantClasses[variant]} ${focusRing}`
}

export function iconButtonClass(variant: ButtonVariant = 'ghost'): string {
  return `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] transition-colors disabled:opacity-50 ${
    variant === 'ghost'
      ? 'text-[#4B5563] hover:bg-[#F3F4F2] hover:text-[#111827]'
      : variantClasses[variant]
  } ${focusRing}`
}

export function inputClass(hasError = false, extra = ''): string {
  return `mt-1 block w-full rounded-[5px] border bg-white px-2.5 py-2 text-xs text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus-visible:ring-2 ${
    hasError
      ? 'border-[#B91C1C] focus:border-[#B91C1C] focus-visible:ring-[#B91C1C]/25'
      : 'border-[#CFD5D2] focus:border-[#134E4A] focus-visible:ring-[#134E4A]/30'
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

export const selectFilterClass = `h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] ${focusRing}`

export const tabClass = (active: boolean) =>
  `inline-flex min-h-10 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs whitespace-nowrap transition-colors ${focusRing} ${
    active
      ? 'border-[#134E4A] font-semibold text-[#0F3F3C]'
      : 'border-transparent font-medium text-[#4B5563] hover:text-[#111827]'
  }`
