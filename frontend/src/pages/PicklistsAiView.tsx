import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Info,
  Loader2,
  MapPin,
  OctagonAlert,
  Plus,
  RotateCcw,
  ScanSearch,
  Search,
  Send,
  ShieldAlert,
  Truck,
  Warehouse,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AiFindingsPanel } from '../components/picklists/AiFindingsPanel'
import { ConfirmActionModal } from '../components/picklists/ConfirmActionModal'
import { CreatePicklistModal } from '../components/picklists/CreatePicklistModal'
import { PicklistItemsSection } from '../components/picklists/PicklistItemsSection'
import { PicklistPhaseBadge } from '../components/picklists/PicklistPhaseBadge'
import { ReturnMaterialsModal } from '../components/picklists/ReturnMaterialsModal'
import { WarehousePickMode } from '../components/picklists/WarehousePickMode'
import {
  FINDINGS_PANEL_ID,
  PICKLIST_FILTERS,
  WORKFLOW_STEPS,
  getCurrentStepIndex,
  getPicklistPhase,
  matchesPicklistFilter,
  type PicklistFilterKey,
  type PicklistPhase,
} from '../components/picklists/picklistWorkflow'
import {
  btnGhost,
  btnPrimary,
  btnSecondary,
  focusRing,
  inputBase,
} from '../components/picklists/picklistStyles'
import { ErrorBanner, PageSkeleton } from '../components/ui/StateBlocks'
import { StockMovementBadge, TransportStatusBadge } from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  ENVIRONMENT_TYPE_LABELS,
  KMA_STATUS_LABELS,
  formatDate,
  formatNumber,
  formatSek,
  formatShortDateTime,
  formatWeight,
  getErrorMessage,
  pluralizeSv,
} from '../lib/format'
import type {
  AiEngineMetadataDto,
  AiForceMode,
  AiReviewFindingDto,
  AiReviewSummaryDto,
  ArticleDto,
  PicklistDetailDto,
  PicklistItemDto,
  PicklistStatus,
  PicklistSummaryDto,
  ProjectListItemDto,
} from '../types/api'
import type { NavigationIntent } from '../types/navigation'

interface PicklistsAiViewProps {
  initialPicklistId?: number
  openCreateInitially?: boolean
  /** With openCreateInitially: preselect this project in the create form */
  createForProjectId?: number
  onConsumedCreateTrigger?: () => void
  /** Fires when the user selects (or creates) a different picklist — for URL sync */
  onSelectedPicklistChange?: (id: number | null) => void
  operatorName: string
  refreshSignal: number
  onDataMutated: () => void
  onNavigate: (intent: NavigationIntent) => void
}

type DialogKind = 'approveUnreviewed' | 'override' | 'dispatch' | 'deliver' | null

interface LastReview {
  picklistId: number
  meta: AiEngineMetadataDto
  summary: AiReviewSummaryDto
}

function phaseForDetail(detail: PicklistDetailDto): PicklistPhase {
  const open = detail.findings.filter((f) => f.resolutionStatus === 'Öppen')
  return getPicklistPhase({
    status: detail.status,
    aiReviewStatus: detail.aiReviewStatus,
    lastAiReviewedAt: detail.lastAiReviewedAt,
    itemCount: detail.items.length,
    openFindingsCount: open.length,
    criticalFindingsCount: open.filter((f) => f.severity === 'Kritisk').length,
  })
}

function phaseForSummary(pl: PicklistSummaryDto): PicklistPhase {
  return getPicklistPhase({
    status: pl.status,
    aiReviewStatus: pl.aiReviewStatus,
    lastAiReviewedAt: pl.lastAiReviewedAt,
    itemCount: pl.itemCount,
    openFindingsCount: pl.openFindingsCount,
    criticalFindingsCount: pl.criticalFindingsCount,
  })
}

const STATUS_FEEDBACK: Partial<
  Record<PicklistStatus, (pl: PicklistDetailDto) => [string, string]>
> = {
  Godkänd: (pl) => [
    `${pl.picklistNumber} är godkänd`,
    'Materialet är reserverat i lagret. Nästa steg: lagret plockar.',
  ],
  UnderPlock: (pl) => [
    `Plock startat för ${pl.picklistNumber}`,
    'Plockläget är öppet, sorterat efter hylla.',
  ],
  Packad: (pl) => [
    `${pl.picklistNumber} är packad`,
    'Nästa steg: boka transport vid behov och skicka listan.',
  ],
  Skickad: (pl) => [
    `${pl.picklistNumber} är skickad`,
    'Materialet är draget från lagret och kostnaden bokförd på projektet (Fortnox och KMA-plattformen uppdateras).',
  ],
  Levererad: (pl) => [
    `${pl.picklistNumber} är levererad`,
    'Överblivet material kan registreras som retur.',
  ],
}

export function PicklistsAiView({
  initialPicklistId,
  openCreateInitially,
  createForProjectId,
  onConsumedCreateTrigger,
  onSelectedPicklistChange,
  operatorName,
  refreshSignal,
  onDataMutated,
  onNavigate,
}: PicklistsAiViewProps) {
  const toast = useToast()
  const detailTopRef = useRef<HTMLDivElement | null>(null)

  // ---------------------------------------------------------------------------
  // Selection & deep-link props ("adjust state when a prop changes" pattern)
  // ---------------------------------------------------------------------------
  const [selectedId, setSelectedId] = useState<number | null>(initialPicklistId ?? null)
  const [prevInitialId, setPrevInitialId] = useState(initialPicklistId)
  if (prevInitialId !== initialPicklistId) {
    setPrevInitialId(initialPicklistId)
    if (initialPicklistId !== undefined) setSelectedId(initialPicklistId)
  }

  const [showCreate, setShowCreate] = useState(Boolean(openCreateInitially))
  const [createProjectId, setCreateProjectId] = useState<number | undefined>(
    openCreateInitially ? createForProjectId : undefined,
  )
  const [prevOpenCreate, setPrevOpenCreate] = useState(openCreateInitially)
  if (prevOpenCreate !== openCreateInitially) {
    setPrevOpenCreate(openCreateInitially)
    if (openCreateInitially) {
      setShowCreate(true)
      setCreateProjectId(createForProjectId)
    }
  }

  useEffect(() => {
    if (openCreateInitially) onConsumedCreateTrigger?.()
  }, [openCreateInitially, onConsumedCreateTrigger])

  // ---------------------------------------------------------------------------
  // Data: list, reference data and details (stale responses are ignored)
  // ---------------------------------------------------------------------------
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<PicklistFilterKey>('all')
  const [listVersion, setListVersion] = useState(0)
  const [listState, setListState] = useState<{
    list: PicklistSummaryDto[]
    error: string | null
  } | null>(null)

  const [refsVersion, setRefsVersion] = useState(0)
  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [articles, setArticles] = useState<ArticleDto[]>([])

  const [details, setDetails] = useState<Record<number, PicklistDetailDto>>({})
  const [detailErrors, setDetailErrors] = useState<Record<number, string>>({})
  const [detailVersion, setDetailVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    const term = search.trim()
    const timer = window.setTimeout(
      () => {
        api
          .getPicklists({ search: term || undefined })
          .then((list) => {
            if (!cancelled) setListState({ list, error: null })
          })
          .catch((err: unknown) => {
            if (!cancelled)
              setListState((prev) => ({
                list: prev?.list ?? [],
                error: getErrorMessage(err),
              }))
          })
      },
      term ? 250 : 0,
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [search, refreshSignal, listVersion])

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getProjects(), api.getArticles()])
      .then(([projList, artList]) => {
        if (cancelled) return
        setProjects(projList)
        setArticles(artList)
      })
      .catch(() => {
        // The list/detail requests surface connection problems; reference data is best-effort.
      })
    return () => {
      cancelled = true
    }
  }, [refreshSignal, refsVersion])

  const list = useMemo(() => listState?.list ?? [], [listState])
  const effectiveSelectedId = selectedId ?? list[0]?.id ?? null

  useEffect(() => {
    if (effectiveSelectedId === null) return
    let cancelled = false
    const id = effectiveSelectedId
    api
      .getPicklist(id)
      .then((d) => {
        if (cancelled) return
        setDetails((prev) => ({ ...prev, [d.id]: d }))
        setDetailErrors((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setDetailErrors((prev) => ({ ...prev, [id]: getErrorMessage(err) }))
      })
    return () => {
      cancelled = true
    }
  }, [effectiveSelectedId, refreshSignal, detailVersion])

  const detail = effectiveSelectedId !== null ? details[effectiveSelectedId] : undefined
  const detailError =
    effectiveSelectedId !== null ? detailErrors[effectiveSelectedId] : undefined

  // ---------------------------------------------------------------------------
  // UI state
  // ---------------------------------------------------------------------------
  const [forceMode, setForceMode] = useState<AiForceMode>('Auto')
  const [runningReview, setRunningReview] = useState(false)
  const [applyingBatch, setApplyingBatch] = useState(false)
  const [mutatingFindingId, setMutatingFindingId] = useState<number | null>(null)
  const [lastReview, setLastReview] = useState<LastReview | null>(null)
  const [statusBusy, setStatusBusy] = useState<PicklistStatus | null>(null)
  const [savingPickProgress, setSavingPickProgress] = useState(false)
  const [pickModeOverride, setPickModeOverride] = useState<Record<number, boolean>>({})
  const [dialog, setDialog] = useState<DialogKind>(null)
  const [overrideNote, setOverrideNote] = useState('')
  const [showReturn, setShowReturn] = useState(false)

  const unitByArticleId = useMemo(() => {
    const map = new Map<number, string>()
    for (const a of articles) map.set(a.id, a.unit)
    for (const i of detail?.items ?? []) map.set(i.articleId, i.unit)
    return map
  }, [articles, detail])

  const filterCounts = useMemo(() => {
    const counts: Record<PicklistFilterKey, number> = {
      all: list.length,
      prepare: 0,
      warehouse: 0,
      shipped: 0,
    }
    for (const pl of list) {
      if (matchesPicklistFilter(pl.status, 'prepare')) counts.prepare += 1
      if (matchesPicklistFilter(pl.status, 'warehouse')) counts.warehouse += 1
      if (matchesPicklistFilter(pl.status, 'shipped')) counts.shipped += 1
    }
    return counts
  }, [list])

  const filteredList = useMemo(
    () => list.filter((pl) => matchesPicklistFilter(pl.status, filter)),
    [list, filter],
  )

  const phase = detail ? phaseForDetail(detail) : null
  const openCriticalFindings = useMemo(
    () =>
      detail?.findings.filter(
        (f) => f.resolutionStatus === 'Öppen' && f.severity === 'Kritisk',
      ) ?? [],
    [detail],
  )
  const shortageItems = useMemo(
    () =>
      detail && (detail.status === 'Utkast' || detail.status === 'AiGranskad')
        ? detail.items.filter((i) => i.requestedQuantity > i.availableQuantity)
        : [],
    [detail],
  )

  const stockBlocksApproval = shortageItems.length > 0
  const stockBlockReason =
    'Kan inte godkännas: lagret har inte tillräckligt för alla rader. Minska antalet eller fyll på lagret.'

  const canEditLines =
    detail !== undefined && (detail.status === 'Utkast' || detail.status === 'AiGranskad')
  const canUsePickMode =
    detail !== undefined && (detail.status === 'Godkänd' || detail.status === 'UnderPlock')
  const inPickMode =
    detail !== undefined &&
    canUsePickMode &&
    (pickModeOverride[detail.id] ?? detail.status === 'UnderPlock')

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  const selectPicklist = (id: number) => {
    if (id === effectiveSelectedId) return
    setSelectedId(id)
    setDialog(null)
    onSelectedPicklistChange?.(id)
    // On narrow screens the list sits above the detail — bring the detail into view.
    if (window.matchMedia('(max-width: 1279px)').matches) {
      window.requestAnimationFrame(() =>
        detailTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      )
    }
  }

  const storeDetail = (updated: PicklistDetailDto, options?: { stockChanged?: boolean }) => {
    setDetails((prev) => ({ ...prev, [updated.id]: updated }))
    setListVersion((v) => v + 1)
    if (options?.stockChanged) setRefsVersion((v) => v + 1)
    onDataMutated()
  }

  const scrollToFindings = () => {
    const panel = document.getElementById(FINDINGS_PANEL_ID)
    if (panel) {
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' })
      panel.focus({ preventScroll: true })
    }
  }

  const setPickMode = (id: number, on: boolean) =>
    setPickModeOverride((prev) => ({ ...prev, [id]: on }))

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------
  const handleRunReview = async () => {
    if (!detail) return
    const target = detail
    setRunningReview(true)
    try {
      const result = await api.runPicklistAiReview(target.id, {
        triggeredBy: operatorName,
        forceMode,
      })
      setLastReview({
        picklistId: target.id,
        meta: result.engineMetadata,
        summary: result.summary,
      })
      storeDetail(result.picklist)
      const { totalFindings, criticalCount } = result.summary
      if (totalFindings === 0) {
        toast.success(
          `${target.picklistNumber}: inga problem hittades`,
          'Listan kan godkännas.',
        )
      } else {
        toast.warning(
          `${target.picklistNumber}: ${pluralizeSv(totalFindings, 'punkt', 'punkter')} att se över`,
          criticalCount > 0
            ? `${pluralizeSv(criticalCount, 'kritisk punkt', 'kritiska punkter')} måste åtgärdas eller avvisas innan listan kan godkännas.`
            : 'Inga kritiska problem – se över varningarna och godkänn.',
        )
        window.requestAnimationFrame(scrollToFindings)
      }
    } catch (err) {
      toast.error('Kontrollen kunde inte köras', getErrorMessage(err))
    } finally {
      setRunningReview(false)
    }
  }

  const handleApplyFinding = async (finding: AiReviewFindingDto) => {
    if (!detail) return
    const target = detail
    setMutatingFindingId(finding.id)
    try {
      const res = await api.applyPicklistFinding(target.id, finding.id, {
        resolvedBy: operatorName,
        resolutionNote:
          finding.suggestedActionType === 'INFO_ONLY'
            ? 'Kontrollerad och kvitterad.'
            : 'Föreslagen ändring genomförd.',
      })
      toast.success(
        finding.suggestedActionType === 'INFO_ONLY' ? 'Punkten är kvitterad' : 'Ändringen är gjord',
        res.actionSummary,
      )
      storeDetail(res.picklist)
    } catch (err) {
      toast.error('Ändringen kunde inte göras', getErrorMessage(err))
      setDetailVersion((v) => v + 1)
    } finally {
      setMutatingFindingId(null)
    }
  }

  const handleApplyAll = async (findings: AiReviewFindingDto[]) => {
    if (!detail || findings.length === 0) return
    const target = detail
    setApplyingBatch(true)
    let applied = 0
    let latest: PicklistDetailDto | undefined
    try {
      for (const f of findings) {
        const res = await api.applyPicklistFinding(target.id, f.id, {
          resolvedBy: operatorName,
          resolutionNote: 'Föreslagen ändring genomförd (alla på en gång).',
        })
        applied += 1
        latest = res.picklist
      }
      toast.success(
        `${pluralizeSv(applied, 'ändring', 'ändringar')} gjorda på ${target.picklistNumber}`,
        'Raderna, vikten och kostnaden är uppdaterade.',
      )
    } catch (err) {
      toast.error(
        `${applied} av ${findings.length} ändringar gjordes innan ett fel uppstod`,
        getErrorMessage(err),
      )
      setDetailVersion((v) => v + 1)
    } finally {
      if (latest) storeDetail(latest)
      setApplyingBatch(false)
    }
  }

  const handleDismissFinding = async (
    finding: AiReviewFindingDto,
    reason: string,
  ): Promise<boolean> => {
    if (!detail) return false
    const target = detail
    setMutatingFindingId(finding.id)
    try {
      const res = await api.dismissPicklistFinding(target.id, finding.id, {
        resolvedBy: operatorName,
        resolutionNote: reason,
      })
      toast.info('Punkten är avvisad', `Motiveringen sparades i KMA-loggen av ${operatorName}.`)
      storeDetail(res.picklist)
      return true
    } catch (err) {
      toast.error('Punkten kunde inte avvisas', getErrorMessage(err))
      return false
    } finally {
      setMutatingFindingId(null)
    }
  }

  const transition = async (
    targetStatus: PicklistStatus,
    options?: { override?: boolean; note?: string },
  ): Promise<boolean> => {
    if (!detail) return false
    const target = detail
    setStatusBusy(targetStatus)
    try {
      const updated = await api.updatePicklistStatus(target.id, {
        targetStatus,
        performedBy: operatorName,
        note: options?.note ?? null,
        overrideOpenCriticalFindings: options?.override ?? false,
      })
      const feedback = STATUS_FEEDBACK[targetStatus]?.(updated)
      if (feedback) toast.success(feedback[0], feedback[1])
      storeDetail(updated, {
        stockChanged: targetStatus === 'Godkänd' || targetStatus === 'Skickad',
      })
      return true
    } catch (err) {
      toast.error('Steget kunde inte genomföras', getErrorMessage(err))
      setDetailVersion((v) => v + 1)
      return false
    } finally {
      setStatusBusy(null)
    }
  }

  const requestApprove = () => {
    if (!detail || stockBlocksApproval) return
    if (detail.aiReviewStatus === 'EjGranskad') {
      setDialog('approveUnreviewed')
    } else if (openCriticalFindings.length > 0) {
      setOverrideNote('')
      setDialog('override')
    } else {
      void transition('Godkänd')
    }
  }

  const confirmApproveUnreviewed = async () => {
    if (openCriticalFindings.length > 0) {
      setOverrideNote('')
      setDialog('override')
      return
    }
    const ok = await transition('Godkänd', {
      note: 'Godkänd utan kontroll av listan.',
    })
    if (ok) setDialog(null)
  }

  const confirmOverride = async () => {
    const note = overrideNote.trim()
    if (!note) return
    const ok = await transition('Godkänd', { override: true, note })
    if (ok) setDialog(null)
  }

  const startPicking = async () => {
    if (!detail) return
    const id = detail.id
    if (detail.status === 'UnderPlock') {
      setPickMode(id, true)
      return
    }
    const ok = await transition('UnderPlock')
    if (ok) setPickMode(id, true)
  }

  const markPacked = async () => {
    if (!detail) return
    const id = detail.id
    const ok = await transition('Packad')
    if (ok) setPickMode(id, false)
  }

  const confirmDispatch = async () => {
    const ok = await transition('Skickad')
    if (ok) setDialog(null)
  }

  const confirmDeliver = async () => {
    const ok = await transition('Levererad', { note: 'Leverans bekräftad i plocklistan.' })
    if (ok) setDialog(null)
  }

  const handleSavePickProgress = async (
    items: { picklistItemId: number; pickedQuantity: number; notes?: string }[],
  ): Promise<boolean> => {
    if (!detail) return false
    const target = detail
    setSavingPickProgress(true)
    try {
      const updated = await api.updatePickProgress(target.id, {
        performedBy: operatorName,
        items,
      })
      toast.success('Plockat antal sparat', `${target.picklistNumber} uppdaterad av ${operatorName}.`)
      storeDetail(updated)
      return true
    } catch (err) {
      toast.error('Plockat antal kunde inte sparas', getErrorMessage(err))
      return false
    } finally {
      setSavingPickProgress(false)
    }
  }

  const handleAddItem = async (
    articleId: number,
    quantity: number,
    notes?: string | null,
  ): Promise<boolean> => {
    if (!detail) return false
    const target = detail
    const article = articles.find((a) => a.id === articleId)
    try {
      const updated = await api.addPicklistItem(target.id, {
        articleId,
        requestedQuantity: quantity,
        notes: notes ?? null,
      })
      toast.success(
        `${article?.name ?? 'Artikeln'} har lagts till`,
        `${formatNumber(quantity)} ${article?.unit ?? 'st'} på ${target.picklistNumber}.${
          target.lastAiReviewedAt ? ' Kontrollera listan igen innan du godkänner.' : ''
        }`,
      )
      storeDetail(updated)
      return true
    } catch (err) {
      toast.error('Artikeln kunde inte läggas till', getErrorMessage(err))
      return false
    }
  }

  const handleUpdateQuantity = async (item: PicklistItemDto, quantity: number) => {
    if (!detail) return false
    const target = detail
    try {
      const updated = await api.updatePicklistItem(target.id, item.id, {
        requestedQuantity: quantity,
      })
      toast.success(
        'Antalet är ändrat',
        `${item.articleName}: ${formatNumber(item.requestedQuantity)} → ${formatNumber(quantity)} ${item.unit}.`,
      )
      storeDetail(updated)
      return true
    } catch (err) {
      toast.error('Antalet kunde inte ändras', getErrorMessage(err))
      return false
    }
  }

  const handleDeleteItem = async (item: PicklistItemDto) => {
    if (!detail) return false
    const target = detail
    try {
      const updated = await api.deletePicklistItem(target.id, item.id)
      storeDetail(updated)
      return true
    } catch (err) {
      toast.error('Raden kunde inte tas bort', getErrorMessage(err))
      return false
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  if (listState === null) {
    return <PageSkeleton />
  }

  const listError = listState.error
  const engineMetaForDetail =
    lastReview && detail && lastReview.picklistId === detail.id ? lastReview : null
  const currentStep = detail ? getCurrentStepIndex(detail.status) : 0
  const busy = statusBusy !== null

  const dispatchCost = detail
    ? detail.items.reduce(
        (sum, i) =>
          sum + (i.pickedQuantity > 0 ? i.pickedQuantity : i.requestedQuantity) * i.unitPriceSnapshotSek,
        0,
      )
    : 0
  const openTransport = detail?.transports.find((t) => t.status !== 'Levererad')

  const renderNextStepActions = () => {
    if (!detail || !phase) return null
    switch (phase.key) {
      case 'empty':
        return (
          <button
            type="button"
            className={btnPrimary}
            onClick={() => document.getElementById('add-article-search')?.focus()}
          >
            <Plus className="h-3.5 w-3.5" />
            Lägg till material
          </button>
        )
      case 'notReviewed':
      case 'reviewOutdated':
        return (
          <>
            <button
              type="button"
              className={btnPrimary}
              disabled={runningReview || busy}
              onClick={() => void handleRunReview()}
            >
              {runningReview ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ScanSearch className="h-3.5 w-3.5" />
              )}
              {phase.key === 'reviewOutdated' ? 'Kontrollera listan igen' : 'Kontrollera listan'}
            </button>
            <button
              type="button"
              className={btnGhost}
              disabled={runningReview || busy || stockBlocksApproval}
              title={stockBlocksApproval ? stockBlockReason : undefined}
              onClick={requestApprove}
            >
              Godkänn utan kontroll…
            </button>
          </>
        )
      case 'blocked':
        return (
          <>
            <button type="button" className={btnPrimary} onClick={scrollToFindings}>
              <OctagonAlert className="h-3.5 w-3.5" />
              Visa det som måste åtgärdas
            </button>
            <button
              type="button"
              className={btnGhost}
              disabled={busy || stockBlocksApproval}
              title={stockBlocksApproval ? stockBlockReason : undefined}
              onClick={requestApprove}
            >
              Godkänn ändå…
            </button>
          </>
        )
      case 'reviewWarnings':
      case 'readyToApprove':
        return (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || runningReview || stockBlocksApproval}
            title={stockBlocksApproval ? stockBlockReason : undefined}
            onClick={requestApprove}
          >
            {statusBusy === 'Godkänd' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            Godkänn och reservera lager
          </button>
        )
      case 'approved':
        return (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy}
            onClick={() => void startPicking()}
          >
            {statusBusy === 'UnderPlock' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Warehouse className="h-3.5 w-3.5" />
            )}
            Starta plock
          </button>
        )
      case 'picking':
        return inPickMode ? (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setPickMode(detail.id, false)}
          >
            Visa översikt
          </button>
        ) : (
          <button
            type="button"
            className={btnPrimary}
            onClick={() => setPickMode(detail.id, true)}
          >
            <Warehouse className="h-3.5 w-3.5" />
            Fortsätt plocka
          </button>
        )
      case 'packed':
        return (
          <>
            <button
              type="button"
              className={btnPrimary}
              disabled={busy}
              onClick={() => setDialog('dispatch')}
            >
              <Send className="h-3.5 w-3.5" />
              Skicka och dra från lager…
            </button>
            {detail.transports.length === 0 && (
              <button
                type="button"
                className={btnSecondary}
                onClick={() =>
                  onNavigate({ page: 'transports', bookTransportPicklistId: detail.id })
                }
              >
                <Truck className="h-3.5 w-3.5" />
                Boka transport
              </button>
            )}
          </>
        )
      case 'shipped':
        return (
          <>
            {openTransport ? (
              <button
                type="button"
                className={btnPrimary}
                onClick={() => onNavigate({ page: 'transports' })}
              >
                <Truck className="h-3.5 w-3.5" />
                Kvittera leverans under Transporter
              </button>
            ) : (
              <button
                type="button"
                className={btnPrimary}
                disabled={busy}
                onClick={() => setDialog('deliver')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Bekräfta leverans…
              </button>
            )}
            <button type="button" className={btnSecondary} onClick={() => setShowReturn(true)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Registrera retur
            </button>
          </>
        )
      case 'delivered':
        return (
          <button type="button" className={btnSecondary} onClick={() => setShowReturn(true)}>
            <RotateCcw className="h-3.5 w-3.5" />
            Registrera retur
          </button>
        )
    }
  }

  return (
    <div className="space-y-5">
      {listError && (
        <ErrorBanner
          title="Plocklistorna kunde inte hämtas"
          message={listError}
          onRetry={() => setListVersion((v) => v + 1)}
        />
      )}

      <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* ------------------------------------------------------------------ */}
        {/* List                                                               */}
        {/* ------------------------------------------------------------------ */}
        <aside
          aria-label="Plocklistor"
          className="flex min-w-0 flex-col overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white xl:sticky xl:top-[64px] xl:col-span-4 xl:max-h-[calc(100vh-84px)] 2xl:col-span-3"
        >
          <div className="border-b border-[#D9DDD9] bg-[#F7F8F7] p-3">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="picklist-search" className="sr-only">
                  Sök plocklista
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]"
                  aria-hidden="true"
                />
                <input
                  id="picklist-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Sök nummer, titel eller projekt"
                  className={`h-9 w-full pr-8 pl-8 ${inputBase}`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Rensa sökning"
                    className={`absolute top-1/2 right-1 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-[#6B7280] hover:text-[#111827] ${focusRing}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateProjectId(undefined)
                  setShowCreate(true)
                }}
                className={btnPrimary}
              >
                <Plus className="h-3.5 w-3.5" />
                Ny lista
              </button>
            </div>

            <div
              className="mt-2.5 flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filtrera plocklistor"
            >
              {PICKLIST_FILTERS.map((f) => {
                const active = filter === f.key
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={active}
                    title={f.description}
                    onClick={() => setFilter(f.key)}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors ${focusRing} ${
                      active
                        ? 'border-[#134E4A] bg-[#134E4A] text-white'
                        : 'border-[#CFD5D2] bg-white text-[#374151] hover:bg-[#F3F4F2]'
                    }`}
                  >
                    {f.label}
                    <span
                      className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#ECEEEB] text-[#374151]'
                      }`}
                    >
                      {filterCounts[f.key]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <ul className="max-h-80 divide-y divide-[#E8EBE8] overflow-y-auto xl:max-h-none">
            {filteredList.length === 0 ? (
              <li className="p-6 text-center text-xs text-[#4B5563]">
                <ClipboardList className="mx-auto mb-2 h-5 w-5 text-[#6B7280]" aria-hidden="true" />
                <p className="font-medium text-[#111827]">
                  {list.length === 0 && !search
                    ? 'Inga plocklistor ännu'
                    : 'Inga plocklistor matchar'}
                </p>
                <p className="mt-1">
                  {list.length === 0 && !search
                    ? 'Skapa en ny lista för att beställa material från lagret.'
                    : 'Ändra sökningen eller välj ett annat filter.'}
                </p>
                {(search || filter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setFilter('all')
                    }}
                    className={`mt-2 rounded px-1 font-medium text-[#134E4A] hover:underline ${focusRing}`}
                  >
                    Visa alla plocklistor
                  </button>
                )}
              </li>
            ) : (
              filteredList.map((pl) => {
                const selected = pl.id === effectiveSelectedId
                const plPhase = phaseForSummary(pl)
                return (
                  <li key={pl.id}>
                    <button
                      type="button"
                      onClick={() => selectPicklist(pl.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={`block w-full border-l-[3px] px-3.5 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none focus-visible:ring-inset ${
                        selected
                          ? 'border-l-[#134E4A] bg-[#134E4A]/[0.06]'
                          : 'border-l-transparent bg-white hover:bg-[#F7F8F7]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <span className="font-mono text-xs font-medium text-[#374151]">
                          {pl.picklistNumber}
                        </span>
                        <PicklistPhaseBadge phase={plPhase} size="sm" />
                      </div>
                      <p className="mt-1.5 truncate text-[13px] font-medium text-[#111827]">
                        {pl.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[#4B5563]">
                        {pl.projectCode} · {pl.projectName}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-[#4B5563] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" aria-hidden="true" />
                          Behövs {formatDate(pl.neededByDate)}
                        </span>
                        <span className="font-medium whitespace-nowrap text-[#111827]">
                          {formatSek(pl.totalCostSek)}
                        </span>
                      </div>
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </aside>

        {/* ------------------------------------------------------------------ */}
        {/* Detail                                                             */}
        {/* ------------------------------------------------------------------ */}
        <div ref={detailTopRef} className="min-w-0 scroll-mt-20 space-y-5 xl:col-span-8 2xl:col-span-9">
          {effectiveSelectedId === null ? (
            <div className="rounded-[6px] border border-dashed border-[#CFD5D2] bg-white p-10 text-center text-xs text-[#4B5563]">
              <p className="font-medium text-[#111827]">Ingen plocklista vald</p>
              <p className="mt-1">Välj en lista eller skapa en ny för att beställa material.</p>
            </div>
          ) : !detail ? (
            detailError ? (
              <ErrorBanner
                title="Plocklistan kunde inte hämtas"
                message={detailError}
                onRetry={() => setDetailVersion((v) => v + 1)}
              />
            ) : (
              <div
                className="flex items-center justify-center gap-2 rounded-[6px] border border-[#D9DDD9] bg-white p-10 text-xs text-[#4B5563]"
                role="status"
              >
                <Loader2 className="h-4 w-4 animate-spin text-[#134E4A]" />
                Hämtar plocklistan…
              </div>
            )
          ) : (
            <>
              {/* Header */}
              <section
                aria-labelledby="picklist-title"
                className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs font-medium text-[#374151]">
                          {detail.picklistNumber}
                        </span>
                        {phase && <PicklistPhaseBadge phase={phase} />}
                      </div>
                      <h2 id="picklist-title" className="text-lg font-semibold text-[#111827]">
                        {detail.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#4B5563]">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ page: 'projects', projectId: detail.project.id })
                          }
                          className={`rounded font-medium text-[#134E4A] hover:underline ${focusRing}`}
                        >
                          {detail.project.code} · {detail.project.name}
                        </button>
                        <span>{ENVIRONMENT_TYPE_LABELS[detail.project.environmentType]}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {detail.project.siteAddress}
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <CalendarDays className="h-3 w-3" aria-hidden="true" />
                          Behövs {formatDate(detail.neededByDate)}
                        </span>
                        <span className="whitespace-nowrap">Beställd av {detail.createdBy}</span>
                      </div>
                      {detail.project.kmaStatus !== 'Godkänd' && (
                        <p
                          className="inline-flex items-center gap-1 text-[11.5px] text-[#4B5563]"
                          title="Gäller projektet, inte plocklistan. Öppna projektet för att se vilka KMA-punkter som är öppna."
                        >
                          <Info className="h-3 w-3" aria-hidden="true" />
                          Projektets KMA-status: {KMA_STATUS_LABELS[detail.project.kmaStatus]}
                        </p>
                      )}
                      {detail.notes && (
                        <p className="pt-1 text-xs text-[#374151]">
                          <span className="font-medium text-[#111827]">Notering:</span>{' '}
                          {detail.notes}
                        </p>
                      )}
                    </div>

                    <dl className="flex shrink-0 divide-x divide-[#D9DDD9] self-start rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] tabular-nums">
                      <div className="px-3.5 py-2 text-right">
                        <dt className="text-[11px] font-medium text-[#4B5563]">Vikt</dt>
                        <dd className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                          {formatWeight(detail.totalWeightKg)}
                        </dd>
                      </div>
                      <div className="px-3.5 py-2 text-right">
                        <dt className="text-[11px] font-medium text-[#4B5563]">Materialvärde</dt>
                        <dd className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                          {formatSek(detail.totalCostSek)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Progress track */}
                  <div className="mt-5 border-t border-[#E8EBE8] pt-4">
                    <p className="text-xs font-medium text-[#374151] sm:hidden">
                      {currentStep < WORKFLOW_STEPS.length
                        ? `Steg ${currentStep + 1} av ${WORKFLOW_STEPS.length}: ${WORKFLOW_STEPS[currentStep].label}`
                        : 'Alla steg klara'}
                    </p>
                    <ol className="mt-2 flex items-start sm:mt-0" aria-label="Arbetsflöde">
                      {WORKFLOW_STEPS.map((step, idx) => {
                        const isDone = idx < currentStep
                        const isCurrent = idx === currentStep
                        const isLast = idx === WORKFLOW_STEPS.length - 1
                        return (
                          <li
                            key={step.label}
                            aria-current={isCurrent ? 'step' : undefined}
                            title={step.description}
                            className="relative flex flex-1 flex-col items-center text-center"
                          >
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className={`absolute top-2.5 left-1/2 h-[2px] w-full ${
                                  isDone ? 'bg-[#134E4A]' : 'bg-[#D9DDD9]'
                                }`}
                              />
                            )}
                            <span
                              className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
                                isCurrent
                                  ? 'bg-[#134E4A] text-white ring-4 ring-[#134E4A]/15'
                                  : isDone
                                    ? 'bg-[#134E4A] text-white'
                                    : 'border border-[#CFD5D2] bg-white text-[#4B5563]'
                              }`}
                            >
                              {isDone ? <Check className="h-3 w-3" aria-label="klart" /> : idx + 1}
                            </span>
                            <span
                              className={`mt-1.5 hidden px-1 text-[11.5px] whitespace-nowrap sm:block ${
                                isCurrent
                                  ? 'font-semibold text-[#111827]'
                                  : isDone
                                    ? 'font-medium text-[#374151]'
                                    : 'text-[#4B5563]'
                              }`}
                            >
                              {step.label}
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                </div>

                {/* Next step */}
                {phase && (
                  <div
                    className={`flex flex-col gap-3 border-t px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between ${
                      phase.tone === 'danger'
                        ? 'border-[#F1C4C4] bg-[#FEF6F6]'
                        : phase.tone === 'attention'
                          ? 'border-[#F3E3BC] bg-[#FFFCF3]'
                          : 'border-[#D9DDD9] bg-[#F7F8F7]'
                    }`}
                  >
                    <div className="min-w-0 text-xs">
                      <p className="font-semibold text-[#111827]">
                        {phase.key === 'delivered' ? 'Klart' : 'Nästa steg'}
                      </p>
                      <p className="mt-0.5 leading-relaxed text-[#374151]">{phase.hint}</p>
                      {shortageItems.length > 0 && (
                        <p className="mt-1 inline-flex items-start gap-1 font-medium text-[#B45309]">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                          {shortageItems.length === 1
                            ? `${shortageItems[0].articleName} finns inte i tillräckligt antal i lagret.`
                            : `${shortageItems.length} rader finns inte i tillräckligt antal i lagret.`}{' '}
                          Minska antalet eller fyll på lagret innan listan godkänns.
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {renderNextStepActions()}
                    </div>
                  </div>
                )}
              </section>

              {inPickMode ? (
                <WarehousePickMode
                  key={detail.id}
                  picklist={detail}
                  saving={savingPickProgress}
                  packing={statusBusy === 'Packad'}
                  onSaveProgress={handleSavePickProgress}
                  onCompletePacked={markPacked}
                  onExitPickMode={() => setPickMode(detail.id, false)}
                />
              ) : (
                <>
                  {(canEditLines || detail.findings.length > 0) && (
                    <AiFindingsPanel
                      key={detail.id}
                      picklist={detail}
                      unitByArticleId={unitByArticleId}
                      runningReview={runningReview}
                      applyingBatch={applyingBatch}
                      lastEngineMeta={engineMetaForDetail?.meta ?? null}
                      lastSummary={engineMetaForDetail?.summary ?? null}
                      forceMode={forceMode}
                      onForceModeChange={setForceMode}
                      onRunReview={handleRunReview}
                      onApplyFinding={handleApplyFinding}
                      onApplyAllActionable={handleApplyAll}
                      onDismissFinding={handleDismissFinding}
                      mutatingFindingId={mutatingFindingId}
                    />
                  )}

                  <PicklistItemsSection
                    key={`items-${detail.id}`}
                    picklist={detail}
                    articles={articles}
                    canEditLines={canEditLines}
                    onAddItem={handleAddItem}
                    onUpdateQuantity={handleUpdateQuantity}
                    onDeleteItem={handleDeleteItem}
                  />
                </>
              )}

              {(detail.transports.length > 0 || detail.movements.length > 0) && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {detail.transports.length > 0 && (
                    <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                      <div className="flex items-center justify-between gap-2 border-b border-[#D9DDD9] px-4 py-2.5">
                        <h3 className="text-xs font-semibold text-[#111827]">
                          Transporter ({detail.transports.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => onNavigate({ page: 'transports' })}
                          className={`inline-flex items-center gap-1 rounded text-xs font-medium text-[#134E4A] hover:underline ${focusRing}`}
                        >
                          Visa transporter
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                      <ul className="divide-y divide-[#E8EBE8]">
                        {detail.transports.map((tr) => (
                          <li key={tr.id} className="px-4 py-2.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[#374151]">{tr.transportNumber}</span>
                              <TransportStatusBadge status={tr.status} />
                            </div>
                            <p className="mt-1 truncate text-[11.5px] text-[#4B5563]">
                              {tr.vehicleName} · {tr.driverName} · {formatDate(tr.plannedDate)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {detail.movements.length > 0 && (
                    <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                      <div className="border-b border-[#D9DDD9] px-4 py-2.5">
                        <h3 className="text-xs font-semibold text-[#111827]">
                          Lagerhändelser ({detail.movements.length})
                        </h3>
                        <p className="text-[11px] text-[#4B5563]">
                          Reservation vid godkännande, uttag vid utskick, retur vid återlämning.
                        </p>
                      </div>
                      <ul className="max-h-56 divide-y divide-[#E8EBE8] overflow-y-auto">
                        {detail.movements.map((mv) => (
                          <li
                            key={mv.id}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <StockMovementBadge type={mv.movementType} />
                                <span className="truncate text-[11.5px] text-[#111827]">
                                  {mv.articleName}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-[#4B5563]">
                                {mv.performedBy} · {formatShortDateTime(mv.createdAt)}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono font-semibold whitespace-nowrap text-[#111827] tabular-nums">
                              {mv.quantityDelta > 0 ? '+' : ''}
                              {formatNumber(mv.quantityDelta)} {mv.unit}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Dialogs                                                              */}
      {/* -------------------------------------------------------------------- */}
      {showCreate && (
        <CreatePicklistModal
          onClose={() => setShowCreate(false)}
          projects={projects}
          articles={articles}
          operatorName={operatorName}
          initialProjectId={createProjectId}
          onCreated={(created) => {
            setSelectedId(created.id)
            setFilter('all')
            onSelectedPicklistChange?.(created.id)
            storeDetail(created)
          }}
        />
      )}

      {showReturn && detail && (
        <ReturnMaterialsModal
          onClose={() => setShowReturn(false)}
          picklist={detail}
          operatorName={operatorName}
          onReturned={(res) => storeDetail(res.picklist, { stockChanged: true })}
        />
      )}

      {detail && (
        <>
          <ConfirmActionModal
            open={dialog === 'approveUnreviewed'}
            title="Godkänna utan kontroll?"
            subtitle={`${detail.picklistNumber} · ${detail.title}`}
            confirmLabel="Godkänn ändå"
            cancelLabel="Avbryt"
            busy={statusBusy === 'Godkänd'}
            onCancel={() => setDialog(null)}
            onConfirm={() => void confirmApproveUnreviewed()}
          >
            <p>
              {detail.lastAiReviewedAt
                ? 'Listan har ändrats sedan den senast kontrollerades.'
                : 'Listan har inte kontrollerats.'}{' '}
              Kontrollen tar några sekunder och hittar t.ex. saknade tillbehör,
              fel dimensioner, material som inte klarar miljön och saknad
              skyddsutrustning.
            </p>
            <p>
              Om du godkänner nu reserveras materialet direkt i lagret och
              raderna låses.
            </p>
            <button
              type="button"
              className={`${btnSecondary} w-full sm:w-auto`}
              disabled={runningReview || statusBusy !== null}
              onClick={() => {
                setDialog(null)
                void handleRunReview()
              }}
            >
              <ScanSearch className="h-3.5 w-3.5" />
              Kontrollera listan först (rekommenderas)
            </button>
          </ConfirmActionModal>

          <ConfirmActionModal
            open={dialog === 'override'}
            title="Godkänna trots kritiska problem?"
            subtitle={`${detail.picklistNumber} · ${pluralizeSv(openCriticalFindings.length, 'kritiskt problem', 'kritiska problem')}`}
            confirmLabel="Godkänn ändå"
            cancelLabel="Gå tillbaka och åtgärda"
            tone="danger"
            busy={statusBusy === 'Godkänd'}
            confirmDisabled={!overrideNote.trim()}
            onCancel={() => setDialog(null)}
            onConfirm={() => void confirmOverride()}
          >
            <div className="flex items-start gap-2.5 rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] p-3 text-[#7F1D1D]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <div>
                <p>Normalt ska kritiska problem åtgärdas eller avvisas med motivering först:</p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                  {openCriticalFindings.map((f) => (
                    <li key={f.id}>{f.title}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <label htmlFor="override-note" className="block font-medium text-[#111827]">
                Varför godkänns listan ändå? *
              </label>
              <textarea
                id="override-note"
                rows={3}
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                placeholder="t.ex. Skruv finns redan på arbetsplatsen enligt platschef"
                className={`mt-1 w-full px-3 py-2 ${inputBase}`}
              />
              <p className="mt-1 text-[11px] text-[#4B5563]">
                Motiveringen sparas med godkännandet, i ditt namn ({operatorName}).
              </p>
            </div>
          </ConfirmActionModal>

          <ConfirmActionModal
            open={dialog === 'dispatch'}
            title={`Skicka ${detail.picklistNumber}?`}
            subtitle={detail.title}
            confirmLabel="Skicka och dra från lager"
            busy={statusBusy === 'Skickad'}
            onCancel={() => setDialog(null)}
            onConfirm={() => void confirmDispatch()}
          >
            <p>När listan skickas:</p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                dras det plockade materialet ({pluralizeSv(detail.items.length, 'rad', 'rader')},{' '}
                {formatWeight(detail.totalWeightKg)}) från lagersaldot,
              </li>
              <li>
                bokförs <strong>{formatSek(dispatchCost)}</strong> som kostnad på{' '}
                {detail.project.code} och skickas till Fortnox,
              </li>
              <li>får KMA-plattformen information om säkerhetsdatablad och miljöklassning.</li>
            </ul>
            <p className="font-medium text-[#111827]">
              Steget kan inte ångras. Överblivet material registreras senare som retur.
            </p>
            {detail.transports.length === 0 && (
              <p className="flex items-start gap-1.5 text-[#4B5563]">
                <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Ingen transport är bokad för listan. Avbryt och välj ”Boka transport” om
                materialet ska köras ut.
              </p>
            )}
          </ConfirmActionModal>

          <ConfirmActionModal
            open={dialog === 'deliver'}
            title="Bekräfta leverans"
            subtitle={`${detail.picklistNumber} · ${detail.project.siteAddress}`}
            confirmLabel="Materialet är levererat"
            busy={statusBusy === 'Levererad'}
            onCancel={() => setDialog(null)}
            onConfirm={() => void confirmDeliver()}
          >
            <p>
              Bekräfta att materialet har kommit fram till {detail.project.siteAddress}.
              Listan markeras som levererad och kan inte ändras efteråt, men överblivet
              material kan fortfarande returneras.
            </p>
          </ConfirmActionModal>
        </>
      )}

      <span className="sr-only" aria-live="polite">
        {statusBusy ? 'Uppdaterar plocklistan…' : ''}
      </span>
    </div>
  )
}
