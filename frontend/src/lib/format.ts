import { ApiError } from './api'
import type {
  AccessoryRuleType,
  AiReviewStatus,
  ArticleEnvironmentClass,
  EnvironmentType,
  FindingCategory,
  FindingResolutionStatus,
  FindingSeverity,
  IntegrationSyncStatus,
  KmaCategory,
  KmaCheckStatus,
  KmaStatus,
  PicklistStatus,
  ProjectStatus,
  StockMovementType,
  TransportStatus,
} from '../types/api'

export interface OperatorProfile {
  name: string
  role: string
  initials: string
}

export const OPERATOR_PROFILES: OperatorProfile[] = [
  { name: 'Johan Lindqvist', role: 'Platschef / Projektledare', initials: 'JL' },
  { name: 'Marcus Ek', role: 'Lageransvarig', initials: 'ME' },
  { name: 'Anna Bergström', role: 'KMA-samordnare', initials: 'AB' },
]

const sekFormatter = new Intl.NumberFormat('sv-SE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const decimalFormatter = new Intl.NumberFormat('sv-SE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const oneDecimalFormatter = new Intl.NumberFormat('sv-SE', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/**
 * All dates and times are shown in Swedish time, whatever time zone the browser is in:
 * the work happens on Swedish sites, and a delivery date stored as 06:00 UTC must not
 * turn into the previous day on a laptop set to another zone.
 */
export const APP_TIME_ZONE = 'Europe/Stockholm'

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: APP_TIME_ZONE,
})

const shortDateTimeFormatter = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: APP_TIME_ZONE,
})

const dateTimeFormatter = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: APP_TIME_ZONE,
})

export const timeFormatter = new Intl.DateTimeFormat('sv-SE', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: APP_TIME_ZONE,
})

/** "YYYY-MM-DD" in Swedish time (sv-SE formats numeric dates as ISO). */
const isoDayFormatter = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: APP_TIME_ZONE,
})

/**
 * Parses a timestamp from the API. The API sends UTC with a trailing "Z"; a timestamp
 * without any offset is also read as UTC (browsers would otherwise treat it as local time).
 */
export function parseApiDate(iso: string): Date {
  const hasTime = /T\d{2}:\d{2}/.test(iso)
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso)
  return new Date(hasTime && !hasOffset ? `${iso}Z` : iso)
}

export function formatSek(amount: number): string {
  const rounded = Math.round(amount)
  if (Object.is(rounded, -0) || rounded === 0) return '0 kr'
  return `${sekFormatter.format(rounded)} kr`
}

export function formatCreditSek(amount: number): string {
  const positive = Math.round(Math.abs(amount))
  if (positive === 0) return '0 kr'
  return `-${sekFormatter.format(positive)} kr`
}

export function formatSekPrecise(amount: number): string {
  if (Math.abs(amount) < 0.005) return '0 kr'
  if (Number.isInteger(amount)) {
    return `${sekFormatter.format(amount)} kr`
  }
  return `${decimalFormatter.format(amount)} kr`
}

export function formatNumber(value: number, maxDecimals = 2): string {
  if (Object.is(value, -0)) value = 0
  if (maxDecimals === 1) return oneDecimalFormatter.format(value)
  if (maxDecimals === 0) return sekFormatter.format(Math.round(value))
  return decimalFormatter.format(value)
}

export function formatWeight(kg: number): string {
  return `${oneDecimalFormatter.format(kg)} kg`
}

export function formatPercent(value: number): string {
  return `${oneDecimalFormatter.format(value)} %`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = parseApiDate(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = parseApiDate(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return dateTimeFormatter.format(date)
}

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = parseApiDate(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return shortDateTimeFormatter.format(date)
}

/** Value for an `<input type="date">`, in Swedish time. Defaults to three days from now. */
export function toDateInputValue(iso?: string | null): string {
  const date = iso ? parseApiDate(iso) : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  return isoDayFormatter.format(Number.isNaN(date.getTime()) ? new Date() : date)
}

/** Today's date as "YYYY-MM-DD" in Swedish time. */
export function todayInputValue(): string {
  return isoDayFormatter.format(new Date())
}

export function pluralizeSv(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function formatSafetyDataSheetCode(
  code: string | null | undefined,
): string {
  const trimmed = code?.trim()
  if (!trimmed) return 'SDB'
  return trimmed.toUpperCase().startsWith('SDB') ? trimmed : `SDB ${trimmed}`
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  MaterialReturnCredit: 'Returkreditering',
  MaterialReturn: 'Materialretur',
  ReturnCreditVoucher: 'Returkreditering',
  TransportBooked: 'Transport bokad',
  TransportBooking: 'Transport bokad',
  TransportBookingDispatch: 'Transportbokning',
  TransportDispatched: 'Transport påbörjad',
  TransportDelivered: 'Transport levererad',
  TransportStatusUpdated: 'Transportstatus uppdaterad',
  PicklistAiReview: 'AI-granskning',
  HybridAiReview: 'Hybrid AI-granskning',
  AiReviewCompleted: 'AI-granskning slutförd',
  DeliverySignedKma: 'Leveranskvittens (KMA)',
  MaterialDeliveredKma: 'Materialleverans (KMA)',
  PicklistDispatched: 'Utlastning bokförd',
  PicklistApproved: 'Plocklista godkänd',
  PicklistCreated: 'Plocklista skapad',
  PicklistPacked: 'Plocklista packad',
  PicklistDelivered: 'Plocklista levererad',
  EconomySync: 'Ekonomisynk',
  ProjectEconomySync: 'Projektkostnadssynk',
  ManualEconomySync: 'Manuell ekonomisynk',
  VoucherBooked: 'Verifikation bokförd',
  SimulatedFailure: 'Simulerad driftstörning',
  SimulatedOutage: 'Simulerad driftstörning',
  StockReserved: 'Lagerreservation',
  StockRestocked: 'Inleverans till lager',
  KmaCheckUpdated: 'KMA-kontroll uppdaterad',
  KmaCheckCreated: 'Ny KMA-kontroll',
  KmaStatusUpdated: 'KMA-status uppdaterad',
  AiConfigUpdated: 'AI-konfiguration uppdaterad',
}

export function formatEventType(raw: string): string {
  if (!raw) return 'Händelse'
  const direct = EVENT_TYPE_LABELS[raw]
  if (direct) return direct

  const normalizedKey = Object.keys(EVENT_TYPE_LABELS).find(
    (k) => k.toLowerCase() === raw.toLowerCase(),
  )
  if (normalizedKey) return EVENT_TYPE_LABELS[normalizedKey]

  return raw
    .replace(/([a-zåäö])([A-ZÅÄÖ])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
}

const RAW_TOKEN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bÅtgärdKrävs\b/g, 'Åtgärd krävs'],
  [/\bAtgardKravs\b/g, 'Åtgärd krävs'],
  [/\bAiGranskad\b/g, 'AI-granskad'],
  [/\bUnderPlock\b/g, 'Under plock'],
  [/\bUnderTransport\b/g, 'Under transport'],
  [/\bSaknatTillbehör\b/g, 'Saknat tillbehör'],
  [/\bKmaSäkerhet\b/g, 'KMA & Säkerhet'],
  [/\bEjGranskad\b/g, 'Ej granskad'],
  [/\bAvvikelserHittade\b/g, 'Avvikelser hittade'],
  [/\bMarkAnlaggning\b/g, 'Mark & Anläggning'],
  [/\bObligatorisktTillbehör\b/g, 'Obligatoriskt tillbehör'],
  [/\bRekommenderatTillbehör\b/g, 'Rekommenderat tillbehör'],
]

export function humanizeSwedishText(text: string): string {
  if (!text) return ''
  let out = text
  for (const [pattern, replacement] of RAW_TOKEN_REPLACEMENTS) {
    out = out.replace(pattern, replacement)
  }
  for (const [rawKey, label] of Object.entries(EVENT_TYPE_LABELS)) {
    if (out.includes(rawKey)) {
      out = out.split(rawKey).join(label)
    }
  }
  return out
}

export function formatJsonPretty(raw: string): string {
  try {
    const parsed = JSON.parse(raw)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return raw
  }
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.problem?.errors) {
      // Field messages from our own business rules are written for people;
      // framework parser messages ("$.qty: The JSON value could not…") are not.
      const readable = Object.values(err.problem.errors)
        .flat()
        .filter((m) => !/\$\.|JSON value|could not be converted|is required\.$/i.test(m))
      if (readable.length > 0) {
        return `${err.message}: ${readable.join(' ')}`
      }
    }
    return err.message
  }
  if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
    return 'Ingen kontakt med servern just nu. Kontrollera anslutningen och försök igen.'
  }
  if (err instanceof Error) {
    return err.message
  }
  return 'Ett oväntat fel uppstod. Försök igen.'
}

// ----------------------------------------------------------------------------
// Idiomatic Swedish Display Labels for Exact API String Enums
// ----------------------------------------------------------------------------

export const ENVIRONMENT_TYPE_LABELS: Record<EnvironmentType, string> = {
  Inomhus: 'Inomhus',
  Utomhus: 'Utomhus',
  MarkAnlaggning: 'Mark & Anläggning',
  Blandat: 'Blandat',
}

export const ARTICLE_ENV_CLASS_LABELS: Record<ArticleEnvironmentClass, string> = {
  Inomhus: 'Inomhus',
  Utomhus: 'Utomhus',
  Alla: 'Alla miljöer',
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  Planerad: 'Planerad',
  Aktiv: 'Aktiv',
  Pausad: 'Pausad',
  Avslutad: 'Avslutad',
}

export const KMA_STATUS_LABELS: Record<KmaStatus | KmaCheckStatus, string> = {
  Godkänd: 'Godkänd',
  Pågår: 'Pågår',
  ÅtgärdKrävs: 'Åtgärd krävs',
}

export const KMA_CATEGORY_LABELS: Record<KmaCategory, string> = {
  Kvalitet: 'Kvalitet',
  Miljö: 'Miljö',
  Arbetsmiljö: 'Arbetsmiljö',
}

export const PICKLIST_STATUS_LABELS: Record<PicklistStatus, string> = {
  Utkast: 'Utkast',
  AiGranskad: 'AI-granskad',
  Godkänd: 'Godkänd',
  UnderPlock: 'Under plock',
  Packad: 'Packad',
  Skickad: 'Skickad',
  Levererad: 'Levererad',
}

export const PICKLIST_STEPPER_SHORT_LABELS: Record<PicklistStatus, string> = {
  Utkast: 'Utkast',
  AiGranskad: 'AI-granskad',
  Godkänd: 'Godkänd',
  UnderPlock: 'Plock',
  Packad: 'Packad',
  Skickad: 'Skickad',
  Levererad: 'Levererad',
}

export const PICKLIST_WORKFLOW_STEPS: PicklistStatus[] = [
  'Utkast',
  'AiGranskad',
  'Godkänd',
  'UnderPlock',
  'Packad',
  'Skickad',
  'Levererad',
]

export const AI_REVIEW_STATUS_LABELS: Record<AiReviewStatus, string> = {
  EjGranskad: 'Ej granskad',
  AvvikelserHittade: 'Avvikelser',
  Godkänd: 'AI-godkänd',
}

export const FINDING_SEVERITY_LABELS: Record<FindingSeverity, string> = {
  Kritisk: 'Kritisk',
  Varning: 'Varning',
  Förslag: 'Förslag',
}

export const FINDING_CATEGORY_LABELS: Record<FindingCategory, string> = {
  SaknatTillbehör: 'Saknat tillbehör',
  Dimensionskrock: 'Dimensionskrock',
  Miljöklassning: 'Miljöklassning',
  KmaSäkerhet: 'KMA & Säkerhet',
  Lagersaldo: 'Lagersaldo',
  Budget: 'Budget',
}

export const FINDING_RESOLUTION_LABELS: Record<FindingResolutionStatus, string> = {
  Öppen: 'Öppen',
  Åtgärdad: 'Åtgärdad',
  Ignorerad: 'Ignorerad',
}

export const ACCESSORY_RULE_TYPE_LABELS: Record<AccessoryRuleType, string> = {
  ObligatorisktTillbehör: 'Obligatoriskt tillbehör',
  RekommenderatTillbehör: 'Rekommenderat tillbehör',
  Inkompatibel: 'Inkompatibel',
  Skyddsutrustning: 'Skyddsutrustning',
}

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  Inleverans: 'Inleverans',
  Reservation: 'Reservation',
  Uttag: 'Uttag',
  Retur: 'Retur',
  Justering: 'Justering',
}

export const TRANSPORT_STATUS_LABELS: Record<TransportStatus, string> = {
  Planerad: 'Planerad',
  Lastad: 'Lastad',
  UnderTransport: 'Under transport',
  Levererad: 'Levererad',
}

export const INTEGRATION_SYNC_STATUS_LABELS: Record<IntegrationSyncStatus, string> = {
  Köad: 'Köad',
  Synkad: 'Synkad',
  Misslyckad: 'Misslyckad',
}
