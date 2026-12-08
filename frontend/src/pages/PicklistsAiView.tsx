import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  HardHat,
  History,
  MapPin,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AiFindingsPanel } from '../components/picklists/AiFindingsPanel'
import { CreatePicklistModal } from '../components/picklists/CreatePicklistModal'
import { ReturnMaterialsModal } from '../components/picklists/ReturnMaterialsModal'
import { WarehousePickMode } from '../components/picklists/WarehousePickMode'
import { Modal } from '../components/ui/Modal'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import {
  AiReviewStatusBadge,
  CodeBadge,
  KmaStatusBadge,
  PicklistStatusBadge,
  ShelfBadge,
  StockMovementBadge,
  TransportStatusBadge,
} from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  ARTICLE_ENV_CLASS_LABELS,
  ENVIRONMENT_TYPE_LABELS,
  PICKLIST_STATUS_LABELS,
  PICKLIST_WORKFLOW_STEPS,
  formatDate,
  formatDateTime,
  formatNumber,
  formatSek,
  formatWeight,
  getErrorMessage,
} from '../lib/format'
import type {
  AiEngineMetadataDto,
  AiForceMode,
  AiReviewFindingDto,
  AiReviewStatus,
  AiReviewSummaryDto,
  ArticleDto,
  PicklistDetailDto,
  PicklistStatus,
  PicklistSummaryDto,
  ProjectListItemDto,
} from '../types/api'
import type { NavigationIntent } from '../types/navigation'

interface PicklistsAiViewProps {
  initialPicklistId?: number
  openCreateInitially?: boolean
  onConsumedCreateTrigger?: () => void
  operatorName: string
  refreshSignal: number
  onDataMutated: () => void
  onNavigate: (intent: NavigationIntent) => void
}

export function PicklistsAiView({
  initialPicklistId,
  openCreateInitially,
  onConsumedCreateTrigger,
  operatorName,
  refreshSignal,
  onDataMutated,
  onNavigate,
}: PicklistsAiViewProps) {
  const toast = useToast()

  const [picklists, setPicklists] = useState<PicklistSummaryDto[]>([])
  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [articles, setArticles] = useState<ArticleDto[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(
    initialPicklistId ?? null,
  )
  const [detail, setDetail] = useState<PicklistDetailDto | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<PicklistStatus | ''>('')
  const [aiFilter, setAiFilter] = useState<AiReviewStatus | ''>('')

  // Loading & errors
  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // AI review state
  const [runningReview, setRunningReview] = useState(false)
  const [lastEngineMeta, setLastEngineMeta] =
    useState<AiEngineMetadataDto | null>(null)
  const [lastAiSummary, setLastAiSummary] =
    useState<AiReviewSummaryDto | null>(null)
  const [mutatingFindingId, setMutatingFindingId] = useState<number | null>(
    null,
  )

  // Workflow & Warehouse mode state
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [warehouseMode, setWarehouseMode] = useState(false)
  const [savingPickProgress, setSavingPickProgress] = useState(false)

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [showOverrideModal, setShowOverrideModal] = useState(false)
  const [overrideNote, setOverrideNote] = useState('')

  // Searchable Add Article Bar state
  const [articleSearch, setArticleSearch] = useState('')
  const [articleDropdownOpen, setArticleDropdownOpen] = useState(false)
  const [chosenArticle, setChosenArticle] = useState<ArticleDto | null>(null)
  const [addQty, setAddQty] = useState('1')
  const [addingItem, setAddingItem] = useState(false)
  const articlePickerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!articleDropdownOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (
        articlePickerRef.current &&
        !articlePickerRef.current.contains(event.target as Node)
      ) {
        setArticleDropdownOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setArticleDropdownOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [articleDropdownOpen])

  // Inline item qty editing
  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [editingQty, setEditingQty] = useState('')

  useEffect(() => {
    if (initialPicklistId) {
      setSelectedId(initialPicklistId)
    }
  }, [initialPicklistId])

  useEffect(() => {
    if (openCreateInitially) {
      setShowCreateModal(true)
      onConsumedCreateTrigger?.()
    }
  }, [openCreateInitially, onConsumedCreateTrigger])

  const loadListAndRefs = useCallback(async () => {
    setLoadingList(true)
    setError(null)
    try {
      const [list, projList, artList] = await Promise.all([
        api.getPicklists({
          status: statusFilter || undefined,
          aiReviewStatus: aiFilter || undefined,
          search: search.trim() || undefined,
        }),
        api.getProjects(),
        api.getArticles(),
      ])
      setPicklists(list)
      setProjects(projList)
      setArticles(artList)
      setSelectedId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev
        return list[0]?.id ?? null
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoadingList(false)
    }
  }, [statusFilter, aiFilter, search])

  const loadDetail = useCallback(
    async (id: number) => {
      setLoadingDetail(true)
      try {
        const result = await api.getPicklist(id)
        setDetail(result)
        setWarehouseMode(
          result.status === 'UnderPlock',
        )
      } catch (err) {
        toast.error('Kunde inte hämta plocklista', getErrorMessage(err))
      } finally {
        setLoadingDetail(false)
      }
    },
    [toast],
  )

  useEffect(() => {
    void loadListAndRefs()
  }, [loadListAndRefs, refreshSignal])

  useEffect(() => {
    if (selectedId !== null) {
      setLastEngineMeta(null)
      setLastAiSummary(null)
      void loadDetail(selectedId)
    } else {
      setDetail(null)
    }
  }, [selectedId, loadDetail, refreshSignal])

  const refreshAfterMutation = async (updated?: PicklistDetailDto) => {
    if (updated) {
      setDetail(updated)
    } else if (selectedId !== null) {
      await loadDetail(selectedId)
    }
    await loadListAndRefs()
    onDataMutated()
  }

  const activeArticles = useMemo(
    () => articles.filter((a) => a.isActive),
    [articles],
  )

  const matchingArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase()
    if (!q) return activeArticles.slice(0, 12)
    return activeArticles
      .filter(
        (a) =>
          a.sku.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.shelfLocation.toLowerCase().includes(q) ||
          (a.dimensionMm?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 12)
  }, [activeArticles, articleSearch])

  const openCriticalFindingsCount = useMemo(
    () =>
      detail?.findings.filter(
        (f) => f.resolutionStatus === 'Öppen' && f.severity === 'Kritisk',
      ).length ?? 0,
    [detail],
  )

  const canEditLines =
    detail !== null &&
    (detail.status === 'Utkast' || detail.status === 'AiGranskad')

  const canUseWarehouseMode =
    detail !== null &&
    (detail.status === 'Godkänd' || detail.status === 'UnderPlock')

  const canReturnMaterials =
    detail !== null &&
    (detail.status === 'Skickad' || detail.status === 'Levererad')

  // Handlers
  const handleRunAiReview = async (forceMode: AiForceMode) => {
    if (!detail) return
    setRunningReview(true)
    try {
      const result = await api.runPicklistAiReview(detail.id, {
        triggeredBy: operatorName,
        forceMode,
      })
      setLastEngineMeta(result.engineMetadata)
      setLastAiSummary(result.summary)
      if (result.summary.totalFindings === 0) {
        toast.success(
          'AI-granskning klar — inga avvikelser hittade',
          `${result.engineMetadata.mode} kontrollerade ${result.engineMetadata.rulesEvaluated} regler på ${result.engineMetadata.executionTimeMs} ms.`,
        )
      } else {
        toast.warning(
          `AI-granskning klar — ${result.summary.totalFindings} avvikelser hittade`,
          `${result.summary.criticalCount} kritiska, ${result.summary.warningCount} varningar, ${result.summary.suggestionCount} förslag.`,
        )
      }
      await refreshAfterMutation(result.picklist)
    } catch (err) {
      toast.error('AI-granskning misslyckades', getErrorMessage(err))
    } finally {
      setRunningReview(false)
    }
  }

  const handleApplyFinding = async (finding: AiReviewFindingDto) => {
    if (!detail) return
    setMutatingFindingId(finding.id)
    try {
      const res = await api.applyPicklistFinding(detail.id, finding.id, {
        resolvedBy: operatorName,
        resolutionNote: 'Åtgärdad via 1-klicksåtgärd i AI-granskningen.',
      })
      toast.success('AI-fynd åtgärdat', res.actionSummary)
      await refreshAfterMutation(res.picklist)
    } catch (err) {
      toast.error('Kunde inte åtgärda fynd', getErrorMessage(err))
    } finally {
      setMutatingFindingId(null)
    }
  }

  const handleDismissFinding = async (
    finding: AiReviewFindingDto,
    reason: string,
  ) => {
    if (!detail) return
    setMutatingFindingId(finding.id)
    try {
      const res = await api.dismissPicklistFinding(detail.id, finding.id, {
        resolvedBy: operatorName,
        resolutionNote: reason,
      })
      toast.info(
        'Avvikelse ignorerad med motivering',
        `Loggad av ${operatorName} i revisionsspåret.`,
      )
      await refreshAfterMutation(res.picklist)
    } catch (err) {
      toast.error('Kunde inte ignorera fynd', getErrorMessage(err))
    } finally {
      setMutatingFindingId(null)
    }
  }

  const handleTransitionStatus = async (
    targetStatus: PicklistStatus,
    options?: { override?: boolean; note?: string },
  ) => {
    if (!detail) return
    if (
      targetStatus === 'Godkänd' &&
      openCriticalFindingsCount > 0 &&
      !options?.override
    ) {
      setOverrideNote('')
      setShowOverrideModal(true)
      return
    }

    setUpdatingStatus(true)
    try {
      const updated = await api.updatePicklistStatus(detail.id, {
        targetStatus,
        performedBy: operatorName,
        note: options?.note ?? null,
        overrideOpenCriticalFindings: options?.override ?? false,
      })

      const feedbackByStatus: Partial<Record<PicklistStatus, [string, string]>> = {
        Godkänd: [
          `Plocklista ${updated.picklistNumber} godkänd`,
          'Lagersaldo har reserverats och plocklistan är redo för lagergolvet.',
        ],
        UnderPlock: [
          'Lagerplock startat',
          'Växlar till hyllplatssorterat lager-plockläge.',
        ],
        Packad: [
          `Plocklista ${updated.picklistNumber} markerad packad`,
          'Redo att boka transport eller skicka utleverans.',
        ],
        Skickad: [
          'Utleverans skickad & lagersaldo draget',
          'Kostnadsverifikation köad till Fortnox Ekonomi och SDB/KMA-händelse loggad.',
        ],
        Levererad: [
          `Plocklista ${updated.picklistNumber} markerad levererad`,
          'Överblivet material kan nu returneras från arbetsplatsen.',
        ],
      }

      const [toastTitle, toastDesc] = feedbackByStatus[targetStatus] ?? [
        `Status ändrad till ${PICKLIST_STATUS_LABELS[targetStatus]}`,
        '',
      ]
      toast.success(toastTitle, toastDesc)

      if (targetStatus === 'UnderPlock') {
        setWarehouseMode(true)
      } else if (targetStatus === 'Packad') {
        setWarehouseMode(false)
      }

      await refreshAfterMutation(updated)
    } catch (err) {
      toast.error('Statusändring misslyckades', getErrorMessage(err))
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleAddArticle = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || !chosenArticle) return
    const qty = Number(addQty)
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.warning('Ogiltigt antal', 'Ange ett positivt antal större än 0.')
      return
    }
    setAddingItem(true)
    try {
      const updated = await api.addPicklistItem(detail.id, {
        articleId: chosenArticle.id,
        requestedQuantity: qty,
        notes: null,
      })
      toast.success(
        `${chosenArticle.name} tillagd`,
        `+${formatNumber(qty)} ${chosenArticle.unit} på ${detail.picklistNumber}.`,
      )
      setChosenArticle(null)
      setArticleSearch('')
      setAddQty('1')
      await refreshAfterMutation(updated)
    } catch (err) {
      toast.error('Kunde inte lägga till artikel', getErrorMessage(err))
    } finally {
      setAddingItem(false)
    }
  }

  const handleUpdateItemQty = async (itemId: number) => {
    if (!detail) return
    const qty = Number(editingQty)
    if (!Number.isFinite(qty) || qty <= 0) return
    try {
      const updated = await api.updatePicklistItem(detail.id, itemId, {
        requestedQuantity: qty,
      })
      toast.success('Antal uppdaterat', 'Totalvikt och kostnad har räknats om.')
      setEditingItemId(null)
      await refreshAfterMutation(updated)
    } catch (err) {
      toast.error('Kunde inte uppdatera rad', getErrorMessage(err))
    }
  }

  const handleDeleteItem = async (itemId: number, name: string) => {
    if (!detail) return
    try {
      const updated = await api.deletePicklistItem(detail.id, itemId)
      toast.info('Artikel borttagen', `${name} togs bort från plocklistan.`)
      await refreshAfterMutation(updated)
    } catch (err) {
      toast.error('Kunde inte ta bort artikel', getErrorMessage(err))
    }
  }

  const handleSavePickProgress = async (
    items: { picklistItemId: number; pickedQuantity: number; notes?: string }[],
  ) => {
    if (!detail) return
    setSavingPickProgress(true)
    try {
      const updated = await api.updatePickProgress(detail.id, {
        performedBy: operatorName,
        items,
      })
      toast.success(
        'Plockstatus sparad',
        `Uppdaterad av ${operatorName} på lagergolvet.`,
      )
      await refreshAfterMutation(updated)
    } catch (err) {
      toast.error('Kunde inte spara plockstatus', getErrorMessage(err))
    } finally {
      setSavingPickProgress(false)
    }
  }

  if (loadingList && picklists.length === 0) {
    return <PageSkeleton />
  }

  const currentStepIdx = detail
    ? PICKLIST_WORKFLOW_STEPS.indexOf(detail.status)
    : -1

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte ladda plocklistor"
          message={error}
          onRetry={() => void loadListAndRefs()}
        />
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Picklist Master List */}
        <aside className="space-y-3 xl:col-span-4 2xl:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                Plocklistor ({picklists.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Ny
              </button>
            </div>

            <div className="mt-3 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Sök nr, titel, projekt..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as PicklistStatus | '')
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Alla statusar</option>
                  {PICKLIST_WORKFLOW_STEPS.map((st) => (
                    <option key={st} value={st}>
                      {PICKLIST_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
                <select
                  value={aiFilter}
                  onChange={(e) =>
                    setAiFilter(e.target.value as AiReviewStatus | '')
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Alla AI-statusar</option>
                  <option value="EjGranskad">Ej granskad</option>
                  <option value="AvvikelserHittade">Avvikelser</option>
                  <option value="Godkänd">AI-godkänd</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {picklists.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title="Inga plocklistor"
                description="Skapa en ny plocklista eller rensa filtren."
                action={
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    + Ny plocklista
                  </button>
                }
              />
            ) : (
              picklists.map((pl) => {
                const selected = pl.id === selectedId
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedId(pl.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-amber-500 bg-white shadow-sm ring-2 ring-amber-500/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <CodeBadge>{pl.picklistNumber}</CodeBadge>
                      <PicklistStatusBadge status={pl.status} />
                    </div>
                    <h3 className="mt-2 truncate text-sm font-semibold text-slate-900">
                      {pl.title}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {pl.projectCode} · {pl.projectName}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <AiReviewStatusBadge status={pl.aiReviewStatus} />
                      {pl.criticalFindingsCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                          {pl.criticalFindingsCount} kritisk
                        </span>
                      )}
                      {pl.openFindingsCount > pl.criticalFindingsCount && (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 tabular-nums">
                          +{pl.openFindingsCount - pl.criticalFindingsCount} övriga
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500 tabular-nums">
                      <span>{pl.itemCount} rader</span>
                      <span>{formatWeight(pl.totalWeightKg)}</span>
                      <span className="font-semibold text-slate-900">
                        {formatSek(pl.totalCostSek)}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        {/* Right Detail Workspace */}
        <div className="space-y-5 xl:col-span-8 2xl:col-span-9">
          {!detail || loadingDetail ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              {loadingDetail
                ? 'Laddar plocklista, artikelrader och AI-fynd…'
                : 'Välj en plocklista till vänster eller skapa en ny.'}
            </div>
          ) : (
            <>
              {/* Header & Workflow Stepper Card */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CodeBadge className="text-sm">{detail.picklistNumber}</CodeBadge>
                      <PicklistStatusBadge status={detail.status} />
                      <AiReviewStatusBadge status={detail.aiReviewStatus} />
                      <KmaStatusBadge status={detail.project.kmaStatus} />
                    </div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      {detail.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            page: 'projects',
                            projectId: detail.project.id,
                          })
                        }
                        className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-amber-700"
                      >
                        {detail.project.code} · {detail.project.name}
                      </button>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {ENVIRONMENT_TYPE_LABELS[detail.project.environmentType]}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {detail.project.siteAddress}
                      </span>
                      <span>Behovsdatum: {formatDate(detail.neededByDate)}</span>
                      <span>Skapad av: {detail.createdBy}</span>
                    </div>
                    {detail.notes && (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 ring-1 ring-slate-200/80">
                        <strong>Notering:</strong> {detail.notes}
                      </p>
                    )}
                  </div>

                  {/* Totals Strip */}
                  <div className="flex shrink-0 flex-wrap gap-3 lg:flex-nowrap">
                    <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-right ring-1 ring-slate-200/90 tabular-nums">
                      <p className="text-[11px] font-medium text-slate-500">
                        Totalvikt
                      </p>
                      <p className="mt-0.5 text-base font-bold text-slate-900">
                        {formatWeight(detail.totalWeightKg)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-right ring-1 ring-slate-200/90 tabular-nums">
                      <p className="text-[11px] font-medium text-slate-500">
                        Materialvärde
                      </p>
                      <p className="mt-0.5 text-base font-bold text-slate-900">
                        {formatSek(detail.totalCostSek)}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Kvar i budget: {formatSek(detail.project.remainingBudgetSek)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 7-Step Visual Workflow Stepper */}
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                    {PICKLIST_WORKFLOW_STEPS.map((step, idx) => {
                      const isDone = idx < currentStepIdx
                      const isCurrent = idx === currentStepIdx
                      return (
                        <div
                          key={step}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-all ${
                            isCurrent
                              ? 'border-amber-500 bg-amber-50 text-amber-950 shadow-2xs ring-1 ring-amber-400/40'
                              : isDone
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                : 'border-slate-200 bg-slate-50/60 text-slate-400'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                              isCurrent
                                ? 'bg-amber-600 text-white'
                                : isDone
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {isDone ? <Check className="h-3 w-3" /> : idx + 1}
                          </span>
                          <span className="truncate">
                            {PICKLIST_STATUS_LABELS[step]}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Contextual Primary Action Row */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80">
                    <div className="text-xs text-slate-600">
                      {detail.status === 'Utkast' && (
                        <span>
                          Nästa steg: Kör <strong>AI-granskning</strong> eller
                          godkänn för att reservera lagersaldo.
                        </span>
                      )}
                      {detail.status === 'AiGranskad' && (
                        <span>
                          {openCriticalFindingsCount > 0 ? (
                            <span className="font-semibold text-red-700">
                              {openCriticalFindingsCount} kritiska AI-avvikelser
                              öppna — åtgärda nedan före godkännande.
                            </span>
                          ) : (
                            <span>
                              AI-granskning klar utan kritiska hinder. Redo för{' '}
                              <strong>godkännande &amp; lagerreservation</strong>.
                            </span>
                          )}
                        </span>
                      )}
                      {detail.status === 'Godkänd' && (
                        <span>
                          Saldo reserverat. Starta <strong>lagerplock</strong>{' '}
                          för hyllplatssorterad plockning på lagergolvet.
                        </span>
                      )}
                      {detail.status === 'UnderPlock' && (
                        <span>
                          Plock pågår på lagergolvet. Bocka av hyllplatser och
                          markera <strong>packad</strong> när allt är klart.
                        </span>
                      )}
                      {detail.status === 'Packad' && (
                        <span>
                          Godset är packat ({formatWeight(detail.totalWeightKg)}
                          ). Boka transport eller registrera utleverans (drar
                          lagersaldo &amp; synkar Fortnox).
                        </span>
                      )}
                      {detail.status === 'Skickad' && (
                        <span>
                          Utleverans skickad &amp; bokförd. Kvittera leverans
                          eller registrera retur av oanvänt material.
                        </span>
                      )}
                      {detail.status === 'Levererad' && (
                        <span>
                          Levererad till {detail.project.siteAddress}. Oanvänt
                          material kan returneras med automatisk
                          projektkreditering.
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(detail.status === 'Utkast' ||
                        detail.status === 'AiGranskad') && (
                        <button
                          type="button"
                          disabled={updatingStatus || detail.items.length === 0}
                          onClick={() => void handleTransitionStatus('Godkänd')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50 ${
                            openCriticalFindingsCount > 0
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Godkänn &amp; reservera saldo
                        </button>
                      )}

                      {canUseWarehouseMode && (
                        <button
                          type="button"
                          onClick={() => setWarehouseMode((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                            warehouseMode
                              ? 'bg-slate-900 text-amber-300 ring-1 ring-slate-700'
                              : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <Warehouse className="h-4 w-4" />
                          {warehouseMode
                            ? 'Lager-plockläge aktivt'
                            : 'Öppna Lager-plockläge'}
                        </button>
                      )}

                      {detail.status === 'Godkänd' && (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() =>
                            void handleTransitionStatus('UnderPlock')
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-50"
                        >
                          Starta lagerplock
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      )}

                      {detail.status === 'UnderPlock' && (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => void handleTransitionStatus('Packad')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <PackageCheck className="h-4 w-4" />
                          Markera packad
                        </button>
                      )}

                      {detail.status === 'Packad' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({
                                page: 'transports',
                                bookTransportPicklistId: detail.id,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                          >
                            <Truck className="h-4 w-4" />
                            Boka transport
                          </button>
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={() =>
                              void handleTransitionStatus('Skickad')
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                          >
                            <Send className="h-4 w-4" />
                            Skicka utleverans
                          </button>
                        </>
                      )}

                      {detail.status === 'Skickad' && (
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() =>
                            void handleTransitionStatus('Levererad')
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Markera levererad
                        </button>
                      )}

                      {canReturnMaterials && (
                        <button
                          type="button"
                          onClick={() => setShowReturnModal(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Registrera retur
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Warehouse Floor Mode OR AI Panel + Items */}
              {warehouseMode && canUseWarehouseMode ? (
                <WarehousePickMode
                  picklist={detail}
                  saving={savingPickProgress}
                  onSaveProgress={handleSavePickProgress}
                  onCompletePacked={() => handleTransitionStatus('Packad')}
                  onExitPickMode={() => setWarehouseMode(false)}
                />
              ) : (
                <>
                  {/* Prominent Hybrid AI Review Panel */}
                  <AiFindingsPanel
                    picklist={detail}
                    runningReview={runningReview}
                    lastEngineMeta={lastEngineMeta}
                    lastSummary={lastAiSummary}
                    onRunReview={handleRunAiReview}
                    onApplyFinding={handleApplyFinding}
                    onDismissFinding={handleDismissFinding}
                    mutatingFindingId={mutatingFindingId}
                  />

                  {/* Add Article Bar (when editable) */}
                  {canEditLines && (
                    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                        Lägg till artikel på plocklista
                      </h3>
                      <form
                        onSubmit={(e) => void handleAddArticle(e)}
                        className="mt-2.5 flex flex-col gap-2.5 lg:flex-row lg:items-start"
                      >
                        <div ref={articlePickerRef} className="relative flex-1">
                          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            value={
                              chosenArticle
                                ? `${chosenArticle.sku} — ${chosenArticle.name}`
                                : articleSearch
                            }
                            onFocus={() => setArticleDropdownOpen(true)}
                            onChange={(e) => {
                              setChosenArticle(null)
                              setArticleSearch(e.target.value)
                              setArticleDropdownOpen(true)
                            }}
                            placeholder="Sök artikel (SKU, namn, dimension, hyllplats)..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
                          />

                          {articleDropdownOpen && !chosenArticle && (
                            <div className="absolute right-0 left-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                              {matchingArticles.length === 0 ? (
                                <p className="px-4 py-3 text-xs text-slate-500">
                                  Inga matchande artiklar i lagret.
                                </p>
                              ) : (
                                matchingArticles.map((art) => (
                                  <button
                                    key={art.id}
                                    type="button"
                                    onClick={() => {
                                      setChosenArticle(art)
                                      setArticleDropdownOpen(false)
                                    }}
                                    className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3.5 py-2.5 text-left last:border-b-0 hover:bg-amber-50/60"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <CodeBadge>{art.sku}</CodeBadge>
                                        <span className="truncate text-xs font-semibold text-slate-900">
                                          {art.name}
                                        </span>
                                        {art.dimensionMm && (
                                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                            {art.dimensionMm}
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                        <span>Hylla {art.shelfLocation}</span>
                                        <span>
                                          {ARTICLE_ENV_CLASS_LABELS[art.environmentClass]}
                                        </span>
                                        <span>{art.ecoCertification}</span>
                                      </div>
                                    </div>
                                    <div className="shrink-0 text-right tabular-nums">
                                      <p
                                        className={`text-xs font-bold ${
                                          art.isLowStock
                                            ? 'text-red-600'
                                            : 'text-emerald-700'
                                        }`}
                                      >
                                        Ledigt: {formatNumber(art.availableQuantity)}{' '}
                                        {art.unit}
                                      </p>
                                      <p className="text-[11px] text-slate-600">
                                        {formatSek(art.unitPriceSek)} / {art.unit}
                                      </p>
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          )}

                          {chosenArticle && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                              <ShelfBadge location={chosenArticle.shelfLocation} />
                              <span
                                className={`font-semibold tabular-nums ${
                                  chosenArticle.isLowStock
                                    ? 'text-red-600'
                                    : 'text-emerald-700'
                                }`}
                              >
                                Ledigt saldo:{' '}
                                {formatNumber(chosenArticle.availableQuantity)}{' '}
                                {chosenArticle.unit}
                              </span>
                              <span>
                                Miljö:{' '}
                                {ARTICLE_ENV_CLASS_LABELS[chosenArticle.environmentClass]}
                              </span>
                              <span>
                                Pris: {formatSek(chosenArticle.unitPriceSek)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setChosenArticle(null)
                                  setArticleSearch('')
                                  setArticleDropdownOpen(true)
                                }}
                                className="font-semibold text-amber-700 underline"
                              >
                                Byt artikel
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0.1"
                            step="any"
                            value={addQty}
                            onChange={(e) => setAddQty(e.target.value)}
                            aria-label="Antal"
                            className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!chosenArticle || addingItem}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" />
                            {addingItem ? 'Lägger till…' : 'Lägg till'}
                          </button>
                        </div>
                      </form>
                    </section>
                  )}

                  {/* Line Items Table */}
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Materialrader ({detail.items.length})
                      </h3>
                      <span className="text-xs text-slate-500 tabular-nums">
                        Totalt {formatWeight(detail.totalWeightKg)} ·{' '}
                        <strong className="text-slate-900">
                          {formatSek(detail.totalCostSek)}
                        </strong>
                      </span>
                    </div>

                    {detail.items.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        Plocklistan innehåller inga artikelrader ännu. Lägg till
                        material ovan.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                            <tr>
                              <th className="px-4 py-2.5">Hyllplats</th>
                              <th className="px-4 py-2.5">Artikel &amp; KMA</th>
                              <th className="px-4 py-2.5 text-right">Begärt</th>
                              <th className="px-4 py-2.5 text-right">Plockat</th>
                              <th className="px-4 py-2.5 text-right">Retur</th>
                              <th className="px-4 py-2.5 text-right">
                                Ledigt saldo
                              </th>
                              <th className="px-4 py-2.5 text-right">Vikt</th>
                              <th className="px-4 py-2.5 text-right">Summa</th>
                              {canEditLines && <th className="px-3 py-2.5" />}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detail.items.map((item) => {
                              const shortage =
                                canEditLines &&
                                item.requestedQuantity > item.availableQuantity
                              const isEditing = editingItemId === item.id

                              return (
                                <tr
                                  key={item.id}
                                  className={
                                    shortage
                                      ? 'bg-red-50/40'
                                      : 'hover:bg-slate-50/80'
                                  }
                                >
                                  <td className="px-4 py-3 align-top">
                                    <ShelfBadge
                                      location={item.shelfLocationSnapshot}
                                    />
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <CodeBadge>{item.articleSku}</CodeBadge>
                                      <span className="font-semibold text-slate-900">
                                        {item.articleName}
                                      </span>
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                      {item.dimensionMm && (
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                                          {item.dimensionMm}
                                        </span>
                                      )}
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                                        {
                                          ARTICLE_ENV_CLASS_LABELS[
                                            item.environmentClass
                                          ]
                                        }
                                      </span>
                                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-800">
                                        {item.ecoCertification}
                                      </span>
                                      {item.requiresSafetyDataSheet && (
                                        <span className="inline-flex items-center gap-0.5 rounded bg-orange-50 px-1.5 py-0.5 font-mono font-medium text-orange-900">
                                          <FileText className="h-2.5 w-2.5" />
                                          SDB {item.safetyDataSheetCode ?? ''}
                                        </span>
                                      )}
                                      {item.requiresPpe && (
                                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-900">
                                          <HardHat className="h-2.5 w-2.5" />
                                          PPE
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-right align-top tabular-nums">
                                    {isEditing ? (
                                      <div className="inline-flex items-center gap-1">
                                        <input
                                          type="number"
                                          min="0.1"
                                          step="any"
                                          value={editingQty}
                                          onChange={(e) =>
                                            setEditingQty(e.target.value)
                                          }
                                          className="w-16 rounded border border-amber-400 px-1.5 py-1 text-right text-xs font-semibold"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleUpdateItemQty(item.id)
                                          }
                                          className="rounded bg-emerald-600 px-1.5 py-1 text-[10px] font-semibold text-white"
                                        >
                                          OK
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={!canEditLines}
                                        onClick={() => {
                                          setEditingItemId(item.id)
                                          setEditingQty(
                                            String(item.requestedQuantity),
                                          )
                                        }}
                                        title={
                                          canEditLines
                                            ? 'Klicka för att ändra antal'
                                            : undefined
                                        }
                                        className={`font-semibold text-slate-900 ${
                                          canEditLines
                                            ? 'rounded px-1.5 py-0.5 hover:bg-amber-100'
                                            : ''
                                        }`}
                                      >
                                        {formatNumber(item.requestedQuantity)}{' '}
                                        {item.unit}
                                      </button>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right align-top tabular-nums text-slate-700">
                                    {formatNumber(item.pickedQuantity)}{' '}
                                    {item.unit}
                                  </td>
                                  <td className="px-4 py-3 text-right align-top tabular-nums">
                                    {item.returnedQuantity > 0 ? (
                                      <span className="font-semibold text-emerald-700">
                                        {formatNumber(item.returnedQuantity)}{' '}
                                        {item.unit}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">0</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right align-top tabular-nums">
                                    <span
                                      className={`font-semibold ${
                                        shortage
                                          ? 'text-red-600'
                                          : 'text-slate-700'
                                      }`}
                                    >
                                      {formatNumber(item.availableQuantity)}{' '}
                                      {item.unit}
                                    </span>
                                    {shortage && (
                                      <p className="text-[10px] font-semibold text-red-600">
                                        Brist!
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right align-top tabular-nums text-slate-600">
                                    {formatWeight(item.lineWeightKg)}
                                  </td>
                                  <td className="px-4 py-3 text-right align-top font-semibold tabular-nums text-slate-900">
                                    {formatSek(item.lineCostSek)}
                                  </td>
                                  {canEditLines && (
                                    <td className="px-3 py-3 text-right align-top">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDeleteItem(
                                            item.id,
                                            item.articleName,
                                          )
                                        }
                                        title="Ta bort artikelrad"
                                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* Bottom Traceability: Linked Transports & Stock Ledger */}
              {(detail.transports.length > 0 || detail.movements.length > 0) && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {detail.transports.length > 0 && (
                    <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                      <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3">
                        <Truck className="h-4 w-4 text-blue-600" />
                        <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                          Kopplade transporter ({detail.transports.length})
                        </h3>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {detail.transports.map((tr) => (
                          <div
                            key={tr.id}
                            className="flex items-center justify-between gap-2 px-5 py-3 text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <CodeBadge>{tr.transportNumber}</CodeBadge>
                                <TransportStatusBadge status={tr.status} />
                              </div>
                              <p className="mt-1 text-slate-600">
                                {tr.vehicleName} · Chaufför: {tr.driverName}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onNavigate({ page: 'transports' })}
                              className="font-semibold text-amber-700 hover:text-amber-800"
                            >
                              Öppna
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {detail.movements.length > 0 && (
                    <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                      <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3">
                        <History className="h-4 w-4 text-slate-600" />
                        <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                          Lagertransaktioner ({detail.movements.length})
                        </h3>
                      </div>
                      <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                        {detail.movements.map((mv) => (
                          <div
                            key={mv.id}
                            className="flex items-center justify-between gap-2 px-5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <StockMovementBadge type={mv.movementType} />
                                <span className="truncate font-medium text-slate-800">
                                  {mv.articleSku}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                {mv.performedBy} · {formatDateTime(mv.createdAt)}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 font-mono font-bold tabular-nums ${
                                mv.quantityDelta >= 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {mv.quantityDelta > 0 ? '+' : ''}
                              {formatNumber(mv.quantityDelta)} {mv.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create New Picklist Modal */}
      <CreatePicklistModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        projects={projects}
        articles={articles}
        operatorName={operatorName}
        onCreated={(created) => {
          setSelectedId(created.id)
          void refreshAfterMutation(created)
        }}
      />

      {/* Return Materials Modal */}
      {detail && (
        <ReturnMaterialsModal
          open={showReturnModal}
          onClose={() => setShowReturnModal(false)}
          picklist={detail}
          operatorName={operatorName}
          onReturned={(res) => {
            void refreshAfterMutation(res.picklist)
          }}
        />
      )}

      {/* Critical Findings Override Guard Modal */}
      <Modal
        open={showOverrideModal}
        onClose={() => setShowOverrideModal(false)}
        title="Öppna kritiska AI-avvikelser upptäckta"
        subtitle="Standardrutin är att åtgärda kritiska fynd före godkännande"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowOverrideModal(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Gå tillbaka &amp; åtgärda
            </button>
            <button
              type="button"
              disabled={!overrideNote.trim() || updatingStatus}
              onClick={async () => {
                setShowOverrideModal(false)
                await handleTransitionStatus('Godkänd', {
                  override: true,
                  note: overrideNote.trim(),
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
            >
              <ShieldAlert className="h-4 w-4" />
              Godkänn ändå (loggas i KMA)
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-red-950">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="text-xs leading-relaxed">
              Det finns{' '}
              <strong>{openCriticalFindingsCount} öppna kritiska fynd</strong> på
              denna plocklista (t.ex. dimensionskrock, saknat obligatoriskt
              tillbehör eller miljöklassfel). Vi rekommenderar att använda
              1-klicksåtgärderna i AI-panelen.
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Obligatorisk motivering vid avsteg *
            </label>
            <textarea
              rows={3}
              value={overrideNote}
              onChange={(e) => setOverrideNote(e.target.value)}
              placeholder="Ange varför plocklistan godkänns trots öppna kritiska AI-varningar..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
            />
            <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
              <AlertTriangle className="h-3 w-3 text-amber-600" />
              Avsteget loggas på {operatorName} i projektets KMA-revisionsspår.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
