import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react'
import type {
  AccessoryRuleType,
  AiReviewStatus,
  FindingCategory,
  FindingResolutionStatus,
  FindingSeverity,
  FindingSource,
  IntegrationHealthStatus,
  IntegrationSyncStatus,
  KmaCategory,
  KmaCheckStatus,
  KmaStatus,
  PicklistStatus,
  ProjectStatus,
  StockMovementType,
  TransportStatus,
} from '../../types/api'
import {
  ACCESSORY_RULE_TYPE_LABELS,
  AI_REVIEW_STATUS_LABELS,
  FINDING_CATEGORY_LABELS,
  FINDING_RESOLUTION_LABELS,
  FINDING_SEVERITY_LABELS,
  INTEGRATION_SYNC_STATUS_LABELS,
  KMA_CATEGORY_LABELS,
  KMA_STATUS_LABELS,
  PICKLIST_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  STOCK_MOVEMENT_LABELS,
  TRANSPORT_STATUS_LABELS,
} from '../../lib/format'

const basePill =
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap'

export function CodeBadge({
  children,
  className = '',
}: {
  children: string
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 ring-1 ring-inset ring-slate-200 tabular-nums ${className}`}
    >
      {children}
    </span>
  )
}

export function ShelfBadge({ location }: { location: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300 tabular-nums">
      <MapPin className="h-3 w-3 text-amber-400" />
      {location}
    </span>
  )
}

export function PicklistStatusBadge({ status }: { status: PicklistStatus }) {
  const styles: Record<PicklistStatus, string> = {
    Utkast: 'bg-slate-100 text-slate-700 ring-slate-300/80',
    AiGranskad: 'bg-amber-50 text-amber-800 ring-amber-300/80',
    Godkänd: 'bg-emerald-50 text-emerald-800 ring-emerald-300/80',
    UnderPlock: 'bg-indigo-50 text-indigo-800 ring-indigo-300/80',
    Packad: 'bg-sky-50 text-sky-800 ring-sky-300/80',
    Skickad: 'bg-blue-50 text-blue-800 ring-blue-300/80',
    Levererad: 'bg-emerald-100 text-emerald-900 ring-emerald-400/70',
  }
  return (
    <span className={`${basePill} ${styles[status]}`}>
      {PICKLIST_STATUS_LABELS[status]}
    </span>
  )
}

export function AiReviewStatusBadge({ status }: { status: AiReviewStatus }) {
  const styles: Record<AiReviewStatus, string> = {
    EjGranskad: 'bg-slate-100 text-slate-600 ring-slate-300/70',
    AvvikelserHittade: 'bg-red-50 text-red-700 ring-red-300/80',
    Godkänd: 'bg-emerald-50 text-emerald-700 ring-emerald-300/80',
  }
  const Icon =
    status === 'AvvikelserHittade'
      ? AlertTriangle
      : status === 'Godkänd'
        ? Sparkles
        : Clock
  return (
    <span className={`${basePill} ${styles[status]}`}>
      <Icon className="h-3 w-3" />
      {AI_REVIEW_STATUS_LABELS[status]}
    </span>
  )
}

export function FindingSeverityBadge({
  severity,
}: {
  severity: FindingSeverity
}) {
  const styles: Record<FindingSeverity, string> = {
    Kritisk: 'bg-red-600 text-white ring-red-700 font-semibold',
    Varning: 'bg-amber-100 text-amber-900 ring-amber-300 font-semibold',
    Förslag: 'bg-blue-50 text-blue-800 ring-blue-300 font-medium',
  }
  const Icon =
    severity === 'Kritisk'
      ? AlertOctagon
      : severity === 'Varning'
        ? AlertTriangle
        : Sparkles
  return (
    <span className={`${basePill} ${styles[severity]}`}>
      <Icon className="h-3 w-3" />
      {FINDING_SEVERITY_LABELS[severity]}
    </span>
  )
}

export function FindingCategoryBadge({
  category,
}: {
  category: FindingCategory
}) {
  const styles: Record<FindingCategory, string> = {
    SaknatTillbehör: 'bg-amber-50 text-amber-800 ring-amber-200',
    Dimensionskrock: 'bg-red-50 text-red-800 ring-red-200',
    Miljöklassning: 'bg-teal-50 text-teal-800 ring-teal-200',
    KmaSäkerhet: 'bg-orange-50 text-orange-800 ring-orange-200',
    Lagersaldo: 'bg-rose-50 text-rose-800 ring-rose-200',
    Budget: 'bg-slate-100 text-slate-800 ring-slate-300',
  }
  return (
    <span className={`${basePill} ${styles[category]}`}>
      {FINDING_CATEGORY_LABELS[category]}
    </span>
  )
}

export function FindingSourceBadge({ source }: { source: FindingSource }) {
  const styles: Record<FindingSource, string> = {
    Regelmotor: 'bg-slate-100 text-slate-700 ring-slate-200',
    'AI-modell': 'bg-violet-50 text-violet-800 ring-violet-200',
    Hybrid: 'bg-amber-50 text-amber-900 ring-amber-200',
  }
  const Icon =
    source === 'Regelmotor' ? Cpu : source === 'AI-modell' ? Bot : Sparkles
  return (
    <span className={`${basePill} ${styles[source]}`}>
      <Icon className="h-3 w-3" />
      {source}
    </span>
  )
}

export function FindingResolutionBadge({
  status,
}: {
  status: FindingResolutionStatus
}) {
  const styles: Record<FindingResolutionStatus, string> = {
    Öppen: 'bg-amber-50 text-amber-800 ring-amber-200',
    Åtgärdad: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    Ignorerad: 'bg-slate-100 text-slate-700 ring-slate-300',
  }
  return (
    <span className={`${basePill} ${styles[status]}`}>
      {status === 'Åtgärdad' && <CheckCircle2 className="h-3 w-3" />}
      {FINDING_RESOLUTION_LABELS[status]}
    </span>
  )
}

export function KmaStatusBadge({
  status,
}: {
  status: KmaStatus | KmaCheckStatus
}) {
  const styles: Record<KmaStatus | KmaCheckStatus, string> = {
    Godkänd: 'bg-emerald-50 text-emerald-800 ring-emerald-300/80',
    Pågår: 'bg-amber-50 text-amber-800 ring-amber-300/80',
    ÅtgärdKrävs: 'bg-red-50 text-red-800 ring-red-300/80',
  }
  const Icon =
    status === 'Godkänd'
      ? ShieldCheck
      : status === 'Pågår'
        ? Clock
        : ShieldAlert
  return (
    <span className={`${basePill} ${styles[status]}`}>
      <Icon className="h-3 w-3" />
      {KMA_STATUS_LABELS[status]}
    </span>
  )
}

export function KmaCategoryBadge({ category }: { category: KmaCategory }) {
  const styles: Record<KmaCategory, string> = {
    Kvalitet: 'bg-blue-50 text-blue-800 ring-blue-200',
    Miljö: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    Arbetsmiljö: 'bg-amber-50 text-amber-900 ring-amber-200',
  }
  return (
    <span className={`${basePill} ${styles[category]}`}>
      {KMA_CATEGORY_LABELS[category]}
    </span>
  )
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const styles: Record<ProjectStatus, string> = {
    Aktiv: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    Planerad: 'bg-blue-50 text-blue-800 ring-blue-200',
    Pausad: 'bg-amber-50 text-amber-800 ring-amber-200',
    Avslutad: 'bg-slate-100 text-slate-600 ring-slate-200',
  }
  return (
    <span className={`${basePill} ${styles[status]}`}>
      {PROJECT_STATUS_LABELS[status]}
    </span>
  )
}

export function TransportStatusBadge({ status }: { status: TransportStatus }) {
  const styles: Record<TransportStatus, string> = {
    Planerad: 'bg-slate-100 text-slate-700 ring-slate-300/80',
    Lastad: 'bg-amber-50 text-amber-800 ring-amber-300/80',
    UnderTransport: 'bg-blue-50 text-blue-800 ring-blue-300/80',
    Levererad: 'bg-emerald-50 text-emerald-800 ring-emerald-300/80',
  }
  return (
    <span className={`${basePill} ${styles[status]}`}>
      {TRANSPORT_STATUS_LABELS[status]}
    </span>
  )
}

export function StockMovementBadge({ type }: { type: StockMovementType }) {
  const styles: Record<StockMovementType, string> = {
    Inleverans: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    Reservation: 'bg-amber-50 text-amber-800 ring-amber-200',
    Uttag: 'bg-blue-50 text-blue-800 ring-blue-200',
    Retur: 'bg-teal-50 text-teal-800 ring-teal-200',
    Justering: 'bg-slate-100 text-slate-700 ring-slate-300',
  }
  return (
    <span className={`${basePill} ${styles[type]}`}>
      {STOCK_MOVEMENT_LABELS[type]}
    </span>
  )
}

export function AccessoryRuleTypeBadge({
  ruleType,
}: {
  ruleType: AccessoryRuleType
}) {
  const styles: Record<AccessoryRuleType, string> = {
    ObligatorisktTillbehör: 'bg-amber-50 text-amber-900 ring-amber-300',
    RekommenderatTillbehör: 'bg-blue-50 text-blue-800 ring-blue-200',
    Inkompatibel: 'bg-red-50 text-red-800 ring-red-300',
    Skyddsutrustning: 'bg-orange-50 text-orange-900 ring-orange-300',
  }
  return (
    <span className={`${basePill} ${styles[ruleType]}`}>
      <Wrench className="h-3 w-3" />
      {ACCESSORY_RULE_TYPE_LABELS[ruleType]}
    </span>
  )
}

export function IntegrationSyncStatusBadge({
  status,
}: {
  status: IntegrationSyncStatus
}) {
  const styles: Record<IntegrationSyncStatus, string> = {
    Synkad: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    Köad: 'bg-amber-50 text-amber-800 ring-amber-300',
    Misslyckad: 'bg-red-50 text-red-800 ring-red-300',
  }
  const Icon =
    status === 'Synkad'
      ? CheckCircle2
      : status === 'Köad'
        ? Clock
        : XCircle
  return (
    <span className={`${basePill} ${styles[status]}`}>
      <Icon className="h-3 w-3" />
      {INTEGRATION_SYNC_STATUS_LABELS[status]}
    </span>
  )
}

export function IntegrationHealthBadge({
  status,
}: {
  status: IntegrationHealthStatus
}) {
  const styles: Record<IntegrationHealthStatus, string> = {
    Aktiv: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
    Störning: 'bg-red-50 text-red-800 ring-red-300',
    'Ej konfigurerad': 'bg-slate-100 text-slate-600 ring-slate-300',
  }
  const dot =
    status === 'Aktiv'
      ? 'bg-emerald-500'
      : status === 'Störning'
        ? 'bg-red-500'
        : 'bg-slate-400'
  return (
    <span className={`${basePill} ${styles[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  )
}
