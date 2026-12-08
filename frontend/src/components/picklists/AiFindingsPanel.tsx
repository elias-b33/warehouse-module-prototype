import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Cpu,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wrench,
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
  formatSek,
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
  lastEngineMeta: AiEngineMetadataDto | null
  lastSummary: AiReviewSummaryDto | null
  onRunReview: (forceMode: AiForceMode) => Promise<void>
  onApplyFinding: (finding: AiReviewFindingDto) => Promise<void>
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
  lastEngineMeta,
  lastSummary,
  onRunReview,
  onApplyFinding,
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
    return {
      total: picklist.findings.length,
      openCount: open.length,
      resolvedCount: resolved.length,
      criticalOpen,
      warningOpen,
      suggestionOpen,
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

  return (
    <section className="overflow-hidden rounded-2xl border border-amber-200/90 bg-white shadow-sm">
      {/* Header Bar */}
      <div className="border-b border-amber-200/70 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 px-5 py-4 text-white">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/35">
                <Sparkles className="h-3.5 w-3.5" />
                Hybrid AI-granskning
              </span>
              {lastEngineMeta ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 ring-1 ring-slate-700">
                  <Cpu className="h-3 w-3 text-amber-400" />
                  {lastEngineMeta.mode} · {lastEngineMeta.rulesEvaluated} regler ·{' '}
                  {lastEngineMeta.executionTimeMs} ms
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 ring-1 ring-slate-700">
                  <Cpu className="h-3 w-3 text-slate-400" />
                  Hybrid Regelmotor + valfri Live AI-modell
                </span>
              )}
            </div>
            <h3 className="text-base font-bold tracking-tight text-white">
              Automatisk kontroll av tillbehör, dimensioner, miljöklassning &amp; KMA
            </h3>
            <p className="text-xs text-slate-300">
              {picklist.lastAiReviewedAt
                ? `Senast granskad ${formatDateTime(picklist.lastAiReviewedAt)}`
                : 'Plocklistan har ännu inte AI-granskats. Kör granskning före godkännande.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Välj granskningsläge"
              value={forceMode}
              onChange={(e) => setForceMode(e.target.value as AiForceMode)}
              disabled={runningReview || isLocked}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-medium text-slate-200 focus:border-amber-400 focus:outline-none disabled:opacity-50"
            >
              <option value="Auto">Läge: Auto (Hybrid)</option>
              <option value="LocalHybrid">Läge: Hybrid Lokal</option>
              <option value="LiveLlm">Läge: Live LLM</option>
            </select>

            <button
              type="button"
              disabled={runningReview || isLocked || picklist.items.length === 0}
              onClick={() => void onRunReview(forceMode)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition-all hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {runningReview ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Granskar plocklista…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Kör AI-granskning
                </>
              )}
            </button>
          </div>
        </div>

        {/* Engine Metadata / Fallback Info Strip */}
        {lastEngineMeta && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-800/80 px-3 py-2 text-[11px] text-slate-300 ring-1 ring-slate-700/80">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-white">
                {lastEngineMeta.providerName}
              </span>
              <span className="font-mono text-slate-400">
                ({lastEngineMeta.modelName})
              </span>
              {lastEngineMeta.fallbackReason && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Info className="h-3 w-3 shrink-0" />
                  {lastEngineMeta.fallbackReason}
                </span>
              )}
            </div>
            {lastSummary && lastSummary.estimatedRiskSavingsSek > 0 && (
              <span className="font-semibold text-emerald-400 tabular-nums">
                Identifierad riskbesparing:{' '}
                {formatSek(lastSummary.estimatedRiskSavingsSek)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Filter & Counter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200 tabular-nums">
            Totalt: {counts.total}
          </span>
          {counts.criticalOpen > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 font-semibold text-white tabular-nums">
              {counts.criticalOpen} kritiska öppna
            </span>
          )}
          {counts.warningOpen > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 font-semibold text-amber-900 tabular-nums">
              {counts.warningOpen} varningar
            </span>
          )}
          {counts.suggestionOpen > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 font-semibold text-blue-800 tabular-nums">
              {counts.suggestionOpen} förslag
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setFilter('open')}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
              filter === 'open'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Öppna ({counts.openCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('resolved')}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
              filter === 'resolved'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hanterade ({counts.resolvedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alla ({counts.total})
          </button>
        </div>
      </div>

      {/* Findings List */}
      <div className="space-y-3 p-5">
        {picklist.findings.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold">
                {picklist.aiReviewStatus === 'EjGranskad'
                  ? 'Ingen AI-granskning körd ännu'
                  : 'Inga avvikelser hittades — plocklistan är godkänd!'}
              </p>
              <p className="text-xs text-emerald-800">
                {picklist.aiReviewStatus === 'EjGranskad'
                  ? 'Klicka på "Kör AI-granskning" ovan för att kontrollera tillbehör, dimensioner, miljöklassning och KMA.'
                  : 'Alla tekniska regler, tillbehörskrav och KMA-krav uppfylls.'}
              </p>
            </div>
          </div>
        ) : visibleFindings.length === 0 ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  {filter === 'open'
                    ? 'Alla AI-fynd är hanterade!'
                    : 'Inga hanterade fynd ännu'}
                </p>
                <p className="text-xs text-emerald-800">
                  {filter === 'open'
                    ? 'Plocklistan är redo att godkännas och släppas till lagergolvet.'
                    : 'Åtgärda eller avvisa öppna fynd för att se revisionshistorik här.'}
                </p>
              </div>
            </div>
            {filter === 'open' && counts.resolvedCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('resolved')}
                className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Visa hanterade ({counts.resolvedCount})
              </button>
            )}
          </div>
        ) : (
          visibleFindings.map((finding) => {
            const isOpen = finding.resolutionStatus === 'Öppen'
            const isBusy = mutatingFindingId === finding.id
            const accentClass = !isOpen
              ? 'border-l-slate-300 bg-slate-50/70'
              : finding.severity === 'Kritisk'
                ? 'border-l-red-600 bg-red-50/30'
                : finding.severity === 'Varning'
                  ? 'border-l-amber-500 bg-amber-50/30'
                  : 'border-l-blue-500 bg-blue-50/20'

            return (
              <div
                key={finding.id}
                className={`rounded-xl border border-slate-200 border-l-4 p-4 transition-all ${accentClass}`}
              >
                {/* Badges Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FindingSeverityBadge severity={finding.severity} />
                    <FindingCategoryBadge category={finding.category} />
                    <FindingSourceBadge source={finding.source} />
                    {!isOpen && (
                      <FindingResolutionBadge
                        status={finding.resolutionStatus}
                      />
                    )}
                  </div>
                  <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 tabular-nums">
                    {Math.round(finding.confidence * 100)} % säkerhet
                  </span>
                </div>

                {/* Title & Explanation */}
                <h4 className="mt-2.5 text-sm font-bold text-slate-900">
                  {finding.title}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {finding.explanation}
                </p>

                {/* Concrete Action Diff Preview */}
                {(finding.targetArticleSku || finding.replacementArticleSku) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg bg-white/90 px-3 py-2 text-xs ring-1 ring-slate-200/90">
                    <Wrench className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    {finding.suggestedActionType === 'REPLACE_ARTICLE' ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-500">Föreslagen korrigering:</span>
                        {finding.targetArticleSku && (
                          <CodeBadge className="line-through opacity-75">
                            {finding.targetArticleSku}
                          </CodeBadge>
                        )}
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        {finding.replacementArticleSku && (
                          <CodeBadge className="bg-emerald-50 text-emerald-900 ring-emerald-300">
                            {finding.replacementArticleSku}
                          </CodeBadge>
                        )}
                        <span className="font-medium text-slate-900">
                          {finding.replacementArticleName}
                        </span>
                        {finding.suggestedQuantity !== null && (
                          <span className="font-semibold text-slate-700 tabular-nums">
                            ({formatNumber(finding.suggestedQuantity)} st)
                          </span>
                        )}
                      </span>
                    ) : finding.suggestedActionType === 'ADD_ARTICLE' ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-500">Föreslaget tillägg:</span>
                        {finding.targetArticleSku && (
                          <CodeBadge className="bg-amber-50 text-amber-900 ring-amber-300">
                            {finding.targetArticleSku}
                          </CodeBadge>
                        )}
                        <span className="font-medium text-slate-900">
                          {finding.targetArticleName}
                        </span>
                        {finding.suggestedQuantity !== null && (
                          <span className="font-semibold text-amber-800 tabular-nums">
                            +{formatNumber(finding.suggestedQuantity)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-500">Berörd artikel:</span>
                        {finding.targetArticleSku && (
                          <CodeBadge>{finding.targetArticleSku}</CodeBadge>
                        )}
                        <span className="font-medium text-slate-900">
                          {finding.targetArticleName}
                        </span>
                        {finding.suggestedQuantity !== null && (
                          <span className="font-semibold text-slate-800 tabular-nums">
                            → Nytt antal: {formatNumber(finding.suggestedQuantity)}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                )}

                {/* Human-in-the-Loop Action Bar */}
                {isOpen && !isLocked && (
                  <div className="mt-3.5 space-y-2.5 border-t border-slate-200/80 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onApplyFinding(finding)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-amber-700 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Ban className="h-3.5 w-3.5 text-slate-500" />
                        Ignorera med motivering
                      </button>
                    </div>

                    {dismissingId === finding.id && (
                      <div className="rounded-lg border border-slate-300 bg-white p-3 shadow-xs">
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Obligatorisk KMA-/revisionsmotivering *
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={dismissReason}
                            onChange={(e) => setDismissReason(e.target.value)}
                            placeholder="t.ex. Befintlig servisledning vid husliv använder 25mm..."
                            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!dismissReason.trim() || isBusy}
                              onClick={() => void handleConfirmDismiss(finding)}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                            >
                              Bekräfta ignorering
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDismissingId(null)
                                setDismissReason('')
                              }}
                              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                            >
                              Avbryt
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Audit Trail Footer for Resolved Findings */}
                {!isOpen && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-600">
                    <div>
                      <span className="font-semibold text-slate-800">
                        {finding.resolutionStatus === 'Åtgärdad'
                          ? 'Åtgärdad'
                          : 'Ignorerad'}
                      </span>{' '}
                      av{' '}
                      <span className="font-semibold text-slate-900">
                        {finding.resolvedBy ?? 'Användare'}
                      </span>
                      {finding.resolutionNote && (
                        <span> — ”{finding.resolutionNote}”</span>
                      )}
                    </div>
                    <span className="text-slate-400">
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
