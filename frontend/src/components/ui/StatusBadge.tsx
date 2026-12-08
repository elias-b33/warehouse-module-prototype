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

const flatTag =
  'inline-flex shrink-0 items-center rounded-[4px] px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap'

export function CodeBadge({
  children,
  className = '',
}: {
  children: string
  className?: string
}) {
  return (
    <span
      className={`font-mono text-[12px] font-medium whitespace-nowrap text-[#374151] tabular-nums ${className}`}
    >
      {children}
    </span>
  )
}

export function ShelfBadge({ location }: { location: string }) {
  return (
    <span className="font-mono text-[11.5px] whitespace-nowrap text-[#4B5563] tabular-nums">
      {location}
    </span>
  )
}

export function PicklistStatusBadge({ status }: { status: PicklistStatus }) {
  const styles: Record<PicklistStatus, string> = {
    Utkast: 'bg-[#ECEEEB] text-[#374151]',
    AiGranskad: 'bg-[#FEF3C7] text-[#92400E]',
    Godkänd: 'bg-[#E6F4EE] text-[#134E4A]',
    UnderPlock: 'bg-[#E0F2FE] text-[#075985]',
    Packad: 'bg-[#E6F0FA] text-[#1E40AF]',
    Skickad: 'bg-[#E6F0FA] text-[#1E3A8A]',
    Levererad: 'bg-[#DCFCE7] text-[#166534]',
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
    EjGranskad: 'text-[#6B7280]',
    AvvikelserHittade: 'font-medium text-[#B45309]',
    Godkänd: 'font-medium text-[#166534]',
  }
  return (
    <span className={`text-[11.5px] whitespace-nowrap ${color[status]}`}>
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
    Kritisk: 'bg-[#FEE2E2] text-[#991B1B] font-semibold',
    Varning: 'bg-[#FEF3C7] text-[#92400E]',
    Förslag: 'bg-[#ECEEEB] text-[#374151]',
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
    <span className="text-[11.5px] font-medium whitespace-nowrap text-[#4B5563]">
      {FINDING_CATEGORY_LABELS[category]}
    </span>
  )
}

/** Secondary inline indicator — plain mono text, NO pill */
export function FindingSourceBadge({ source }: { source: FindingSource }) {
  return (
    <span className="font-mono text-[11px] whitespace-nowrap text-[#6B7280]">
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
    Öppen: 'bg-[#FEF3C7] text-[#92400E]',
    Åtgärdad: 'bg-[#E6F4EE] text-[#134E4A]',
    Ignorerad: 'bg-[#ECEEEB] text-[#4B5563]',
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
    Godkänd: 'bg-[#E6F4EE] text-[#134E4A]',
    Pågår: 'bg-[#FEF3C7] text-[#92400E]',
    ÅtgärdKrävs: 'bg-[#FEE2E2] text-[#991B1B] font-semibold',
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
    <span className={`${flatTag} bg-[#ECEEEB] text-[#374151]`}>
      {KMA_CATEGORY_LABELS[category]}
    </span>
  )
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const styles: Record<ProjectStatus, string> = {
    Aktiv: 'bg-[#E6F4EE] text-[#134E4A]',
    Planerad: 'bg-[#E6F0FA] text-[#1E40AF]',
    Pausad: 'bg-[#FEF3C7] text-[#92400E]',
    Avslutad: 'bg-[#ECEEEB] text-[#4B5563]',
  }
  return (
    <span className={`${flatTag} ${styles[status]}`}>
      {PROJECT_STATUS_LABELS[status]}
    </span>
  )
}

export function TransportStatusBadge({ status }: { status: TransportStatus }) {
  const styles: Record<TransportStatus, string> = {
    Planerad: 'bg-[#ECEEEB] text-[#374151]',
    Lastad: 'bg-[#FEF3C7] text-[#92400E]',
    UnderTransport: 'bg-[#E6F0FA] text-[#1E40AF]',
    Levererad: 'bg-[#DCFCE7] text-[#166534]',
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
    Inleverans: 'bg-[#DCFCE7] text-[#166534]',
    Reservation: 'bg-[#FEF3C7] text-[#92400E]',
    Uttag: 'bg-[#ECEEEB] text-[#1F2937]',
    Retur: 'bg-[#E6F0FA] text-[#1E40AF]',
    Justering: 'bg-[#ECEEEB] text-[#4B5563]',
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
    ObligatorisktTillbehör: 'bg-[#E6F4EE] text-[#134E4A]',
    RekommenderatTillbehör: 'bg-[#ECEEEB] text-[#374151]',
    Inkompatibel: 'bg-[#FEE2E2] text-[#991B1B]',
    Skyddsutrustning: 'bg-[#FEF3C7] text-[#92400E]',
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
    Synkad: 'bg-[#E6F4EE] text-[#134E4A]',
    Köad: 'bg-[#FEF3C7] text-[#92400E]',
    Misslyckad: 'bg-[#FEE2E2] text-[#991B1B] font-semibold',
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
    Aktiv: 'bg-[#E6F4EE] text-[#134E4A]',
    Störning: 'bg-[#FEE2E2] text-[#991B1B] font-semibold',
    'Ej konfigurerad': 'bg-[#ECEEEB] text-[#4B5563]',
  }
  return <span className={`${flatTag} ${styles[status]}`}>{status}</span>
}
