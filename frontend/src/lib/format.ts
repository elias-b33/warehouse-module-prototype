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

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const dateTimeFormatter = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatSek(amount: number): string {
  return `${sekFormatter.format(Math.round(amount))} kr`
}

export function formatSekPrecise(amount: number): string {
  if (Number.isInteger(amount)) {
    return `${sekFormatter.format(amount)} kr`
  }
  return `${decimalFormatter.format(amount)} kr`
}

export function formatNumber(value: number, maxDecimals = 2): string {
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
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return dateTimeFormatter.format(date)
}

export function toDateInputValue(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10)
  }
  return date.toISOString().slice(0, 10)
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
      const firstErrors = Object.values(err.problem.errors).flat()
      if (firstErrors.length > 0) {
        return `${err.message}: ${firstErrors.join(' ')}`
      }
    }
    return err.message
  }
  if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
    return 'Kunde inte nå ByggKMA-servern. Kontrollera att backend-API:et körs på port 5055.'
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
  AvvikelserHittade: 'Avvikelser hittade',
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
