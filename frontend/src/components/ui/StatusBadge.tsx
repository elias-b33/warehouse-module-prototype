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

const PICKLIST_STATUS_HINTS: Record<PicklistStatus, string> = {
  Utkast: 'Listan kan fortfarande ändras. Nästa steg: kör kontrollen och godkänn.',
  AiGranskad: 'Kontrollen är körd. Nästa steg: åtgärda eventuella avvikelser och godkänn.',
  Godkänd: 'Materialet är reserverat i lagret. Nästa steg: lagret börjar plocka.',
  UnderPlock: 'Lagret plockar materialet just nu.',
  Packad: 'Klar att skickas. Nästa steg: boka transport och skicka.',
  Skickad: 'Materialet har lämnat lagret och dragits från saldot.',
  Levererad: 'Mottagen och kvitterad på arbetsplatsen.',
}

const KMA_STATUS_HINTS: Record<KmaStatus | KmaCheckStatus, string> = {
  Godkänd: 'Kontrollen är klar och uppfyller kraven.',
  Pågår: 'Kontrollen är påbörjad men inte klar.',
  ÅtgärdKrävs: 'Något uppfyller inte kraven och måste rättas.',
}

const TRANSPORT_STATUS_HINTS: Record<TransportStatus, string> = {
  Planerad: 'Transporten är bokad men inte lastad.',
  Lastad: 'Godset är på bilen och väntar på avfärd.',
  UnderTransport: 'På väg till arbetsplatsen.',
  Levererad: 'Mottagen och kvitterad på arbetsplatsen.',
}

/*
  Status tags read like a stamp on a delivery note: a thin frame in the status colour.
  Only states that stop the work (critical, action required, failed) are filled.
*/
const flatTag =
  'inline-flex shrink-0 items-center rounded-xs border px-1.5 py-px text-xs font-medium whitespace-nowrap'

const TONE = {
  strong: 'border-ink bg-paper text-ink',
  neutral: 'border-line-strong bg-paper text-ink-2',
  muted: 'border-line bg-paper text-ink-4',
  ok: 'border-ok/60 bg-paper text-ok',
  warn: 'border-warn/60 bg-paper text-warn',
  info: 'border-info/50 bg-paper text-info',
  stop: 'border-danger bg-danger font-semibold text-white',
} as const

export function CodeBadge({
  children,
  className = '',
}: {
  children: string
  className?: string
}) {
  return (
    <span
      className={`font-mono text-xs font-medium whitespace-nowrap text-ink-2 tabular-nums ${className}`}
    >
      {children}
    </span>
  )
}

export function ShelfBadge({ location }: { location: string }) {
  return (
    <span className="font-mono text-xs whitespace-nowrap text-ink-3 tabular-nums">
      {location}
    </span>
  )
}

export function PicklistStatusBadge({ status }: { status: PicklistStatus }) {
  const styles: Record<PicklistStatus, string> = {
    Utkast: TONE.neutral,
    AiGranskad: TONE.warn,
    Godkänd: TONE.info,
    UnderPlock: TONE.info,
    Packad: TONE.info,
    Skickad: TONE.info,
    Levererad: TONE.ok,
  }
  return (
    <span
      className={`${flatTag} ${styles[status]}`}
      title={PICKLIST_STATUS_HINTS[status]}
    >
      {PICKLIST_STATUS_LABELS[status]}
    </span>
  )
}

/** Secondary inline indicator — plain text, NO background pill or border */
export function AiReviewStatusBadge({ status }: { status: AiReviewStatus }) {
  const color: Record<AiReviewStatus, string> = {
    EjGranskad: 'text-ink-4',
    AvvikelserHittade: 'font-medium text-warn',
    Godkänd: 'font-medium text-ok',
  }
  return (
    <span className={`text-xs whitespace-nowrap ${color[status]}`}>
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
    Kritisk: TONE.stop,
    Varning: TONE.warn,
    Förslag: TONE.neutral,
  }
  return (
    <span className={`${flatTag} ${styles[severity]}`}>
      {FINDING_SEVERITY_LABELS[severity]}
    </span>
  )
}

/** Secondary inline indicator — plain text, NO pill */
export function FindingCategoryBadge({
  category,
}: {
  category: FindingCategory
}) {
  return (
    <span className="text-xs font-medium whitespace-nowrap text-ink-3">
      {FINDING_CATEGORY_LABELS[category]}
    </span>
  )
}

/** Secondary inline indicator — plain mono text, NO pill */
export function FindingSourceBadge({ source }: { source: FindingSource }) {
  return (
    <span className="font-mono text-xs whitespace-nowrap text-ink-4">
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
    Öppen: TONE.warn,
    Åtgärdad: TONE.ok,
    Ignorerad: TONE.muted,
  }
  return (
    <span className={`${flatTag} ${styles[status]}`}>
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
    Godkänd: TONE.ok,
    Pågår: TONE.warn,
    ÅtgärdKrävs: TONE.stop,
  }
  return (
    <span
      className={`${flatTag} ${styles[status]}`}
      title={KMA_STATUS_HINTS[status]}
    >
      {KMA_STATUS_LABELS[status]}
    </span>
  )
}

export function KmaCategoryBadge({ category }: { category: KmaCategory }) {
  return (
    <span className={`${flatTag} ${TONE.neutral}`}>
      {KMA_CATEGORY_LABELS[category]}
    </span>
  )
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const styles: Record<ProjectStatus, string> = {
    Aktiv: TONE.ok,
    Planerad: TONE.info,
    Pausad: TONE.warn,
    Avslutad: TONE.muted,
  }
  return (
    <span className={`${flatTag} ${styles[status]}`}>
      {PROJECT_STATUS_LABELS[status]}
    </span>
  )
}

export function TransportStatusBadge({ status }: { status: TransportStatus }) {
  const styles: Record<TransportStatus, string> = {
    Planerad: TONE.neutral,
    Lastad: TONE.warn,
    UnderTransport: TONE.info,
    Levererad: TONE.ok,
  }
  return (
    <span
      className={`${flatTag} ${styles[status]}`}
      title={TRANSPORT_STATUS_HINTS[status]}
    >
      {TRANSPORT_STATUS_LABELS[status]}
    </span>
  )
}

export function StockMovementBadge({ type }: { type: StockMovementType }) {
  const styles: Record<StockMovementType, string> = {
    Inleverans: TONE.ok,
    Reservation: TONE.warn,
    Uttag: TONE.neutral,
    Retur: TONE.info,
    Justering: TONE.muted,
  }
  return (
    <span className={`${flatTag} ${styles[type]}`}>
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
    ObligatorisktTillbehör: TONE.strong,
    RekommenderatTillbehör: TONE.neutral,
    Inkompatibel: TONE.stop,
    Skyddsutrustning: TONE.warn,
  }
  return (
    <span className={`${flatTag} ${styles[ruleType]}`}>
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
    Synkad: TONE.ok,
    Köad: TONE.warn,
    Misslyckad: TONE.stop,
  }
  return (
    <span className={`${flatTag} ${styles[status]}`}>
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
    Aktiv: TONE.ok,
    Störning: TONE.stop,
    'Ej konfigurerad': TONE.muted,
  }
  return <span className={`${flatTag} ${styles[status]}`}>{status}</span>
}
