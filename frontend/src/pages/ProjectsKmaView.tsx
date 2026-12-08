import {
  ArrowUpRight,
  Building2,
  FileText,
  HardHat,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import { InfoTip } from '../components/ui/InfoTip'
import { Modal } from '../components/ui/Modal'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import {
  AiReviewStatusBadge,
  CodeBadge,
  KmaCategoryBadge,
  KmaStatusBadge,
  PicklistStatusBadge,
  ProjectStatusBadge,
  TransportStatusBadge,
} from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  ENVIRONMENT_TYPE_LABELS,
  KMA_STATUS_LABELS,
  formatDate,
  formatNumber,
  formatSafetyDataSheetCode,
  formatSek,
  formatShortDateTime,
  formatWeight,
  getErrorMessage,
  pluralizeSv,
} from '../lib/format'
import { GLOSSARY } from '../lib/glossary'
import type {
  KmaCategory,
  KmaCheckItemDto,
  KmaCheckStatus,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectStatus,
} from '../types/api'
import type { NavigationIntent } from '../types/navigation'

interface ProjectsKmaViewProps {
  initialProjectId?: number
  operatorName: string
  refreshSignal: number
  onNavigate: (intent: NavigationIntent) => void
  /** Fires when the user picks another project, so the address bar can follow. */
  onSelectedProjectChange?: (projectId: number | null) => void
}

const KMA_CHECK_STATUS_OPTIONS: KmaCheckStatus[] = [
  'Pågår',
  'Godkänd',
  'ÅtgärdKrävs',
]

const KMA_CATEGORIES: KmaCategory[] = ['Kvalitet', 'Miljö', 'Arbetsmiljö']

const SEARCH_DEBOUNCE_MS = 250

const inputClass =
  'mt-1 h-9 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-[13px] text-[#111827] focus:border-[#134E4A] focus:outline-none'

export function ProjectsKmaView({
  initialProjectId,
  operatorName,
  refreshSignal,
  onNavigate,
  onSelectedProjectChange,
}: ProjectsKmaViewProps) {
  const toast = useToast()

  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(
    initialProjectId ?? null,
  )
  const [detail, setDetail] = useState<ProjectDetailDto | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | ''>('')
  const [kmaCategoryFilter, setKmaCategoryFilter] = useState<KmaCategory | ''>(
    '',
  )
  /** Bump to re-fetch list and detail after a change or a retry. */
  const [reloadToken, setReloadToken] = useState(0)

  // Each fetch is identified by a key; a result only counts if its key is still current.
  // That way a slow response for an old search or an old project can never overwrite newer data.
  const listKey = [statusFilter, search, refreshSignal, reloadToken].join('|')
  const [listState, setListState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  })
  const detailKey =
    selectedId === null ? null : [selectedId, refreshSignal, reloadToken].join('|')
  const [detailState, setDetailState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  })

  const hasLoadedList = listState.key !== null
  const loadingList = listState.key !== listKey
  const error = listState.key === listKey ? listState.error : null
  const loadingDetail = detailKey !== null && detailState.key !== detailKey
  const detailError = detailState.key === detailKey ? detailState.error : null
  const [mutatingCheckId, setMutatingCheckId] = useState<number | null>(null)

  const [showAddCheck, setShowAddCheck] = useState(false)
  const [newCategory, setNewCategory] = useState<KmaCategory>('Miljö')
  const [newTitle, setNewTitle] = useState('')
  const [newStatus, setNewStatus] = useState<KmaCheckStatus>('Pågår')
  const [newResponsible, setNewResponsible] = useState(operatorName)
  const [newSafetyDoc, setNewSafetyDoc] = useState('')
  const [submittingCheck, setSubmittingCheck] = useState(false)

  const formIds = {
    category: useId(),
    status: useId(),
    title: useId(),
    responsible: useId(),
    doc: useId(),
  }

  // Follow deep links (dashboard, search, back/forward) without an effect.
  const [lastInitialProjectId, setLastInitialProjectId] = useState(initialProjectId)
  if (initialProjectId !== lastInitialProjectId) {
    setLastInitialProjectId(initialProjectId)
    if (initialProjectId) setSelectedId(initialProjectId)
  }

  // Debounce typing so we don't hit the API on every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const selectProject = useCallback(
    (id: number | null) => {
      setSelectedId(id)
      onSelectedProjectChange?.(id)
    },
    [onSelectedProjectChange],
  )

  const reload = useCallback(() => setReloadToken((t) => t + 1), [])

  useEffect(() => {
    let cancelled = false
    api
      .getProjects({
        status: statusFilter || undefined,
        search: search || undefined,
      })
      .then((list) => {
        if (cancelled) return
        setProjects(list)
        // Keep the open project even if a filter hides it from the list;
        // only auto-pick the first one when nothing is selected yet.
        setSelectedId((prev) => prev ?? list[0]?.id ?? null)
        setListState({ key: listKey, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setListState({ key: listKey, error: getErrorMessage(err) })
      })
    return () => {
      cancelled = true
    }
  }, [listKey, statusFilter, search])

  useEffect(() => {
    if (selectedId === null || detailKey === null) return
    let cancelled = false
    api
      .getProject(selectedId)
      .then((result) => {
        if (cancelled) return
        setDetail(result)
        setDetailState({ key: detailKey, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setDetailState({ key: detailKey, error: getErrorMessage(err) })
      })
    return () => {
      cancelled = true
    }
  }, [detailKey, selectedId])

  const visibleDetail = detail && detail.id === selectedId ? detail : null

  const openAddCheck = () => {
    setNewResponsible(operatorName)
    setNewTitle('')
    setNewSafetyDoc('')
    setNewStatus('Pågår')
    if (kmaCategoryFilter) setNewCategory(kmaCategoryFilter)
    setShowAddCheck(true)
  }

  const handleChangeCheckStatus = async (
    item: KmaCheckItemDto,
    targetStatus: KmaCheckStatus,
  ) => {
    if (!visibleDetail || item.status === targetStatus) return
    const projectId = visibleDetail.id
    setMutatingCheckId(item.id)
    try {
      const res = await api.upsertProjectKmaCheck(projectId, {
        kmaCheckItemId: item.id,
        category: item.category,
        title: item.title,
        status: targetStatus,
        responsible: item.responsible,
        linkedSafetyDoc: item.linkedSafetyDoc,
      })
      const projectStatusChanged = res.projectKmaStatus !== visibleDetail.kmaStatus
      toast.success(
        `Status ändrad till ”${KMA_STATUS_LABELS[res.item.status]}”`,
        `${item.title}. ` +
          (projectStatusChanged
            ? `Projektets KMA-status ändrades till ”${KMA_STATUS_LABELS[res.projectKmaStatus]}”.`
            : `Projektets KMA-status är fortfarande ”${KMA_STATUS_LABELS[res.projectKmaStatus]}”.`),
      )
      reload()
    } catch (err) {
      toast.error('Kunde inte ändra status', getErrorMessage(err))
    } finally {
      setMutatingCheckId(null)
    }
  }

  const handleCreateKmaCheck = async (e: FormEvent) => {
    e.preventDefault()
    if (!visibleDetail || !newTitle.trim()) return
    const projectId = visibleDetail.id
    setSubmittingCheck(true)
    try {
      const res = await api.upsertProjectKmaCheck(projectId, {
        kmaCheckItemId: null,
        category: newCategory,
        title: newTitle.trim(),
        status: newStatus,
        responsible: newResponsible.trim() || operatorName,
        linkedSafetyDoc: newSafetyDoc.trim() || null,
      })
      toast.success(
        'Kontrollpunkten är tillagd',
        `${res.item.category}: ${res.item.title}`,
      )
      setShowAddCheck(false)
      reload()
    } catch (err) {
      toast.error('Kunde inte spara kontrollpunkten', getErrorMessage(err))
    } finally {
      setSubmittingCheck(false)
    }
  }

  const filteredChecks = useMemo(() => {
    if (!visibleDetail) return []
    if (!kmaCategoryFilter) return visibleDetail.kmaChecks
    return visibleDetail.kmaChecks.filter((c) => c.category === kmaCategoryFilter)
  }, [visibleDetail, kmaCategoryFilter])

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { '': visibleDetail?.kmaChecks.length ?? 0 }
    for (const c of visibleDetail?.kmaChecks ?? []) {
      counts[c.category] = (counts[c.category] ?? 0) + 1
    }
    return counts
  }, [visibleDetail])

  const orderForProject = (projectId: number) =>
    onNavigate({
      page: 'picklists',
      openCreatePicklist: true,
      createForProjectId: projectId,
    })

  if (!hasLoadedList && loadingList) {
    return <PageSkeleton />
  }

  const filtersActive = search !== '' || statusFilter !== ''

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte hämta projekten"
          message={error}
          onRetry={reload}
        />
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] pb-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative max-w-md min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Sök projekt, beställare eller adress…"
              aria-label="Sök projekt"
              className="h-9 w-full rounded-[5px] border border-[#CFD5D2] bg-white pr-8 pl-8 text-[13px] text-[#111827] placeholder:text-[#6B7280] focus:border-[#134E4A] focus:outline-none"
            />
            {loadingList && hasLoadedList && (
              <Loader2
                aria-label="Söker…"
                className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#6B7280]"
              />
            )}
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ProjectStatus | '')
            }
            aria-label="Filtrera på projektstatus"
            className="h-9 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-[13px] font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
          >
            <option value="">Alla projektstatusar</option>
            <option value="Aktiv">Aktiva</option>
            <option value="Planerad">Planerade</option>
            <option value="Pausad">Pausade</option>
            <option value="Avslutad">Avslutade</option>
          </select>
        </div>

        <button
          type="button"
          disabled={!visibleDetail}
          onClick={() => visibleDetail && orderForProject(visibleDetail.id)}
          className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5 text-[#134E4A]" />
          {visibleDetail
            ? `Beställ material till ${visibleDetail.code}`
            : 'Beställ material'}
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Project list */}
        <aside
          aria-label="Projektlista"
          className="min-w-0 xl:sticky xl:top-[72px] xl:col-span-4 xl:max-h-[calc(100vh-92px)] xl:overflow-y-auto 2xl:col-span-3"
        >
          {projects.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-4 w-4" />}
              title="Inga projekt matchar"
              description={
                filtersActive
                  ? 'Inget projekt matchar sökningen eller filtret.'
                  : 'Det finns inga projekt registrerade ännu.'
              }
              action={
                filtersActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('')
                      setStatusFilter('')
                    }}
                    className="inline-flex h-8 items-center rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
                  >
                    Rensa sökning och filter
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-[#E8EBE8] overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
              {projects.map((p) => {
                const isSelected = p.id === selectedId
                const usedPct =
                  p.budgetSek > 0
                    ? Math.round(
                        ((p.netCostSek + p.reservedCostSek) / p.budgetSek) *
                          100,
                      )
                    : 0

                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => selectProject(p.id)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`block w-full border-l-[3px] px-4 py-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-l-[#134E4A] bg-[#134E4A]/[0.06]'
                          : 'border-l-transparent bg-white hover:bg-[#F7F8F7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <CodeBadge>{p.code}</CodeBadge>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="text-[11px] text-[#6B7280]">KMA</span>
                          <KmaStatusBadge status={p.kmaStatus} />
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-[13px] font-semibold text-[#111827]">
                        {p.name}
                      </h3>
                      <p className="mt-0.5 text-xs leading-snug text-[#4B5563]">
                        {p.customer} · {ENVIRONMENT_TYPE_LABELS[p.environmentType]}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-[#4B5563] tabular-nums">
                        <span className="whitespace-nowrap">
                          {p.kmaApprovedCount} av {p.kmaTotalCount} KMA klara
                        </span>
                        <span className="whitespace-nowrap">
                          {pluralizeSv(p.picklistCount, 'plocklista', 'plocklistor')}
                        </span>
                        <span className="whitespace-nowrap">
                          {usedPct} % av budget
                        </span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        {/* Detail */}
        <div className="min-w-0 space-y-5 xl:col-span-8 2xl:col-span-9" aria-busy={loadingDetail}>
          {detailError && (
            <ErrorBanner
              title={
                visibleDetail
                  ? 'Kunde inte uppdatera projektet – du ser senast hämtade uppgifter'
                  : 'Kunde inte öppna projektet'
              }
              message={detailError}
              onRetry={reload}
            />
          )}
          {!visibleDetail ? (
            detailError ? null : (
            <div className="rounded-[6px] border border-[#D9DDD9] bg-white p-10 text-center text-[13px] text-[#4B5563]">
              {selectedId !== null ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Öppnar projektet…
                </span>
              ) : (
                'Välj ett projekt i listan för att se detaljer.'
              )}
            </div>
            )
          ) : (
            <>
              {/* Overview */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <CodeBadge>{visibleDetail.code}</CodeBadge>
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#4B5563]">
                          Projekt
                          <ProjectStatusBadge status={visibleDetail.status} />
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#4B5563]">
                          KMA
                          <KmaStatusBadge status={visibleDetail.kmaStatus} />
                        </span>
                        <span className="text-[11.5px] text-[#4B5563]">
                          Miljö: {ENVIRONMENT_TYPE_LABELS[visibleDetail.environmentType]}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold text-[#111827]">
                        {visibleDetail.name}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-[#6B7280]" />
                          {visibleDetail.customer}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#6B7280]" />
                          {visibleDetail.siteAddress}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-l-[3px] border-[#134E4A] bg-[#F7F8F7] py-2 pr-3 pl-3 text-xs leading-relaxed text-[#374151]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#111827]">
                      Projektets KMA- och miljökrav
                      <InfoTip label="Hur används kraven?" align="right">
                        Kraven används automatiskt när plocklistor till
                        projektet kontrolleras, t.ex. för att upptäcka material
                        med fel miljöklass eller saknat säkerhetsdatablad.
                      </InfoTip>
                    </span>
                    <p className="mt-0.5">{visibleDetail.kmaRequirements}</p>
                  </div>
                </div>

                {/* Economy strip */}
                <dl className="grid grid-cols-2 gap-px border-t border-[#D9DDD9] bg-[#E5E8E5] sm:grid-cols-4 [&>div]:bg-[#F7F8F7]">
                  <div className="px-4 py-3 tabular-nums">
                    <dt className="text-[11.5px] font-medium text-[#4B5563]">
                      Materialbudget
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                      {formatSek(visibleDetail.budgetSek)}
                    </dd>
                  </div>
                  <div className="px-4 py-3 tabular-nums">
                    <dt className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#4B5563]">
                      Förbrukat (netto)
                      <InfoTip label="Vad betyder netto?">{GLOSSARY.netto}</InfoTip>
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                      {formatSek(visibleDetail.netCostSek)}
                    </dd>
                  </div>
                  <div className="px-4 py-3 tabular-nums">
                    <dt className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#4B5563]">
                      Reserverat
                      <InfoTip label="Vad betyder reserverat?">
                        {GLOSSARY.reserverat}
                      </InfoTip>
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                      {formatSek(visibleDetail.reservedCostSek)}
                    </dd>
                  </div>
                  <div className="px-4 py-3 tabular-nums">
                    <dt className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#4B5563]">
                      Kvar av budget
                      <InfoTip label="Hur räknas kvar av budget?" align="left">
                        {GLOSSARY.kvar}
                      </InfoTip>
                    </dt>
                    <dd
                      className={`mt-0.5 text-sm font-semibold whitespace-nowrap ${
                        visibleDetail.remainingBudgetSek < 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#134E4A]'
                      }`}
                    >
                      {formatSek(visibleDetail.remainingBudgetSek)}
                      {visibleDetail.remainingBudgetSek < 0 && (
                        <span className="ml-1 text-[11px] font-medium">
                          (över budget)
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* KMA checklist */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] px-4 py-3">
                  <div>
                    <h3 className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#111827]">
                      KMA-kontrollpunkter
                      <InfoTip label="Vad är KMA?" align="right">
                        {GLOSSARY.kma}
                      </InfoTip>
                    </h3>
                    <p className="text-xs text-[#4B5563]">
                      {visibleDetail.kmaApprovedCount} av {visibleDetail.kmaTotalCount}{' '}
                      godkända
                      {visibleDetail.kmaActionRequiredCount > 0 && (
                        <span className="font-medium text-[#B91C1C]">
                          {' '}
                          · {visibleDetail.kmaActionRequiredCount} kräver åtgärd
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label="Visa kategori"
                      className="inline-flex rounded-[5px] border border-[#CFD5D2] bg-[#F7F8F7] p-0.5"
                    >
                      {(['', ...KMA_CATEGORIES] as const).map((cat) => (
                        <button
                          key={cat || 'all'}
                          type="button"
                          aria-pressed={kmaCategoryFilter === cat}
                          onClick={() => setKmaCategoryFilter(cat)}
                          className={`rounded-[4px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                            kmaCategoryFilter === cat
                              ? 'bg-[#134E4A] text-white'
                              : 'text-[#374151] hover:text-[#111827]'
                          }`}
                        >
                          {cat || 'Alla'}{' '}
                          <span className="tabular-nums opacity-75">
                            {categoryCounts[cat] ?? 0}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={openAddCheck}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#0F3F3C]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Lägg till kontroll
                    </button>
                  </div>
                </div>

                <ul className="divide-y divide-[#E8EBE8]">
                  {filteredChecks.length === 0 ? (
                    <li className="px-4 py-8 text-center text-xs text-[#4B5563]">
                      {kmaCategoryFilter
                        ? `Inga kontrollpunkter inom ${kmaCategoryFilter.toLowerCase()} ännu.`
                        : 'Inga kontrollpunkter ännu. Lägg till den första med knappen ovan.'}
                    </li>
                  ) : (
                    filteredChecks.map((check) => {
                      const busy = mutatingCheckId === check.id
                      return (
                        <li
                          key={check.id}
                          className={`flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between ${
                            check.status === 'ÅtgärdKrävs' ? 'bg-[#FEF2F2]/60' : ''
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <KmaCategoryBadge category={check.category} />
                              <span className="text-[13px] font-medium text-[#111827]">
                                {check.title}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#4B5563]">
                              <span>Ansvarig: {check.responsible}</span>
                              <span className="tabular-nums">
                                Ändrad {formatShortDateTime(check.updatedAt)}
                              </span>
                              {check.linkedSafetyDoc && (
                                <span className="inline-flex items-center gap-1 text-[#374151]">
                                  <FileText className="h-3 w-3 text-[#6B7280]" />
                                  <span className="font-mono">{check.linkedSafetyDoc}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-[11px] text-[#6B7280] lg:sr-only">
                              Status:
                            </span>
                            <div
                              role="group"
                              aria-label={`Status för ${check.title}`}
                              className="inline-flex items-center rounded-[5px] border border-[#CFD5D2] bg-[#F7F8F7] p-0.5"
                            >
                              {KMA_CHECK_STATUS_OPTIONS.map((st) => {
                                const active = check.status === st
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    aria-pressed={active}
                                    disabled={busy}
                                    onClick={() =>
                                      void handleChangeCheckStatus(check, st)
                                    }
                                    className={`min-h-8 rounded-[4px] px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors disabled:cursor-wait ${
                                      active
                                        ? st === 'ÅtgärdKrävs'
                                          ? 'bg-[#B91C1C] font-semibold text-white'
                                          : st === 'Godkänd'
                                            ? 'bg-[#134E4A] font-semibold text-white'
                                            : 'bg-[#FEF3C7] font-semibold text-[#92400E] ring-1 ring-[#F2D49B]'
                                        : 'text-[#374151] hover:bg-white hover:text-[#111827]'
                                    }`}
                                  >
                                    {KMA_STATUS_LABELS[st]}
                                  </button>
                                )
                              })}
                            </div>
                            {busy && (
                              <Loader2
                                aria-label="Sparar…"
                                className="h-3.5 w-3.5 animate-spin text-[#6B7280]"
                              />
                            )}
                          </div>
                        </li>
                      )
                    })
                  )}
                </ul>
              </section>

              {/* Picklists */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
                  <h3 className="text-[13px] font-semibold text-[#111827]">
                    Projektets plocklistor ({visibleDetail.picklists.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => orderForProject(visibleDetail.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-[5px] px-2 text-xs font-medium text-[#134E4A] hover:bg-[#F3F4F2]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ny plocklista
                  </button>
                </div>

                {visibleDetail.picklists.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[#4B5563]">
                    Inget material beställt till projektet ännu.
                  </p>
                ) : (
                  <div className="relative overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-xs">
                      <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                        <tr>
                          <th scope="col" className="px-4 py-2">Plocklista</th>
                          <th scope="col" className="px-4 py-2 whitespace-nowrap">Status</th>
                          <th scope="col" className="px-4 py-2 whitespace-nowrap">Kontroll</th>
                          <th scope="col" className="px-4 py-2 text-right whitespace-nowrap">Vikt</th>
                          <th scope="col" className="px-4 py-2 text-right whitespace-nowrap">Belopp</th>
                          <th scope="col" className="w-8 px-2 py-2">
                            <span className="sr-only">Öppna</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8EBE8]">
                        {visibleDetail.picklists.map((pl) => {
                          const open = () =>
                            onNavigate({ page: 'picklists', picklistId: pl.id })
                          return (
                            <tr
                              key={pl.id}
                              onClick={open}
                              className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                            >
                              <td className="px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    open()
                                  }}
                                  className="text-left"
                                >
                                  <CodeBadge>{pl.picklistNumber}</CodeBadge>
                                  <span className="mt-0.5 block font-medium text-[#111827] hover:underline">
                                    {pl.title}
                                  </span>
                                </button>
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap">
                                <PicklistStatusBadge status={pl.status} />
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap">
                                {pl.criticalFindingsCount > 0 ? (
                                  <span className="font-medium text-[#B91C1C]">
                                    {pluralizeSv(pl.criticalFindingsCount, 'kritisk avvikelse', 'kritiska avvikelser')}
                                  </span>
                                ) : (
                                  <AiReviewStatusBadge status={pl.aiReviewStatus} />
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap text-[#4B5563] tabular-nums">
                                {formatWeight(pl.totalWeightKg)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-medium whitespace-nowrap text-[#111827] tabular-nums">
                                {formatSek(pl.totalCostSek)}
                              </td>
                              <td className="px-2 py-2.5 text-right text-[#6B7280]">
                                <ArrowUpRight aria-hidden="true" className="inline h-3.5 w-3.5" />
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Transports + safety */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                  <div className="border-b border-[#D9DDD9] px-4 py-3">
                    <h3 className="text-[13px] font-semibold text-[#111827]">
                      Transporter till projektet ({visibleDetail.transports.length})
                    </h3>
                  </div>
                  <ul className="divide-y divide-[#E8EBE8]">
                    {visibleDetail.transports.length === 0 ? (
                      <li className="px-4 py-6 text-xs text-[#4B5563]">
                        Inga transporter bokade ännu. Transport bokas när en
                        plocklista är packad.
                      </li>
                    ) : (
                      visibleDetail.transports.map((tr) => (
                        <li key={tr.id}>
                          <button
                            type="button"
                            onClick={() => onNavigate({ page: 'transports' })}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F7F8F7]"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <CodeBadge>{tr.transportNumber}</CodeBadge>
                                <TransportStatusBadge status={tr.status} />
                              </div>
                              <p className="mt-1 truncate text-xs text-[#4B5563]">
                                {tr.vehicleName} · {formatDate(tr.plannedDate)}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-medium whitespace-nowrap text-[#111827] tabular-nums">
                              {formatWeight(tr.totalWeightKg)}
                            </span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                </section>

                <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                  <div className="border-b border-[#D9DDD9] px-4 py-3">
                    <h3 className="text-[13px] font-semibold text-[#111827]">
                      Säkerhetskrav för projektets material
                    </h3>
                    <p className="mt-0.5 inline-flex flex-wrap items-center gap-x-1 text-[11.5px] text-[#4B5563]">
                      Säkerhetsdatablad
                      <InfoTip label="Vad är ett säkerhetsdatablad (SDB)?">
                        {GLOSSARY.sdb}
                      </InfoTip>
                      och skyddsutrustning
                      <InfoTip label="Vad är skyddsutrustning (PPE)?">
                        {GLOSSARY.ppe}
                      </InfoTip>
                      som krävs på arbetsplatsen
                    </p>
                  </div>
                  <ul className="divide-y divide-[#E8EBE8]">
                    {visibleDetail.safetyArticles.length === 0 ? (
                      <li className="flex items-start gap-2.5 px-4 py-5 text-xs text-[#4B5563]">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#134E4A]" />
                        Inget av projektets material kräver säkerhetsdatablad
                        eller särskild skyddsutrustning.
                      </li>
                    ) : (
                      visibleDetail.safetyArticles.map((art) => (
                        <li
                          key={art.articleId}
                          className="px-4 py-3 text-xs"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <span className="font-medium text-[#111827]">
                              {art.name}
                            </span>
                            <span className="text-[11.5px] whitespace-nowrap text-[#4B5563] tabular-nums">
                              {formatNumber(art.totalQuantity)} {art.unit}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            <span className="font-mono">{art.sku}</span> · på{' '}
                            {art.picklistNumbers.join(', ')}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {art.requiresSafetyDataSheet && (
                              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#ECEEEB] px-2 py-0.5 text-[11px] font-medium text-[#374151]">
                                <FileText className="h-3 w-3" />
                                Säkerhetsdatablad{' '}
                                <span className="font-mono">
                                  {formatSafetyDataSheetCode(art.safetyDataSheetCode)}
                                </span>
                              </span>
                            )}
                            {art.requiresPpe && (
                              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                                <HardHat className="h-3 w-3" />
                                Skyddsutrustning krävs
                                {art.recommendedPpeSku && (
                                  <span className="font-mono">
                                    ({art.recommendedPpeSku})
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </li>
                      ))
                    )}
                  </ul>
                </section>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add KMA check */}
      <Modal
        open={showAddCheck}
        onClose={() => setShowAddCheck(false)}
        title="Lägg till KMA-kontrollpunkt"
        subtitle={visibleDetail ? `${visibleDetail.code} — ${visibleDetail.name}` : undefined}
        size="md"
        closeOnBackdrop={false}
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAddCheck(false)}
              className="inline-flex h-9 items-center rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="add-kma-check-form"
              disabled={submittingCheck || !newTitle.trim()}
              className="inline-flex h-9 items-center rounded-[5px] bg-[#134E4A] px-3.5 text-xs font-semibold text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              {submittingCheck ? 'Sparar…' : 'Spara kontrollpunkt'}
            </button>
          </>
        }
      >
        <form
          id="add-kma-check-form"
          onSubmit={(e) => void handleCreateKmaCheck(e)}
          className="space-y-4"
        >
          <div>
            <label htmlFor={formIds.title} className="block text-xs font-medium text-[#374151]">
              Vad ska kontrolleras? <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id={formIds.title}
              type="text"
              required
              data-autofocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="t.ex. Verifiera BASTA-registrering för tätskikt"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={formIds.category} className="block text-xs font-medium text-[#374151]">
                Kategori
              </label>
              <select
                id={formIds.category}
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as KmaCategory)}
                className={inputClass}
              >
                {KMA_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={formIds.status} className="block text-xs font-medium text-[#374151]">
                Status
              </label>
              <select
                id={formIds.status}
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as KmaCheckStatus)}
                className={inputClass}
              >
                <option value="Pågår">Pågår</option>
                <option value="Godkänd">Godkänd</option>
                <option value="ÅtgärdKrävs">Åtgärd krävs</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={formIds.responsible} className="block text-xs font-medium text-[#374151]">
                Ansvarig
              </label>
              <input
                id={formIds.responsible}
                type="text"
                value={newResponsible}
                onChange={(e) => setNewResponsible(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor={formIds.doc} className="block text-xs font-medium text-[#374151]">
                Kopplat dokument <span className="font-normal text-[#6B7280]">(valfritt)</span>
              </label>
              <input
                id={formIds.doc}
                type="text"
                value={newSafetyDoc}
                onChange={(e) => setNewSafetyDoc(e.target.value)}
                placeholder="t.ex. SDB-TAT-04.pdf"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
