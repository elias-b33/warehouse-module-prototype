// Parsing helpers for numeric form fields typed by Swedish users.
// Accepts both decimal comma and point, and spaces as thousand separators
// ("1 234,5", "2.5", "−3"). Used with <input type="text" inputMode="decimal">
// because <input type="number"> silently drops "2,5" in several browsers.

export interface DecimalRule {
  /** Field name used in messages, e.g. "Antal". */
  label: string
  required?: boolean
  min?: number
  /** When true, `min` itself is not allowed (value must be greater than min). */
  minExclusive?: boolean
  max?: number
  integer?: boolean
}

export type DecimalResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string }

const NUMBER_PATTERN = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/

export function normalizeDecimalText(raw: string): string {
  return raw
    .trim()
    .replace(/[\s  ]/g, '')
    .replace(/−/g, '-')
}

/** Returns the parsed number, or null for empty / unparseable input. */
export function parseDecimal(raw: string): number | null {
  const text = normalizeDecimalText(raw)
  if (!text || !NUMBER_PATTERN.test(text)) return null
  const value = Number(text.replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

const svNumber = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2 })

/** Validates a decimal field and returns a Swedish, human error message. */
export function validateDecimal(raw: string, rule: DecimalRule): DecimalResult {
  const text = normalizeDecimalText(raw)
  if (!text) {
    return rule.required
      ? { ok: false, error: `${rule.label} måste fyllas i.` }
      : { ok: true, value: null }
  }
  const value = parseDecimal(text)
  if (value === null) {
    return {
      ok: false,
      error: `${rule.label} måste vara ett tal, t.ex. 12 eller 2,5.`,
    }
  }
  if (rule.integer && !Number.isInteger(value)) {
    return { ok: false, error: `${rule.label} måste vara ett heltal.` }
  }
  if (rule.min !== undefined) {
    if (rule.minExclusive && value <= rule.min) {
      return {
        ok: false,
        error:
          rule.min === 0
            ? `${rule.label} måste vara större än 0.`
            : `${rule.label} måste vara större än ${svNumber.format(rule.min)}.`,
      }
    }
    if (!rule.minExclusive && value < rule.min) {
      return {
        ok: false,
        error:
          rule.min === 0
            ? `${rule.label} kan inte vara negativ.`
            : `${rule.label} måste vara minst ${svNumber.format(rule.min)}.`,
      }
    }
  }
  if (rule.max !== undefined && value > rule.max) {
    return {
      ok: false,
      error: `${rule.label} får vara högst ${svNumber.format(rule.max)}.`,
    }
  }
  return { ok: true, value }
}

/** Formats a number for an editable text field (Swedish decimal comma, no grouping). */
export function toDecimalInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  return String(Math.round(value * 100) / 100).replace('.', ',')
}
