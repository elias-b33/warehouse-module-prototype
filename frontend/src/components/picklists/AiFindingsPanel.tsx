import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
  Lightbulb,
  Loader2,
  OctagonAlert,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { FindingCategoryBadge } from '../ui/StatusBadge'
import {
  formatDateTime,
  formatNumber,
  humanizeSwedishText,
  pluralizeSv,
} from '../../lib/format'
import type {
  AiEngineMetadataDto,
  AiForceMode,
  AiReviewFindingDto,
  AiReviewSummaryDto,
  FindingSeverity,
  PicklistDetailDto,
} from '../../types/api'
import {
  AI_MODE_OPTIONS,
  FINDINGS_PANEL_ID,
  SEVERITY_EXPLANATIONS,
  SOURCE_EXPLANATIONS,
  SOURCE_LABELS,
} from './picklistWorkflow'
import {
  btnSecondary,
  btnSmallPrimary,
  btnSmallPrimaryWrap,
  btnSmallSecondary,
  focusRing,
  inputBase,
} from './picklistStyles'

interface AiFindingsPanelProps {
  picklist: PicklistDetailDto
  /** Unit per article id (findings can reference articles not on the list) */
  unitByArticleId: Map<number, string>
  runningReview: boolean
  applyingBatch: boolean
  lastEngineMeta: AiEngineMetadataDto | null
  lastSummary: AiReviewSummaryDto | null
  forceMode: AiForceMode
  onForceModeChange: (mode: AiForceMode) => void
  onRunReview: () => Promise<void>
  onApplyFinding: (finding: AiReviewFindingDto) => Promise<void>
  onApplyAllActionable: (findings: AiReviewFindingDto[]) => Promise<void>
  onDismissFinding: (
    finding: AiReviewFindingDto,
    reason: string,
  ) => Promise<boolean>
  mutatingFindingId: number | null
}

const SEVERITY_LABEL: Record<FindingSeverity, string> = {
  Kritisk: 'Kritiskt',
  Varning: 'Varning',
  Förslag: 'Förslag',
}

function SeverityTag({ severity }: { severity: FindingSeverity }) {
  const styles: Record<FindingSeverity, string> = {
    Kritisk: 'bg-[#FEE2E2] text-[#991B1B] font-semibold',
    Varning: 'bg-[#FEF3C7] text-[#7C2D12]',
    Förslag: 'bg-[#ECEEEB] text-[#374151]',
  }
  const Icon =
    severity === 'Kritisk'
      ? OctagonAlert
      : severity === 'Varning'
        ? AlertTriangle
        : Lightbulb
  return (
    <span
      title={SEVERITY_EXPLANATIONS[severity]}
      className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11.5px] whitespace-nowrap ${styles[severity]}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {SEVERITY_LABEL[severity]}
    </span>
  )
}

function getApplyButtonLabel(
  finding: AiReviewFindingDto,
  unitByArticleId: Map<number, string>,
): string {
  const unitFor = (id: number | null) =>
    (id !== null ? unitByArticleId.get(id) : undefined) ?? 'st'
  switch (finding.suggestedActionType) {
    case 'ADD_ARTICLE': {
      const qtyPart =
        finding.suggestedQuantity !== null
          ? `${formatNumber(finding.suggestedQuantity)} ${unitFor(finding.targetArticleId)} `
          : ''
      const namePart =
        finding.targetArticleName ?? finding.targetArticleSku ?? 'artikel'
      return `Lägg till ${qtyPart}${namePart}`
    }
    case 'REPLACE_ARTICLE': {
      const replacement =
        finding.replacementArticleName ??
        finding.replacementArticleSku ??
        'kompatibel artikel'
      return `Byt till ${replacement}`
    }
    case 'ADJUST_QTY': {
      return finding.suggestedQuantity !== null
        ? `Ändra antal till ${formatNumber(finding.suggestedQuantity)} ${unitFor(finding.targetArticleId)}`
        : 'Ändra antal'
    }
    case 'INFO_ONLY':
    default:
      return 'Jag har kontrollerat detta'
  }
}

export function AiFindingsPanel({
  picklist,
  unitByArticleId,
  runningReview,
  applyingBatch,
  lastEngineMeta,
  lastSummary,
  forceMode,
  onForceModeChange,
  onRunReview,
  onApplyFinding,
  onApplyAllActionable,
  onDismissFinding,
  mutatingFindingId,
}: AiFindingsPanelProps) {
  const [filter, setFilter] = useState<'open' | 'resolved'>('open')
  const [dismissingId, setDismissingId] = useState<number | null>(null)
  const [dismissReason, setDismissReason] = useState('')

  const canEditLines =
    picklist.status === 'Utkast' || picklist.status === 'AiGranskad'
  const reviewOutdated =
    picklist.aiReviewStatus === 'EjGranskad' && picklist.lastAiReviewedAt !== null
  const neverReviewed =
    picklist.aiReviewStatus === 'EjGranskad' && picklist.lastAiReviewedAt === null

  const counts = useMemo(() => {
    const open = picklist.findings.filter((f) => f.resolutionStatus === 'Öppen')
    const resolved = picklist.findings.filter(
      (f) => f.resolutionStatus !== 'Öppen',
    )
    return {
      openCount: open.length,
      resolvedCount: resolved.length,
      criticalOpen: open.filter((f) => f.severity === 'Kritisk').length,
      warningOpen: open.filter((f) => f.severity === 'Varning').length,
      suggestionOpen: open.filter((f) => f.severity === 'Förslag').length,
      actionableOpen: open.filter((f) => f.suggestedActionType !== 'INFO_ONLY'),
    }
  }, [picklist.findings])

  const visibleFindings = useMemo(() => {
    const severityWeight: Record<FindingSeverity, number> = {
      Kritisk: 0,
      Varning: 1,
      Förslag: 2,
    }
    return picklist.findings
      .filter((f) =>
        filter === 'open'
          ? f.resolutionStatus === 'Öppen'
          : f.resolutionStatus !== 'Öppen',
      )
      .sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity])
  }, [picklist.findings, filter])

  const startDismiss = (findingId: number) => {
    setDismissingId((prev) => (prev === findingId ? null : findingId))
    setDismissReason('')
  }

  const handleConfirmDismiss = async (finding: AiReviewFindingDto) => {
    const reason = dismissReason.trim()
    if (!reason) return
    const ok = await onDismissFinding(finding, reason)
    if (ok) {
      setDismissingId(null)
      setDismissReason('')
    }
  }

  const busyAny = runningReview || applyingBatch || mutatingFindingId !== null

  return (
    <section
      id={FINDINGS_PANEL_ID}
      tabIndex={-1}
      aria-labelledby="review-panel-title"
      className="scroll-mt-20 overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white focus:outline-none"
    >
      {/* Header */}
      <div className="border-b border-[#D9DDD9] px-4 py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3
              id="review-panel-title"
              className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827]"
            >
              <ScanSearch className="h-4 w-4 text-[#134E4A]" aria-hidden="true" />
              Kontroll av materialet
            </h3>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              {picklist.lastAiReviewedAt
                ? `Senast kontrollerad ${formatDateTime(picklist.lastAiReviewedAt)}.`
                : 'Hittar saknade tillbehör, fel dimensioner, miljö- och säkerhetskrav, lagerbrist och budgetrisker.'}
            </p>
          </div>

          {canEditLines && (
            <div className="flex flex-wrap items-center gap-2">
              {counts.actionableOpen.length >= 2 && (
                <button
                  type="button"
                  disabled={busyAny}
                  onClick={() => void onApplyAllActionable(counts.actionableOpen)}
                  title="Genomför alla föreslagna ändringar av raderna på en gång. Du kan ändra raderna efteråt."
                  className={btnSecondary}
                >
                  {applyingBatch ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#134E4A]" />
                  ) : (
                    <CheckCheck className="h-3.5 w-3.5 text-[#134E4A]" />
                  )}
                  Genomför alla ändringar ({counts.actionableOpen.length})
                </button>
              )}
              <button
                type="button"
                disabled={busyAny || picklist.items.length === 0}
                onClick={() => void onRunReview()}
                title={
                  picklist.items.length === 0
                    ? 'Lägg till minst en rad innan du kontrollerar listan.'
                    : undefined
                }
                className={btnSecondary}
              >
                {runningReview ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Kontrollerar…
                  </>
                ) : neverReviewed ? (
                  <>
                    <ScanSearch className="h-3.5 w-3.5" />
                    Kontrollera listan
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Kontrollera igen
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {reviewOutdated && canEditLines && (
          <p className="mt-3 flex items-start gap-2 rounded-[5px] border border-[#F3D9A4] bg-[#FFFBEB] px-3 py-2 text-xs text-[#7C2D12]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Raderna har ändrats sedan den senaste kontrollen. Kontrollera
              listan igen så att resultatet stämmer med det som ska plockas.
            </span>
          </p>
        )}

        {!canEditLines && (
          <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-[#4B5563]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Listan är godkänd och raderna är låsta. Kvarvarande punkter kan
            kvitteras eller avvisas med motivering för KMA-loggen.
          </p>
        )}
      </div>

      {/* Summary + filter */}
      {picklist.findings.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9DDD9] bg-[#F7F8F7] px-4 py-2.5">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
            {counts.openCount === 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#134E4A]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Allt är hanterat
              </span>
            ) : (
              <>
                <span className="font-medium text-[#374151]">Att hantera:</span>
                {counts.criticalOpen > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#B91C1C]">
                    <OctagonAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    {pluralizeSv(counts.criticalOpen, 'kritiskt', 'kritiska')}
                  </span>
                )}
                {counts.warningOpen > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-[#92400E]">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {pluralizeSv(counts.warningOpen, 'varning', 'varningar')}
                  </span>
                )}
                {counts.suggestionOpen > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#4B5563]">
                    <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                    {pluralizeSv(counts.suggestionOpen, 'förslag', 'förslag')}
                  </span>
                )}
              </>
            )}
          </p>

          <div
            role="tablist"
            aria-label="Visa punkter"
            className="inline-flex rounded-[5px] border border-[#CFD5D2] bg-white p-0.5 text-xs"
          >
            {(
              [
                ['open', `Att hantera (${counts.openCount})`],
                ['resolved', `Hanterade (${counts.resolvedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`min-h-7 rounded-[4px] px-2.5 font-medium transition-colors ${focusRing} ${
                  filter === key
                    ? 'bg-[#134E4A] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Findings */}
      <div className="divide-y divide-[#E8EBE8]">
        {picklist.findings.length === 0 ? (
          <div className="flex items-start gap-3 px-4 py-5 text-xs text-[#374151]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#134E4A]"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium text-[#111827]">
                {neverReviewed
                  ? 'Listan har inte kontrollerats ännu'
                  : reviewOutdated
                    ? 'Kontrollera listan igen efter ändringarna'
                    : 'Inga problem hittades'}
              </p>
              <p className="mt-0.5 text-[#4B5563]">
                {neverReviewed
                  ? 'Kontrollen tar några sekunder och föreslår ändringar som du godkänner eller avvisar en i taget.'
                  : reviewOutdated
                    ? 'Resultatet gällde listan innan den ändrades.'
                    : 'Alla tillbehör, dimensioner, miljö- och säkerhetskrav samt lagersaldon stämmer.'}
              </p>
            </div>
          </div>
        ) : visibleFindings.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs">
            <p className="flex items-center gap-2.5 text-[#374151]">
              <CheckCircle2 className="h-4 w-4 text-[#134E4A]" aria-hidden="true" />
              {filter === 'open'
                ? canEditLines
                  ? 'Alla punkter är hanterade. Listan kan godkännas.'
                  : 'Alla punkter är hanterade.'
                : 'Inga hanterade punkter ännu.'}
            </p>
            {filter === 'open' && counts.resolvedCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('resolved')}
                className={`rounded px-1 font-medium text-[#134E4A] hover:underline ${focusRing}`}
              >
                Visa hanterade ({counts.resolvedCount})
              </button>
            )}
          </div>
        ) : (
          visibleFindings.map((finding) => {
            const isOpen = finding.resolutionStatus === 'Öppen'
            const isBusy = mutatingFindingId === finding.id || applyingBatch
            const canApply =
              canEditLines || finding.suggestedActionType === 'INFO_ONLY'
            const stripe = !isOpen
              ? 'border-l-[#CFD5D2] bg-[#F7F8F7]/60'
              : finding.severity === 'Kritisk'
                ? 'border-l-[#B91C1C]'
                : finding.severity === 'Varning'
                  ? 'border-l-[#D97706]'
                  : 'border-l-[#9CA3AF]'

            return (
              <article
                key={finding.id}
                className={`border-l-[3px] px-4 py-3.5 ${stripe}`}
                aria-label={humanizeSwedishText(finding.title)}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {isOpen ? (
                    <SeverityTag severity={finding.severity} />
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11.5px] font-medium ${
                        finding.resolutionStatus === 'Åtgärdad'
                          ? 'bg-[#E6F4EE] text-[#134E4A]'
                          : 'bg-[#ECEEEB] text-[#374151]'
                      }`}
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      {finding.resolutionStatus === 'Åtgärdad'
                        ? 'Åtgärdad'
                        : 'Avvisad'}
                    </span>
                  )}
                  <FindingCategoryBadge category={finding.category} />
                  <span className="text-[#9CA3AF]" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className="text-[11px] text-[#6B7280]"
                    title={`${SOURCE_EXPLANATIONS[finding.source]} Säkerhet: ${Math.round(finding.confidence * 100)} %.`}
                  >
                    {SOURCE_LABELS[finding.source]}
                  </span>
                </div>

                <h4 className="mt-2 text-[13px] font-semibold text-[#111827]">
                  {humanizeSwedishText(finding.title)}
                </h4>
                <p className="mt-0.5 text-xs leading-relaxed text-[#4B5563]">
                  {humanizeSwedishText(finding.explanation)}
                </p>

                {/* Proposed change */}
                {isOpen &&
                  finding.suggestedActionType !== 'INFO_ONLY' &&
                  (finding.targetArticleSku || finding.replacementArticleSku) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[4px] border border-[#E5E8E5] bg-[#F7F8F7] px-3 py-1.5 text-[11.5px]">
                      <span className="font-medium text-[#4B5563]">
                        Föreslagen ändring:
                      </span>
                      {finding.suggestedActionType === 'REPLACE_ARTICLE' ? (
                        <>
                          <span className="font-mono text-[#991B1B] line-through">
                            {finding.targetArticleSku}
                          </span>
                          <ArrowRight
                            className="h-3 w-3 text-[#6B7280]"
                            aria-label="byts mot"
                          />
                          <span className="font-mono font-semibold text-[#134E4A]">
                            {finding.replacementArticleSku}
                          </span>
                          <span className="text-[#111827]">
                            {finding.replacementArticleName}
                          </span>
                        </>
                      ) : finding.suggestedActionType === 'ADD_ARTICLE' ? (
                        <>
                          <span className="font-mono font-semibold text-[#134E4A]">
                            + {finding.targetArticleSku}
                          </span>
                          <span className="text-[#111827]">
                            {finding.targetArticleName}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="font-mono text-[#374151]">
                            {finding.targetArticleSku}
                          </span>
                          <span className="text-[#111827]">
                            {finding.targetArticleName}
                          </span>
                        </>
                      )}
                      {finding.suggestedQuantity !== null && (
                        <span className="font-semibold text-[#111827] tabular-nums">
                          {finding.suggestedActionType === 'ADJUST_QTY'
                            ? '→ '
                            : ''}
                          {formatNumber(finding.suggestedQuantity)}{' '}
                          {unitByArticleId.get(
                            (finding.suggestedActionType === 'REPLACE_ARTICLE'
                              ? finding.replacementArticleId
                              : finding.targetArticleId) ?? -1,
                          ) ?? 'st'}
                        </span>
                      )}
                    </div>
                  )}

                {isOpen && (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {canApply ? (
                        <button
                          type="button"
                          disabled={isBusy || runningReview}
                          onClick={() => void onApplyFinding(finding)}
                          className={btnSmallPrimaryWrap}
                        >
                          {mutatingFindingId === finding.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="whitespace-normal text-left">
                            {getApplyButtonLabel(finding, unitByArticleId)}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11.5px] text-[#4B5563]">
                          Ändringen kan inte göras eftersom listan redan är
                          godkänd.
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isBusy || runningReview}
                        aria-expanded={dismissingId === finding.id}
                        onClick={() => startDismiss(finding.id)}
                        className={btnSmallSecondary}
                      >
                        Avvisa…
                      </button>
                    </div>

                    {dismissingId === finding.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          void handleConfirmDismiss(finding)
                        }}
                        className="rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] p-3"
                      >
                        <label
                          htmlFor={`dismiss-${finding.id}`}
                          className="block text-xs font-medium text-[#374151]"
                        >
                          Varför är detta inte ett problem?
                        </label>
                        <p className="mt-0.5 text-[11px] text-[#6B7280]">
                          Motiveringen sparas i KMA-loggen tillsammans med ditt
                          namn.
                        </p>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            id={`dismiss-${finding.id}`}
                            type="text"
                            autoFocus
                            value={dismissReason}
                            onChange={(e) => setDismissReason(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.stopPropagation()
                                setDismissingId(null)
                              }
                            }}
                            placeholder="t.ex. Befintlig servisledning vid husliv är 25 mm"
                            className={`h-8 flex-1 px-2.5 ${inputBase}`}
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="submit"
                              disabled={!dismissReason.trim() || isBusy}
                              className={btnSmallPrimary}
                            >
                              {mutatingFindingId === finding.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              Avvisa punkten
                            </button>
                            <button
                              type="button"
                              onClick={() => setDismissingId(null)}
                              className={btnSmallSecondary}
                            >
                              Avbryt
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {!isOpen && (
                  <p className="mt-2 border-t border-[#E8EBE8] pt-2 text-[11.5px] text-[#4B5563]">
                    {finding.resolutionStatus === 'Åtgärdad'
                      ? 'Åtgärdad'
                      : 'Avvisad'}{' '}
                    av{' '}
                    <span className="font-medium text-[#111827]">
                      {finding.resolvedBy ?? 'användare'}
                    </span>{' '}
                    {formatDateTime(finding.resolvedAt)}
                    {finding.resolutionNote && (
                      <span> — ”{finding.resolutionNote}”</span>
                    )}
                  </p>
                )}
              </article>
            )
          })
        )}
      </div>

      {/* Technical details — secondary */}
      <details className="group border-t border-[#E8EBE8] bg-[#FAFBFA] px-4 py-2.5 text-xs text-[#4B5563]">
        <summary
          className={`cursor-pointer rounded font-medium text-[#374151] select-none hover:text-[#111827] ${focusRing}`}
        >
          Tekniska detaljer om kontrollen
        </summary>
        <div className="mt-2.5 space-y-2.5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
            <label htmlFor="review-mode" className="font-medium text-[#374151]">
              Kontrollmetod
            </label>
            <select
              id="review-mode"
              value={forceMode}
              onChange={(e) => onForceModeChange(e.target.value as AiForceMode)}
              disabled={runningReview}
              className={`h-8 px-2 ${inputBase}`}
            >
              {AI_MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <p>
            Regelkontrollen körs alltid lokalt. Om en AI-modell är kopplad
            (Integrationer → AI-modell) används den som komplement; annars
            används enbart regelkontrollen.
          </p>
          {lastEngineMeta ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#4B5563]">
              <dt>Läge</dt>
              <dd>{lastEngineMeta.mode}</dd>
              <dt>Motor</dt>
              <dd className="break-words">{lastEngineMeta.providerName}</dd>
              <dt>Modell</dt>
              <dd>{lastEngineMeta.modelName}</dd>
              <dt>Regler</dt>
              <dd>
                {lastEngineMeta.rulesEvaluated} kontrollerade på{' '}
                {lastEngineMeta.executionTimeMs} ms
              </dd>
              {lastSummary && (
                <>
                  <dt>Resultat</dt>
                  <dd>
                    {pluralizeSv(lastSummary.totalFindings, 'punkt', 'punkter')}
                  </dd>
                </>
              )}
              {lastEngineMeta.fallbackReason && (
                <>
                  <dt>Notering</dt>
                  <dd className="font-sans">{lastEngineMeta.fallbackReason}</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-[11px] text-[#6B7280]">
              Motordetaljer visas efter att du kört kontrollen.
            </p>
          )}
        </div>
      </details>
    </section>
  )
}
