import {
  AlertOctagon,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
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
import { ErrorBanner, PageSkeleton } from '../components/ui/StateBlocks'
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
  PICKLIST_STEPPER_SHORT_LABELS,
  PICKLIST_WORKFLOW_STEPS,
  formatDate,
  formatNumber,
  formatSafetyDataSheetCode,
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
  PicklistStatus,
  PicklistSummaryDto,
  ProjectListItemDto,
} from '../types/api'
import type { NavigationIntent } from '../types/navigation'

type QuickTab = 'all' | 'attention' | 'picking' | 'delivered'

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

  const [search, setSearch] = useState('')
  const [quickTab, setQuickTab] = useState<QuickTab>('all')

  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [runningReview, setRunningReview] = useState(false)
  const [applyingBatch, setApplyingBatch] = useState(false)
  const [lastEngineMeta, setLastEngineMeta] =
    useState<AiEngineMetadataDto | null>(null)
  const [lastAiSummary, setLastAiSummary] =
    useState<AiReviewSummaryDto | null>(null)
  const [mutatingFindingId, setMutatingFindingId] = useState<number | null>(
    null,
  )

  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [warehouseMode, setWarehouseMode] = useState(false)
  const [savingPickProgress, setSavingPickProgress] = useState(false)

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [showOverrideModal, setShowOverrideModal] = useState(false)
  const [overrideNote, setOverrideNote] = useState('')

  const [articleSearch, setArticleSearch] = useState('')
  const [articleDropdownOpen, setArticleDropdownOpen] = useState(false)
  const [chosenArticle, setChosenArticle] = useState<ArticleDto | null>(null)
  const [addQty, setAddQty] = useState('1')
  const [addingItem, setAddingItem] = useState(false)
  const articlePickerRef = useRef<HTMLDivElement | null>(null)

  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [editingQty, setEditingQty] = useState('')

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
  }, [search])

  const loadDetail = useCallback(
    async (id: number) => {
      setLoadingDetail(true)
      try {
        const result = await api.getPicklist(id)
        setDetail(result)
        setWarehouseMode(result.status === 'UnderPlock')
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

  const filteredPicklists = useMemo(() => {
    return picklists.filter((pl) => {
      if (quickTab === 'attention') {
        return (
          pl.openFindingsCount > 0 ||
          pl.status === 'Utkast' ||
          pl.status === 'AiGranskad'
        )
      }
      if (quickTab === 'picking') {
        return (
          pl.status === 'Godkänd' ||
          pl.status === 'UnderPlock' ||
          pl.status === 'Packad'
        )
      }
      if (quickTab === 'delivered') {
        return pl.status === 'Skickad' || pl.status === 'Levererad'
      }
      return true
    })
  }, [picklists, quickTab])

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
          'AI-granskning klar — inga avvikelser',
          `${result.engineMetadata.mode} kontrollerade ${result.engineMetadata.rulesEvaluated} regler på ${result.engineMetadata.executionTimeMs} ms.`,
        )
      } else {
        toast.warning(
          `AI-granskning klar — ${pluralizeSv(result.summary.totalFindings, 'avvikelse', 'avvikelser')}`,
          `${pluralizeSv(result.summary.criticalCount, 'kritisk', 'kritiska')}, ${pluralizeSv(result.summary.warningCount, 'varning', 'varningar')}, ${pluralizeSv(result.summary.suggestionCount, 'förslag', 'förslag')}.`,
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

  const handleApplyAllActionable = async (findings: AiReviewFindingDto[]) => {
    if (!detail || findings.length === 0) return
    setApplyingBatch(true)
    let appliedCount = 0
    let latestPicklist: PicklistDetailDto | undefined
    try {
      for (const f of findings) {
        const res = await api.applyPicklistFinding(detail.id, f.id, {
          resolvedBy: operatorName,
          resolutionNote: 'Åtgärdad via batch-tillämpning av AI-förslag.',
        })
        appliedCount += 1
        latestPicklist = res.picklist
      }
      toast.success(
        `${pluralizeSv(appliedCount, 'rekommendation', 'rekommendationer')} tillämpade`,
        'Plocklistans rader, vikt och kostnad har uppdaterats.',
      )
      await refreshAfterMutation(latestPicklist)
    } catch (err) {
      toast.error(
        `Tillämpade ${appliedCount} av ${findings.length} innan fel uppstod`,
        getErrorMessage(err),
      )
      await refreshAfterMutation(latestPicklist)
    } finally {
      setApplyingBatch(false)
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

      const feedbackByStatus: Partial<
        Record<PicklistStatus, [string, string]>
      > = {
        Godkänd: [
          `Plocklista ${updated.picklistNumber} godkänd`,
          'Lagersaldo reserverat — redo för lagergolvet.',
        ],
        UnderPlock: [
          'Lagerplock startat',
          'Växlar till hyllplatssorterat lager-plockläge.',
        ],
        Packad: [
          `Plocklista ${updated.picklistNumber} packad`,
          'Redo att boka transport eller skicka utleverans.',
        ],
        Skickad: [
          'Utleverans skickad & saldo draget',
          'Kostnadsverifikation köad till Fortnox Ekonomi och KMA-händelse loggad.',
        ],
        Levererad: [
          `Plocklista ${updated.picklistNumber} levererad`,
          'Oanvänt material kan returneras från arbetsplatsen.',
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
      toast.success('Antal uppdaterat', 'Totalvikt och kostnad omräknade.')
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
      toast.success('Plockstatus sparad', `Uppdaterad av ${operatorName}.`)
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

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Sticky Left Master Rail */}
        <aside className="flex flex-col overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white xl:sticky xl:top-[64px] xl:col-span-4 xl:max-h-[calc(100vh-84px)] 2xl:col-span-3">
          <div className="border-b border-[#D9DDD9] bg-[#F7F8F7] p-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Sök nr, titel, projekt…"
                  className="h-8 w-full rounded-[5px] border border-[#CFD5D2] bg-white pr-2.5 pl-8 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#134E4A] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                title="Ny plocklista"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[5px] bg-[#134E4A] px-2.5 text-xs font-medium text-white hover:bg-[#0F3F3C]"
              >
                <Plus className="h-3.5 w-3.5" />
                Ny
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-4 gap-0.5 rounded-[5px] border border-[#CFD5D2] bg-white p-0.5 text-[11px]">
              {(
                [
                  ['all', 'Alla'],
                  ['attention', 'Åtgärd'],
                  ['picking', 'Plock'],
                  ['delivered', 'Klar'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setQuickTab(tab)}
                  className={`rounded-[4px] py-1 font-medium transition-colors ${
                    quickTab === tab
                      ? 'bg-[#134E4A] text-white'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#E8EBE8] overflow-y-auto">
            {filteredPicklists.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7280]">
                <ClipboardList className="mx-auto mb-2 h-4 w-4 text-[#9CA3AF]" />
                Inga plocklistor i detta filter.
              </div>
            ) : (
              filteredPicklists.map((pl) => {
                const selected = pl.id === selectedId
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedId(pl.id)}
                    className={`block w-full border-l-[3px] px-3.5 py-3 text-left transition-colors ${
                      selected
                        ? 'border-l-[#134E4A] bg-[#134E4A]/[0.06]'
                        : 'border-l-transparent bg-white hover:bg-[#F7F8F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <CodeBadge>{pl.picklistNumber}</CodeBadge>
                      <PicklistStatusBadge status={pl.status} />
                    </div>
                    <p className="mt-1.5 truncate text-[13px] font-medium text-[#111827]">
                      {pl.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
                      {pl.projectCode} · {pl.projectName}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                      <div>
                        {pl.criticalFindingsCount > 0 ? (
                          <span className="font-semibold text-[#B91C1C]">
                            {pluralizeSv(
                              pl.criticalFindingsCount,
                              'kritisk',
                              'kritiska',
                            )}
                          </span>
                        ) : pl.openFindingsCount > 0 ? (
                          <span className="font-medium text-[#B45309]">
                            {pluralizeSv(
                              pl.openFindingsCount,
                              'avvikelse',
                              'avvikelser',
                            )}
                          </span>
                        ) : (
                          <span className="text-[#6B7280]">
                            {pluralizeSv(pl.itemCount, 'rad', 'rader')}
                          </span>
                        )}
                      </div>
                      <span className="font-medium whitespace-nowrap text-[#111827]">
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
            <div className="rounded-[6px] border border-[#D9DDD9] bg-white p-10 text-center text-xs text-[#6B7280]">
              {loadingDetail
                ? 'Laddar plocklista, artikelrader och fynd…'
                : 'Välj en plocklista till vänster eller skapa en ny.'}
            </div>
          ) : (
            <>
              {/* Header + Connected 7-Step Track */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <CodeBadge>{detail.picklistNumber}</CodeBadge>
                        <PicklistStatusBadge status={detail.status} />
                        <KmaStatusBadge status={detail.project.kmaStatus} />
                        <span className="text-[#D1D5DB]">·</span>
                        <AiReviewStatusBadge status={detail.aiReviewStatus} />
                      </div>
                      <h2 className="text-lg font-semibold text-[#111827]">
                        {detail.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#4B5563]">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({
                              page: 'projects',
                              projectId: detail.project.id,
                            })
                          }
                          className="font-medium text-[#134E4A] hover:underline"
                        >
                          {detail.project.code} · {detail.project.name}
                        </button>
                        <span>
                          {ENVIRONMENT_TYPE_LABELS[detail.project.environmentType]}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#9CA3AF]" />
                          {detail.project.siteAddress}
                        </span>
                        <span className="whitespace-nowrap">
                          Behov: {formatDate(detail.neededByDate)}
                        </span>
                      </div>
                      {detail.notes && (
                        <p className="pt-1 text-xs text-[#4B5563]">
                          <span className="font-medium text-[#111827]">
                            Notering:
                          </span>{' '}
                          {detail.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 divide-x divide-[#D9DDD9] rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] tabular-nums">
                      <div className="px-3.5 py-2 text-right">
                        <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                          Totalvikt
                        </p>
                        <p className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                          {formatWeight(detail.totalWeightKg)}
                        </p>
                      </div>
                      <div className="px-3.5 py-2 text-right">
                        <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                          Materialvärde
                        </p>
                        <p className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                          {formatSek(detail.totalCostSek)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Connected 7-Step Horizontal Track */}
                  <div className="mt-5 overflow-x-auto border-t border-[#E8EBE8] pt-4">
                    <ol className="flex min-w-[560px] items-start justify-between">
                      {PICKLIST_WORKFLOW_STEPS.map((step, idx) => {
                        const isDone = idx < currentStepIdx
                        const isCurrent = idx === currentStepIdx
                        const isLast =
                          idx === PICKLIST_WORKFLOW_STEPS.length - 1
                        return (
                          <li
                            key={step}
                            className="relative flex flex-1 flex-col items-center text-center"
                          >
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className={`absolute top-2.5 left-1/2 h-[1.5px] w-full ${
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
                                    : 'border border-[#CFD5D2] bg-white text-[#6B7280]'
                              }`}
                            >
                              {isDone ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                idx + 1
                              )}
                            </span>
                            <span
                              className={`mt-1.5 px-1 text-[11px] whitespace-nowrap ${
                                isCurrent
                                  ? 'font-semibold text-[#111827]'
                                  : isDone
                                    ? 'font-medium text-[#374151]'
                                    : 'text-[#6B7280]'
                              }`}
                            >
                              {PICKLIST_STEPPER_SHORT_LABELS[step]}
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                </div>

                {/* Contextual Action Footer Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3">
                  <p className="text-xs text-[#4B5563]">
                    {detail.status === 'Utkast' &&
                      'Kör AI-granskning eller godkänn för att reservera saldo.'}
                    {detail.status === 'AiGranskad' &&
                      (openCriticalFindingsCount > 0 ? (
                        <span className="font-medium text-[#B91C1C]">
                          {pluralizeSv(
                            openCriticalFindingsCount,
                            'kritisk avvikelse',
                            'kritiska avvikelser',
                          )}{' '}
                          öppna — åtgärda nedan före godkännande.
                        </span>
                      ) : (
                        'Granskning klar utan kritiska hinder. Redo för godkännande.'
                      ))}
                    {detail.status === 'Godkänd' &&
                      'Saldo reserverat. Starta lagerplock eller öppna plockläge.'}
                    {detail.status === 'UnderPlock' &&
                      'Lagerplock pågår. Bocka av hyllplatser och markera packad.'}
                    {detail.status === 'Packad' &&
                      `Packad (${formatWeight(detail.totalWeightKg)}). Boka transport eller registrera utleverans.`}
                    {detail.status === 'Skickad' &&
                      'Utleverans skickad & bokförd. Kvittera leverans eller registrera retur.'}
                    {detail.status === 'Levererad' &&
                      `Levererad till ${detail.project.siteAddress}. Överblivet material kan returneras.`}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    {(detail.status === 'Utkast' ||
                      detail.status === 'AiGranskad') && (
                      <button
                        type="button"
                        disabled={updatingStatus || detail.items.length === 0}
                        onClick={() => void handleTransitionStatus('Godkänd')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Godkänn &amp; reservera saldo
                      </button>
                    )}

                    {canUseWarehouseMode && (
                      <button
                        type="button"
                        onClick={() => setWarehouseMode((prev) => !prev)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2]"
                      >
                        <Warehouse className="h-3.5 w-3.5 text-[#4B5563]" />
                        {warehouseMode ? 'Standardvy' : 'Lager-plockläge'}
                      </button>
                    )}

                    {detail.status === 'Godkänd' && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() =>
                          void handleTransitionStatus('UnderPlock')
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                      >
                        Starta lagerplock
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {detail.status === 'UnderPlock' && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleTransitionStatus('Packad')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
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
                          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2]"
                        >
                          <Truck className="h-3.5 w-3.5 text-[#4B5563]" />
                          Boka transport
                        </button>
                        <button
                          type="button"
                          disabled={updatingStatus}
                          onClick={() => void handleTransitionStatus('Skickad')}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Skicka utleverans
                        </button>
                      </>
                    )}

                    {detail.status === 'Skickad' && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleTransitionStatus('Levererad')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Markera levererad
                      </button>
                    )}

                    {canReturnMaterials && (
                      <button
                        type="button"
                        onClick={() => setShowReturnModal(true)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2]"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-[#4B5563]" />
                        Registrera retur
                      </button>
                    )}
                  </div>
                </div>
              </section>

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
                  <AiFindingsPanel
                    picklist={detail}
                    runningReview={runningReview}
                    applyingBatch={applyingBatch}
                    lastEngineMeta={lastEngineMeta}
                    lastSummary={lastAiSummary}
                    onRunReview={handleRunAiReview}
                    onApplyFinding={handleApplyFinding}
                    onApplyAllActionable={handleApplyAllActionable}
                    onDismissFinding={handleDismissFinding}
                    mutatingFindingId={mutatingFindingId}
                  />

                  {/* Material Lines ERP Table */}
                  <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9DDD9] px-4 py-3">
                      <h3 className="text-[13px] font-semibold text-[#111827]">
                        Materialrader ({detail.items.length})
                      </h3>
                      <span className="text-xs whitespace-nowrap text-[#4B5563] tabular-nums">
                        {formatWeight(detail.totalWeightKg)} ·{' '}
                        <strong className="font-semibold text-[#111827]">
                          {formatSek(detail.totalCostSek)}
                        </strong>
                      </span>
                    </div>

                    {canEditLines && (
                      <form
                        onSubmit={(e) => void handleAddArticle(e)}
                        className="flex flex-col gap-2 border-b border-[#D9DDD9] bg-[#F7F8F7] px-4 py-3 sm:flex-row sm:items-start"
                      >
                        <div ref={articlePickerRef} className="relative flex-1">
                          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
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
                            placeholder="Lägg till artikel (sök SKU, namn, dimension eller hyllplats)…"
                            className="h-8 w-full rounded-[5px] border border-[#CFD5D2] bg-white pr-3 pl-8 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#134E4A] focus:outline-none"
                          />

                          {articleDropdownOpen && !chosenArticle && (
                            <div className="absolute right-0 left-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-[5px] border border-[#CFD5D2] bg-white shadow-lg">
                              {matchingArticles.length === 0 ? (
                                <p className="px-3.5 py-3 text-xs text-[#6B7280]">
                                  Inga matchande artiklar.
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
                                    className="flex w-full items-center justify-between gap-3 border-b border-[#E8EBE8] px-3.5 py-2 text-left last:border-b-0 hover:bg-[#F7F8F7]"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <CodeBadge>{art.sku}</CodeBadge>
                                        <span className="truncate text-xs font-medium text-[#111827]">
                                          {art.name}
                                        </span>
                                      </div>
                                      <p className="mt-0.5 text-[11px] text-[#6B7280]">
                                        Hylla {art.shelfLocation} ·{' '}
                                        {
                                          ARTICLE_ENV_CLASS_LABELS[
                                            art.environmentClass
                                          ]
                                        }{' '}
                                        · {art.ecoCertification}
                                      </p>
                                    </div>
                                    <div className="shrink-0 text-right tabular-nums">
                                      <p
                                        className={`text-xs font-medium whitespace-nowrap ${
                                          art.isLowStock
                                            ? 'text-[#B91C1C]'
                                            : 'text-[#134E4A]'
                                        }`}
                                      >
                                        Ledigt:{' '}
                                        {formatNumber(art.availableQuantity)}{' '}
                                        {art.unit}
                                      </p>
                                      <p className="text-[11px] whitespace-nowrap text-[#6B7280]">
                                        {formatSek(art.unitPriceSek)}
                                      </p>
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          )}

                          {chosenArticle && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#4B5563]">
                              <ShelfBadge location={chosenArticle.shelfLocation} />
                              <span
                                className={`font-medium tabular-nums ${
                                  chosenArticle.isLowStock
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#134E4A]'
                                }`}
                              >
                                Ledigt:{' '}
                                {formatNumber(chosenArticle.availableQuantity)}{' '}
                                {chosenArticle.unit}
                              </span>
                              <span>{formatSek(chosenArticle.unitPriceSek)}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setChosenArticle(null)
                                  setArticleSearch('')
                                  setArticleDropdownOpen(true)
                                }}
                                className="font-medium text-[#134E4A] hover:underline"
                              >
                                Byt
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
                            className="h-8 w-20 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-right text-xs font-medium text-[#111827] tabular-nums focus:border-[#134E4A] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!chosenArticle || addingItem}
                            className="inline-flex h-8 items-center gap-1 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Lägg till
                          </button>
                        </div>
                      </form>
                    )}

                    {detail.items.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#6B7280]">
                        Inga artikelrader ännu. Lägg till material ovan.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                            <tr>
                              <th className="px-4 py-2 whitespace-nowrap">
                                Hylla
                              </th>
                              <th className="px-4 py-2">Artikel &amp; KMA</th>
                              <th className="px-3 py-2 text-right whitespace-nowrap">
                                Begärt
                              </th>
                              <th className="px-3 py-2 text-right whitespace-nowrap">
                                Plockat
                              </th>
                              <th className="px-3 py-2 text-right whitespace-nowrap">
                                Retur
                              </th>
                              <th className="px-3 py-2 text-right whitespace-nowrap">
                                Ledigt
                              </th>
                              <th className="px-3 py-2 text-right whitespace-nowrap">
                                Vikt
                              </th>
                              <th className="px-4 py-2 text-right whitespace-nowrap">
                                Summa
                              </th>
                              {canEditLines && <th className="w-8 px-2 py-2" />}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8EBE8]">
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
                                      ? 'bg-[#FEF2F2]/60'
                                      : 'hover:bg-[#F7F8F7]'
                                  }
                                >
                                  <td className="px-4 py-2.5 align-top whitespace-nowrap">
                                    <ShelfBadge
                                      location={item.shelfLocationSnapshot}
                                    />
                                  </td>
                                  <td className="px-4 py-2.5 align-top">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <CodeBadge>{item.articleSku}</CodeBadge>
                                      <span className="font-medium text-[#111827]">
                                        {item.articleName}
                                      </span>
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280]">
                                      {item.dimensionMm && (
                                        <span className="font-mono text-[#374151]">
                                          {item.dimensionMm}
                                        </span>
                                      )}
                                      <span>
                                        {
                                          ARTICLE_ENV_CLASS_LABELS[
                                            item.environmentClass
                                          ]
                                        }
                                      </span>
                                      <span>{item.ecoCertification}</span>
                                      {item.requiresSafetyDataSheet && (
                                        <span className="font-mono text-[#374151]">
                                          {formatSafetyDataSheetCode(
                                            item.safetyDataSheetCode,
                                          )}
                                        </span>
                                      )}
                                      {item.requiresPpe && (
                                        <span className="font-medium text-[#B45309]">
                                          PPE krävs
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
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
                                          className="w-16 rounded-[4px] border border-[#134E4A] px-1.5 py-0.5 text-right text-xs font-medium"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleUpdateItemQty(item.id)
                                          }
                                          className="rounded-[4px] bg-[#134E4A] px-1.5 py-0.5 text-[10px] font-medium text-white"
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
                                        className={`font-medium text-[#111827] ${
                                          canEditLines
                                            ? 'rounded px-1.5 py-0.5 hover:bg-[#ECEEEB]'
                                            : ''
                                        }`}
                                      >
                                        {formatNumber(item.requestedQuantity)}{' '}
                                        {item.unit}
                                      </button>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums">
                                    {formatNumber(item.pickedQuantity)}{' '}
                                    {item.unit}
                                  </td>
                                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
                                    {item.returnedQuantity > 0 ? (
                                      <span className="font-medium text-[#134E4A]">
                                        {formatNumber(item.returnedQuantity)}{' '}
                                        {item.unit}
                                      </span>
                                    ) : (
                                      <span className="text-[#9CA3AF]">0</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
                                    <span
                                      className={`font-medium ${
                                        shortage
                                          ? 'text-[#B91C1C]'
                                          : 'text-[#374151]'
                                      }`}
                                    >
                                      {formatNumber(item.availableQuantity)}{' '}
                                      {item.unit}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums">
                                    {formatWeight(item.lineWeightKg)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right align-top font-medium whitespace-nowrap text-[#111827] tabular-nums">
                                    {formatSek(item.lineCostSek)}
                                  </td>
                                  {canEditLines && (
                                    <td className="px-2 py-2.5 text-right align-top">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDeleteItem(
                                            item.id,
                                            item.articleName,
                                          )
                                        }
                                        title="Ta bort rad"
                                        className="rounded p-1 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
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

              {(detail.transports.length > 0 || detail.movements.length > 0) && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {detail.transports.length > 0 && (
                    <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                      <div className="border-b border-[#D9DDD9] px-4 py-2.5">
                        <h3 className="text-xs font-semibold text-[#111827]">
                          Kopplade transporter ({detail.transports.length})
                        </h3>
                      </div>
                      <div className="divide-y divide-[#E8EBE8]">
                        {detail.transports.map((tr) => (
                          <div
                            key={tr.id}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <CodeBadge>{tr.transportNumber}</CodeBadge>
                                <TransportStatusBadge status={tr.status} />
                              </div>
                              <p className="mt-1 truncate text-[11px] text-[#6B7280]">
                                {tr.vehicleName} · {tr.driverName}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onNavigate({ page: 'transports' })}
                              className="shrink-0 font-medium text-[#134E4A] hover:underline"
                            >
                              Öppna
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {detail.movements.length > 0 && (
                    <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                      <div className="border-b border-[#D9DDD9] px-4 py-2.5">
                        <h3 className="text-xs font-semibold text-[#111827]">
                          Lagertransaktioner ({detail.movements.length})
                        </h3>
                      </div>
                      <div className="max-h-56 divide-y divide-[#E8EBE8] overflow-y-auto">
                        {detail.movements.map((mv) => (
                          <div
                            key={mv.id}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <StockMovementBadge type={mv.movementType} />
                                <span className="truncate font-mono text-[11px] text-[#374151]">
                                  {mv.articleSku}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
                                {mv.performedBy} ·{' '}
                                {formatShortDateTime(mv.createdAt)}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 font-mono font-semibold whitespace-nowrap tabular-nums ${
                                mv.quantityDelta >= 0
                                  ? 'text-[#134E4A]'
                                  : 'text-[#111827]'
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

      <Modal
        open={showOverrideModal}
        onClose={() => setShowOverrideModal(false)}
        title="Öppna kritiska avvikelser"
        subtitle="Standardrutin är att åtgärda kritiska fynd före godkännande"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowOverrideModal(false)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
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
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#B91C1C] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-40"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Godkänn ändå (loggas i KMA)
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] p-3 text-[#7F1D1D]">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
            <p className="text-xs leading-relaxed">
              Det finns{' '}
              <strong>
                {pluralizeSv(
                  openCriticalFindingsCount,
                  'öppet kritiskt fynd',
                  'öppna kritiska fynd',
                )}
              </strong>{' '}
              på denna plocklista. Åtgärda via granskningspanelen eller ange en
              motivering för avsteg nedan.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Obligatorisk motivering vid avsteg *
            </label>
            <textarea
              rows={3}
              value={overrideNote}
              onChange={(e) => setOverrideNote(e.target.value)}
              placeholder="Ange varför plocklistan godkänns trots kritiska varningar…"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#6B7280]">
              Avsteget loggas på {operatorName} i projektets KMA-revisionsspår.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
