/** Shared button styles for the picklist workflow (one primary action per context). */
const base =
  'inline-flex items-center justify-center gap-1.5 rounded-[5px] text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50'

export const btnPrimary = `${base} h-9 bg-[#134E4A] px-3.5 text-white hover:bg-[#0F3F3C]`

export const btnSecondary = `${base} h-9 border border-[#CFD5D2] bg-white px-3 text-[#1F2937] hover:bg-[#F3F4F2]`

export const btnGhost = `${base} h-9 px-2.5 text-[#134E4A] hover:bg-[#134E4A]/[0.07]`

export const btnDanger = `${base} h-9 bg-[#B91C1C] px-3.5 text-white hover:bg-[#991B1B]`

export const btnSmallPrimary = `${base} h-8 bg-[#134E4A] px-3 text-white hover:bg-[#0F3F3C]`

/** Small primary button whose label may wrap on narrow screens (long article names). */
export const btnSmallPrimaryWrap = `${base} min-h-8 bg-[#134E4A] px-3 py-1.5 text-white hover:bg-[#0F3F3C]`

export const btnSmallSecondary = `${base} h-8 border border-[#CFD5D2] bg-white px-2.5 text-[#374151] hover:bg-[#F3F4F2]`

export const inputBase =
  'rounded-[5px] border border-[#CFD5D2] bg-white text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#134E4A] focus:ring-2 focus:ring-[#134E4A]/20 focus:outline-none'

export const focusRing =
  'focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none'
