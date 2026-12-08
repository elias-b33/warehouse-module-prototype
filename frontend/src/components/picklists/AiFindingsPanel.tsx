import {
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  Loader2,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  CodeBadge,
  FindingCategoryBadge,
  FindingResolutionBadge,
  FindingSeverityBadge,
  FindingSourceBadge,
} from '../ui/StatusBadge'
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
  PicklistDetailDto,
} from '../../types/api'

interface AiFindingsPanelProps {
  picklist: PicklistDetailDto
  runningReview: boolean
  applyingBatch: boolean
  lastEngineMeta: AiEngineMetadataDto | null
  lastSummary: AiReviewSummaryDto | null
  onRunReview: (forceMode: AiForceMode) => Promise<void>
  onApplyFinding: (finding: AiReviewFindingDto) => Promise<void>
  onApplyAllActionable: (findings: AiReviewFindingDto[]) => Promise<void>
  onDismissFinding: (
    finding: AiReviewFindingDto,
    reason: string,
  ) => Promise<void>
  mutatingFindingId: number | null
}

function getApplyButtonLabel(finding: AiReviewFindingDto): string {
  switch (finding.suggestedActionType) {
    case 'ADD_ARTICLE': {
      const qtyPart =
        finding.suggestedQuantity !== null
          ? `${formatNumber(finding.suggestedQuantity)} st `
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
      const qty =
        finding.suggestedQuantity !== null
          ? formatNumber(finding.suggestedQuantity)
          : ''
      return qty ? `Justera antal till ${qty}` : 'Justera antal'
    }
    case 'INFO_ONLY':
    default:
      return 'Kvittera & markera åtgärdad'
  }
}

export function AiFindingsPanel({
  picklist,
  runningReview,
  applyingBatch,
  lastEngineMeta,
  lastSummary,
  onRunReview,
  onApplyFinding,
  onApplyAllActionable,
  onDismissFinding,
  mutatingFindingId,
}: AiFindingsPanelProps) {
  const [forceMode, setForceMode] = useState<AiForceMode>('Auto')
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open')
  const [dismissingId, setDismissingId] = useState<number | null>(null)
  const [dismissReason, setDismissReason] = useState('')

  const counts = useMemo(() => {
    const open = picklist.findings.filter((f) => f.resolutionStatus === 'Öppen')
    const resolved = picklist.findings.filter(
      (f) => f.resolutionStatus !== 'Öppen',
    )
    const criticalOpen = open.filter((f) => f.severity === 'Kritisk').length
    const warningOpen = open.filter((f) => f.severity === 'Varning').length
    const suggestionOpen = open.filter((f) => f.severity === 'Förslag').length
    const actionableOpen = open.filter(
      (f) => f.suggestedActionType !== 'INFO_ONLY',
    )
    return {
      total: picklist.findings.length,
      openCount: open.length,
      resolvedCount: resolved.length,
      criticalOpen,
      warningOpen,
      suggestionOpen,
      actionableOpen,
    }
  }, [picklist.findings])

  const visibleFindings = useMemo(() => {
    const severityWeight: Record<AiReviewFindingDto['severity'], number> = {
      Kritisk: 0,
      Varning: 1,
      Förslag: 2,
    }
    return [...picklist.findings]
      .filter((f) => {
        if (filter === 'open') return f.resolutionStatus === 'Öppen'
        if (filter === 'resolved') return f.resolutionStatus !== 'Öppen'
        return true
      })
      .sort((a, b) => {
        if (a.resolutionStatus === 'Öppen' && b.resolutionStatus !== 'Öppen')
          return -1
        if (a.resolutionStatus !== 'Öppen' && b.resolutionStatus === 'Öppen')
          return 1
        return severityWeight[a.severity] - severityWeight[b.severity]
      })
  }, [picklist.findings, filter])

  const isLocked =
    picklist.status === 'Skickad' || picklist.status === 'Levererad'

  const handleConfirmDismiss = async (finding: AiReviewFindingDto) => {
    if (!dismissReason.trim()) return
    await onDismissFinding(finding, dismissReason.trim())
    setDismissingId(null)
    setDismissReason('')
  }

  const totalBarDenom = Math.max(1, counts.total)

  return (
    <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] border-t-[3px] border-t-[#134E4A] bg-white">
      {/* Architectural Header */}
      <div className="border-b border-[#D9DDD9] px-4 py-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h3 className="text-[13px] font-semibold whitespace-nowrap text-[#111827]">
                Regel- &amp; AI-granskning
              </h3>
              <span className="font-mono text-[11px] whitespace-nowrap text-[#6B7280] tabular-nums">
                {lastEngineMeta
                  ? `${lastEngineMeta.mode} · ${lastEngineMeta.rulesEvaluated} regler · ${lastEngineMeta.executionTimeMs} ms${
                      lastSummary && lastSummary.totalFindings > 0
                        ? ` · ${pluralizeSv(lastSummary.totalFindings, 'avvikelse', 'avvikelser')}`
                        : ''
                    }`
                  : 'Hybrid regelmotor + EU/lokal AI'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {picklist.lastAiReviewedAt
                ? `Senast granskad ${formatDateTime(picklist.lastAiReviewedAt)}`
                : 'Kontrollerar tillbehör, rör-/skivdimensioner, miljöklassning, KMA och saldo.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Välj granskningsläge"
              value={forceMode}
              onChange={(e) => setForceMode(e.target.value as AiForceMode)}
              disabled={runningReview || isLocked}
              className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none disabled:opacity-50"
            >
              <option value="Auto">Auto (Hybrid)</option>
              <option value="LocalHybrid">Lokal regelmotor</option>
              <option value="LiveLlm">Live AI-modell</option>
            </select>

            {counts.actionableOpen.length >= 2 && !isLocked && (
              <button
                type="button"
                disabled={applyingBatch || runningReview}
                onClick={() => void onApplyAllActionable(counts.actionableOpen)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
              >
                {applyingBatch ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#134E4A]" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5 text-[#134E4A]" />
                )}
                Tillämpa alla ({counts.actionableOpen.length})
              </button>
            )}

            <button
              type="button"
              disabled={runningReview || isLocked || picklist.items.length === 0}
              onClick={() => void onRunReview(forceMode)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white transition-colors hover:bg-[#0F3F3C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {runningReview ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Granskar…
                </>
              ) : (
                <>
                  <ScanSearch className="h-3.5 w-3.5" />
                  Kör AI-granskning
                </>
              )}
            </button>
          </div>
        </div>

        {lastEngineMeta?.fallbackReason && (
          <p className="mt-2 border-t border-[#E8EBE8] pt-2 text-[11.5px] text-[#4B5563]">
            <span className="font-medium text-[#111827]">
              {lastEngineMeta.providerName}:
            </span>{' '}
            {lastEngineMeta.fallbackReason}
          </p>
        )}
      </div>

      {/* Filter & Summary Strip */}
      <div className="border-b border-[#D9DDD9] bg-[#F7F8F7] px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-[11.5px] tabular-nums">
            <span className="font-medium text-[#374151]">
              {pluralizeSv(counts.total, 'fynd', 'fynd')}
            </span>
            {counts.criticalOpen > 0 && (
              <span className="font-semibold text-[#B91C1C]">
                {pluralizeSv(counts.criticalOpen, 'kritisk', 'kritiska')}
              </span>
            )}
            {counts.warningOpen > 0 && (
              <span className="font-medium text-[#B45309]">
                {pluralizeSv(counts.warningOpen, 'varning', 'varningar')}
              </span>
            )}
            {counts.suggestionOpen > 0 && (
              <span className="text-[#4B5563]">
                {pluralizeSv(counts.suggestionOpen, 'förslag', 'förslag')}
              </span>
            )}
          </div>

          <div className="inline-flex rounded-[5px] border border-[#CFD5D2] bg-white p-0.5 text-[11.5px]">
            <button
              type="button"
              onClick={() => setFilter('open')}
              className={`rounded-[4px] px-2.5 py-0.5 font-medium transition-colors ${
                filter === 'open'
                  ? 'bg-[#134E4A] text-white'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Öppna ({counts.openCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('resolved')}
              className={`rounded-[4px] px-2.5 py-0.5 font-medium transition-colors ${
                filter === 'resolved'
                  ? 'bg-[#134E4A] text-white'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Hanterade ({counts.resolvedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-[4px] px-2.5 py-0.5 font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-[#134E4A] text-white'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Alla ({counts.total})
            </button>
          </div>
        </div>

        {counts.total > 0 && (
          <div className="mt-2 flex h-1 w-full overflow-hidden rounded-full bg-[#E5E8E5]">
            {counts.criticalOpen > 0 && (
              <div
                className="bg-[#B91C1C]"
                style={{
                  width: `${(counts.criticalOpen / totalBarDenom) * 100}%`,
                }}
              />
            )}
            {counts.warningOpen > 0 && (
              <div
                className="bg-[#D97706]"
                style={{
                  width: `${(counts.warningOpen / totalBarDenom) * 100}%`,
                }}
              />
            )}
            {counts.suggestionOpen > 0 && (
              <div
                className="bg-[#9CA3AF]"
                style={{
                  width: `${(counts.suggestionOpen / totalBarDenom) * 100}%`,
                }}
              />
            )}
            {counts.resolvedCount > 0 && (
              <div
                className="bg-[#134E4A]"
                style={{
                  width: `${(counts.resolvedCount / totalBarDenom) * 100}%`,
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Findings Rows */}
      <div className="divide-y divide-[#E8EBE8]">
        {picklist.findings.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-5 text-xs text-[#374151]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#134E4A]" />
            <div>
              <p className="font-medium text-[#111827]">
                {picklist.aiReviewStatus === 'EjGranskad'
                  ? 'Ingen AI-granskning körd ännu'
                  : 'Inga avvikelser — plocklistan klarar samtliga kontroller'}
              </p>
              <p className="mt-0.5 text-[#6B7280]">
                {picklist.aiReviewStatus === 'EjGranskad'
                  ? 'Klicka på ”Kör AI-granskning” för att kontrollera tillbehör, dimensioner, miljöklassning och KMA.'
                  : 'Alla tekniska regler och KMA-krav uppfylls.'}
              </p>
            </div>
          </div>
        ) : visibleFindings.length === 0 ? (
          <div className="flex items-center justify-between gap-3 px-4 py-5 text-xs">
            <div className="flex items-center gap-2.5 text-[#374151]">
              <CheckCircle2 className="h-4 w-4 text-[#134E4A]" />
              <span>
                {filter === 'open'
                  ? picklist.status === 'Levererad'
                    ? 'Plocklistan är levererad — granskning avslutad.'
                    : picklist.status === 'Skickad'
                      ? 'Plocklistan är skickad — granskning avslutad.'
                      : picklist.status === 'Godkänd' ||
                          picklist.status === 'UnderPlock' ||
                          picklist.status === 'Packad'
                        ? 'Plocklistan är godkänd och i logistikflöde.'
                        : 'Samtliga avvikelser är hanterade. Plocklistan kan godkännas.'
                  : 'Inga hanterade fynd ännu.'}
              </span>
            </div>
            {filter === 'open' && counts.resolvedCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('resolved')}
                className="font-medium text-[#134E4A] hover:underline"
              >
                Visa hanterade ({counts.resolvedCount})
              </button>
            )}
          </div>
        ) : (
          visibleFindings.map((finding) => {
            const isOpen = finding.resolutionStatus === 'Öppen'
            const isBusy = mutatingFindingId === finding.id || applyingBatch
            const leftStripe = !isOpen
              ? 'border-l-[#CFD5D2] bg-[#F7F8F7]/60'
              : finding.severity === 'Kritisk'
                ? 'border-l-[#B91C1C] bg-white'
                : finding.severity === 'Varning'
                  ? 'border-l-[#D97706] bg-white'
                  : 'border-l-[#9CA3AF] bg-white'

            return (
              <div
                key={finding.id}
                className={`border-l-[3px] px-4 py-3.5 ${leftStripe}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <FindingSeverityBadge severity={finding.severity} />
                    <FindingCategoryBadge category={finding.category} />
                    <span className="text-[#D1D5DB]">·</span>
                    <FindingSourceBadge source={finding.source} />
                    {!isOpen && (
                      <FindingResolutionBadge
                        status={finding.resolutionStatus}
                      />
                    )}
                  </div>
                  <span className="font-mono text-[11px] whitespace-nowrap text-[#6B7280] tabular-nums">
                    {Math.round(finding.confidence * 100)} % säkerhet
                  </span>
                </div>

                <h4 className="mt-2 text-[13px] font-semibold text-[#111827]">
                  {humanizeSwedishText(finding.title)}
                </h4>
                <p className="mt-0.5 text-xs leading-relaxed text-[#4B5563]">
                  {humanizeSwedishText(finding.explanation)}
                </p>

                {/* Crisp Diff Line */}
                {(finding.targetArticleSku || finding.replacementArticleSku) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-[4px] border border-[#E5E8E5] bg-[#F7F8F7] px-3 py-1.5 font-mono text-[11.5px]">
                    {finding.suggestedActionType === 'REPLACE_ARTICLE' ? (
                      <>
                        {finding.targetArticleSku && (
                          <span className="text-[#B91C1C] line-through">
                            {finding.targetArticleSku}
                          </span>
                        )}
                        <ArrowRight className="h-3 w-3 text-[#6B7280]" />
                        {finding.replacementArticleSku && (
                          <span className="font-semibold text-[#134E4A]">
                            {finding.replacementArticleSku}
                          </span>
                        )}
                        <span className="font-sans text-[#111827]">
                          {finding.replacementArticleName}
                        </span>
                        {finding.suggestedQuantity !== null && (
                          <span className="text-[#4B5563] tabular-nums">
                            ({formatNumber(finding.suggestedQuantity)} st)
                          </span>
                        )}
                      </>
                    ) : finding.suggestedActionType === 'ADD_ARTICLE' ? (
                      <>
                        {finding.targetArticleSku && (
                          <span className="font-semibold text-[#134E4A]">
                            + {finding.targetArticleSku}
                          </span>
                        )}
                        <span className="font-sans text-[#111827]">
                          {finding.targetArticleName}
                        </span>
                        {finding.suggestedQuantity !== null && (
                          <span className="font-semibold text-[#134E4A] tabular-nums">
                            +{formatNumber(finding.suggestedQuantity)}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        {finding.targetArticleSku && (
                          <CodeBadge>{finding.targetArticleSku}</CodeBadge>
                        )}
                        <span className="font-sans text-[#111827]">
                          {finding.targetArticleName}
                        </span>
                        {finding.suggestedQuantity !== null && (
                          <span className="font-semibold text-[#111827] tabular-nums">
                            → {formatNumber(finding.suggestedQuantity)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                )}

                {isOpen && !isLocked && (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onApplyFinding(finding)}
                        className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#0F3F3C] disabled:opacity-50"
                      >
                        {mutatingFindingId === finding.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )}
                        {getApplyButtonLabel(finding)}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          if (dismissingId === finding.id) {
                            setDismissingId(null)
                            setDismissReason('')
                          } else {
                            setDismissingId(finding.id)
                            setDismissReason('')
                          }
                        }}
                        className="inline-flex h-7 items-center rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F4F2] disabled:opacity-50"
                      >
                        Ignorera med motivering
                      </button>
                    </div>

                    {dismissingId === finding.id && (
                      <div className="rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] p-3">
                        <label className="block text-[11px] font-medium text-[#374151]">
                          Obligatorisk KMA-/revisionsmotivering *
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={dismissReason}
                            onChange={(e) => setDismissReason(e.target.value)}
                            placeholder="t.ex. Befintlig servisledning vid husliv använder 25 mm…"
                            className="flex-1 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!dismissReason.trim() || isBusy}
                              onClick={() => void handleConfirmDismiss(finding)}
                              className="rounded-[5px] bg-[#134E4A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-40"
                            >
                              Bekräfta
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDismissingId(null)
                                setDismissReason('')
                              }}
                              className="rounded-[5px] px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:bg-[#E5E8E5]"
                            >
                              Avbryt
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {!isOpen && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EBE8] pt-2 text-[11px] text-[#6B7280]">
                    <div>
                      <span className="font-medium text-[#374151]">
                        {finding.resolutionStatus}
                      </span>{' '}
                      av{' '}
                      <span className="font-medium text-[#111827]">
                        {finding.resolvedBy ?? 'Användare'}
                      </span>
                      {finding.resolutionNote && (
                        <span> — ”{finding.resolutionNote}”</span>
                      )}
                    </div>
                    <span className="whitespace-nowrap tabular-nums">
                      {formatDateTime(finding.resolvedAt)}
                    </span>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
