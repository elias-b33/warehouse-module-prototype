import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HardHat,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
  formatDateTime,
  formatSek,
  formatWeight,
  getErrorMessage,
} from '../lib/format'
import type {
  ArticleDto,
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
}

const KMA_CHECK_STATUS_OPTIONS: KmaCheckStatus[] = [
  'Godkänd',
  'Pågår',
  'ÅtgärdKrävs',
]

export function ProjectsKmaView({
  initialProjectId,
  operatorName,
  refreshSignal,
  onNavigate,
}: ProjectsKmaViewProps) {
  const toast = useToast()

  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(
    initialProjectId ?? null,
  )
  const [detail, setDetail] = useState<ProjectDetailDto | null>(null)
  const [articles, setArticles] = useState<ArticleDto[]>([])

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | ''>('')
  const [kmaCategoryFilter, setKmaCategoryFilter] = useState<KmaCategory | ''>(
    '',
  )

  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mutatingCheckId, setMutatingCheckId] = useState<number | null>(null)

  // Add KMA check modal state
  const [showAddCheck, setShowAddCheck] = useState(false)
  const [newCategory, setNewCategory] = useState<KmaCategory>('Miljö')
  const [newTitle, setNewTitle] = useState('')
  const [newStatus, setNewStatus] = useState<KmaCheckStatus>('Pågår')
  const [newResponsible, setNewResponsible] = useState(operatorName)
  const [newSafetyDoc, setNewSafetyDoc] = useState('')
  const [submittingCheck, setSubmittingCheck] = useState(false)

  useEffect(() => {
    setNewResponsible(operatorName)
  }, [operatorName])

  useEffect(() => {
    if (initialProjectId) {
      setSelectedId(initialProjectId)
    }
  }, [initialProjectId])

  const loadProjects = useCallback(async () => {
    setLoadingList(true)
    setError(null)
    try {
      const [list, allArticles] = await Promise.all([
        api.getProjects({
          status: statusFilter || undefined,
          search: search.trim() || undefined,
        }),
        api.getArticles(),
      ])
      setProjects(list)
      setArticles(allArticles)
      setSelectedId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev
        return list[0]?.id ?? null
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoadingList(false)
    }
  }, [search, statusFilter])

  const loadDetail = useCallback(async (id: number) => {
    setLoadingDetail(true)
    try {
      const result = await api.getProject(id)
      setDetail(result)
    } catch (err) {
      toast.error('Kunde inte läsa projektdata', getErrorMessage(err))
    } finally {
      setLoadingDetail(false)
    }
  }, [toast])

  useEffect(() => {
    void loadProjects()
  }, [loadProjects, refreshSignal])

  useEffect(() => {
    if (selectedId !== null) {
      void loadDetail(selectedId)
    } else {
      setDetail(null)
    }
  }, [selectedId, loadDetail, refreshSignal])

  const handleChangeCheckStatus = async (
    item: KmaCheckItemDto,
    targetStatus: KmaCheckStatus,
  ) => {
    if (!detail || item.status === targetStatus) return
    setMutatingCheckId(item.id)
    try {
      const res = await api.upsertProjectKmaCheck(detail.id, {
        kmaCheckItemId: item.id,
        category: item.category,
        title: item.title,
        status: targetStatus,
        responsible: item.responsible,
        linkedSafetyDoc: item.linkedSafetyDoc,
      })
      toast.success(
        `KMA-kontroll uppdaterad till "${KMA_STATUS_LABELS[res.item.status]}"`,
        `Projektets samlade KMA-status: ${KMA_STATUS_LABELS[res.projectKmaStatus]}. Händelse synkad till KMA-plattform.`,
      )
      await Promise.all([loadDetail(detail.id), loadProjects()])
    } catch (err) {
      toast.error('Kunde inte uppdatera KMA-kontroll', getErrorMessage(err))
    } finally {
      setMutatingCheckId(null)
    }
  }

  const handleCreateKmaCheck = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || !newTitle.trim()) return
    setSubmittingCheck(true)
    try {
      const res = await api.upsertProjectKmaCheck(detail.id, {
        kmaCheckItemId: null,
        category: newCategory,
        title: newTitle.trim(),
        status: newStatus,
        responsible: newResponsible.trim() || operatorName,
        linkedSafetyDoc: newSafetyDoc.trim() || null,
      })
      toast.success(
        'Ny KMA-kontrollpunkt tillagd',
        `${res.item.category}: ${res.item.title}`,
      )
      setShowAddCheck(false)
      setNewTitle('')
      setNewSafetyDoc('')
      setNewStatus('Pågår')
      await Promise.all([loadDetail(detail.id), loadProjects()])
    } catch (err) {
      toast.error('Kunde inte skapa KMA-kontrollpunkt', getErrorMessage(err))
    } finally {
      setSubmittingCheck(false)
    }
  }

  const filteredChecks = useMemo(() => {
    if (!detail) return []
    if (!kmaCategoryFilter) return detail.kmaChecks
    return detail.kmaChecks.filter((c) => c.category === kmaCategoryFilter)
  }, [detail, kmaCategoryFilter])

  const safetyArticles = useMemo(
    () =>
      articles.filter(
        (a) => a.requiresSafetyDataSheet || a.requiresPpe,
      ),
    [articles],
  )

  if (loadingList && projects.length === 0) {
    return <PageSkeleton />
  }

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte hämta projekt och KMA-kontroller"
          message={error}
          onRetry={() => void loadProjects()}
        />
      )}

      {/* Platform Story Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <div>
            <p className="text-xs font-semibold text-emerald-950">
              Befintlig KMA-kärna kopplad direkt till Lager &amp; Logistik
            </p>
            <p className="text-xs text-emerald-800">
              Projektets miljötyp, BASTA/SundaHus-krav och öppna KMA-kontroller
              läses automatiskt av AI-granskningsmotorn när material plockas.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ page: 'picklists', openCreatePicklist: true })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Beställ material till projekt
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Sök projektkod, projektnamn eller beställare..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | '')}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
        >
          <option value="">Alla projektstatusar</option>
          <option value="Aktiv">Aktiv</option>
          <option value="Planerad">Planerad</option>
          <option value="Pausad">Pausad</option>
          <option value="Avslutad">Avslutad</option>
        </select>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Project List */}
        <div className="space-y-3 xl:col-span-4">
          {projects.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="Inga projekt hittades"
              description="Justera sökning eller statusfilter för att visa dina byggprojekt."
            />
          ) : (
            projects.map((p) => {
              const isSelected = p.id === selectedId
              const usedPct =
                p.budgetSek > 0
                  ? Math.round(((p.netCostSek + p.reservedCostSek) / p.budgetSek) * 100)
                  : 0
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-amber-500 bg-white shadow-sm ring-2 ring-amber-500/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <CodeBadge>{p.code}</CodeBadge>
                    <KmaStatusBadge status={p.kmaStatus} />
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-slate-900">
                    {p.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">{p.customer}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <ProjectStatusBadge status={p.status} />
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {ENVIRONMENT_TYPE_LABELS[p.environmentType]}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 tabular-nums">
                    <span>
                      KMA: <strong className="text-slate-800">{p.kmaApprovedCount}/{p.kmaTotalCount}</strong> ok
                    </span>
                    <span>{p.picklistCount} plocklistor</span>
                    <span>Budget {usedPct} %</span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        {/* Right Project Detail */}
        <div className="xl:col-span-8">
          {!detail || loadingDetail ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              {loadingDetail
                ? 'Hämtar projektdetaljer och KMA-kontroller…'
                : 'Välj ett projekt till vänster för att se KMA-status och materialflöden.'}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Project Overview Header Card */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CodeBadge>{detail.code}</CodeBadge>
                      <ProjectStatusBadge status={detail.status} />
                      <KmaStatusBadge status={detail.kmaStatus} />
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        Miljö: {ENVIRONMENT_TYPE_LABELS[detail.environmentType]}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {detail.name}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {detail.customer}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {detail.siteAddress}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddCheck(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" />
                    Ny KMA-kontroll
                  </button>
                </div>

                {/* KMA Requirements callout */}
                <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
                  <p className="text-[11px] font-semibold tracking-wide text-amber-900 uppercase">
                    Projektets KMA- &amp; miljökrav (styr AI-granskning)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-950">
                    {detail.kmaRequirements}
                  </p>
                </div>

                {/* Mini Economy Strip */}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200/80">
                    <p className="text-[11px] text-slate-500">Materialbudget</p>
                    <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                      {formatSek(detail.budgetSek)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200/80">
                    <p className="text-[11px] text-slate-500">Netto förbrukat</p>
                    <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                      {formatSek(detail.netCostSek)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200/80">
                    <p className="text-[11px] text-slate-500">Reserverat</p>
                    <p className="mt-1 text-sm font-bold text-amber-700 tabular-nums">
                      {formatSek(detail.reservedCostSek)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200/80">
                    <p className="text-[11px] text-slate-500">Kvarvarande</p>
                    <p
                      className={`mt-1 text-sm font-bold tabular-nums ${
                        detail.remainingBudgetSek < 0
                          ? 'text-red-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatSek(detail.remainingBudgetSek)}
                    </p>
                  </div>
                </div>
              </section>

              {/* KMA Checklist Section */}
              <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      KMA-kontrollpunkter ({detail.kmaApprovedCount}/
                      {detail.kmaTotalCount} godkända)
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['', 'Kvalitet', 'Miljö', 'Arbetsmiljö'] as const).map(
                      (cat) => (
                        <button
                          key={cat || 'all'}
                          type="button"
                          onClick={() => setKmaCategoryFilter(cat)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            kmaCategoryFilter === cat
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {cat || 'Alla'}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {filteredChecks.length === 0 ? (
                    <p className="px-5 py-8 text-center text-xs text-slate-500">
                      Inga KMA-kontrollpunkter i vald kategori.
                    </p>
                  ) : (
                    filteredChecks.map((check) => (
                      <div
                        key={check.id}
                        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <KmaCategoryBadge category={check.category} />
                            <span className="text-sm font-medium text-slate-900">
                              {check.title}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span>Ansvarig: {check.responsible}</span>
                            <span>
                              Uppdaterad: {formatDateTime(check.updatedAt)}
                            </span>
                            {check.linkedSafetyDoc && (
                              <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                                <FileText className="h-3 w-3 text-slate-500" />
                                {check.linkedSafetyDoc}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1">
                          {KMA_CHECK_STATUS_OPTIONS.map((st) => {
                            const active = check.status === st
                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={mutatingCheckId === check.id}
                                onClick={() =>
                                  void handleChangeCheckStatus(check, st)
                                }
                                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all disabled:opacity-50 ${
                                  active
                                    ? st === 'Godkänd'
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : st === 'Pågår'
                                        ? 'bg-amber-500 text-white shadow-2xs'
                                        : 'bg-red-600 text-white shadow-2xs'
                                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                {KMA_STATUS_LABELS[st]}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Linked Picklists & Transports */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Projektets plocklistor ({detail.picklists.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({
                          page: 'picklists',
                          openCreatePicklist: true,
                        })
                      }
                      className="text-xs font-semibold text-amber-700 hover:text-amber-800"
                    >
                      + Ny plocklista
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {detail.picklists.length === 0 ? (
                      <p className="px-5 py-6 text-xs text-slate-500">
                        Inga plocklistor kopplade till detta projekt ännu.
                      </p>
                    ) : (
                      detail.picklists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() =>
                            onNavigate({
                              page: 'picklists',
                              picklistId: pl.id,
                            })
                          }
                          className="flex w-full items-center justify-between gap-2 px-5 py-3 text-left transition-colors hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <CodeBadge>{pl.picklistNumber}</CodeBadge>
                              <span className="truncate text-xs font-semibold text-slate-900">
                                {pl.title}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <PicklistStatusBadge status={pl.status} />
                              <AiReviewStatusBadge status={pl.aiReviewStatus} />
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-right tabular-nums">
                            <div>
                              <p className="text-xs font-semibold text-slate-900">
                                {formatSek(pl.totalCostSek)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatWeight(pl.totalWeightKg)}
                              </p>
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-400" />
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-blue-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Kopplade transporter ({detail.transports.length})
                      </h3>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {detail.transports.length === 0 ? (
                      <p className="px-5 py-6 text-xs text-slate-500">
                        Inga transporter bokade för projektet ännu.
                      </p>
                    ) : (
                      detail.transports.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => onNavigate({ page: 'transports' })}
                          className="flex w-full items-center justify-between gap-2 px-5 py-3 text-left transition-colors hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <CodeBadge>{tr.transportNumber}</CodeBadge>
                              <TransportStatusBadge status={tr.status} />
                            </div>
                            <p className="mt-1 truncate text-xs text-slate-600">
                              {tr.vehicleName} · {formatDate(tr.plannedDate)}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-slate-800 tabular-nums">
                            {formatWeight(tr.totalWeightKg)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </section>
              </div>

              {/* Linked Safety Data Sheets & PPE Materials */}
              <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Säkerhetsdatablad (SDB) &amp; Skyddskrav i artikelregistret
                      </h3>
                      <p className="text-xs text-slate-500">
                        Material som automatiskt utlöser KMA- &amp; PPE-kontroll vid plock
                      </p>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {safetyArticles.length === 0 ? (
                    <p className="px-5 py-6 text-xs text-slate-500">
                      Inga SDB/PPE-krävande artiklar registrerade.
                    </p>
                  ) : (
                    safetyArticles.slice(0, 6).map((art) => (
                      <div
                        key={art.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <CodeBadge>{art.sku}</CodeBadge>
                          <span className="text-xs font-semibold text-slate-900">
                            {art.name}
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200">
                            {art.ecoCertification}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {art.requiresSafetyDataSheet && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-medium text-orange-900 ring-1 ring-orange-200">
                              <FileText className="h-3 w-3" />
                              SDB: {art.safetyDataSheetCode ?? 'Krävs'}
                            </span>
                          )}
                          {art.requiresPpe && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200">
                              <HardHat className="h-3 w-3" />
                              PPE{art.recommendedPpeSku ? `: ${art.recommendedPpeSku}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Add KMA Check Modal */}
      <Modal
        open={showAddCheck}
        onClose={() => setShowAddCheck(false)}
        title="Lägg till KMA-kontrollpunkt"
        subtitle={
          detail ? `${detail.code} — ${detail.name}` : undefined
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAddCheck(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="add-kma-check-form"
              disabled={submittingCheck || !newTitle.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Kategori
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as KmaCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
              >
                <option value="Kvalitet">Kvalitet</option>
                <option value="Miljö">Miljö</option>
                <option value="Arbetsmiljö">Arbetsmiljö</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Status
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as KmaCheckStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
              >
                <option value="Pågår">Pågår</option>
                <option value="Godkänd">Godkänd</option>
                <option value="ÅtgärdKrävs">Åtgärd krävs</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Kontrollpunkt / Krav *
            </label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="t.ex. Verifiera BASTA-registrering för tätskikt"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Ansvarig
              </label>
              <input
                type="text"
                value={newResponsible}
                onChange={(e) => setNewResponsible(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Kopplat SDB / Dokument (valfritt)
              </label>
              <input
                type="text"
                value={newSafetyDoc}
                onChange={(e) => setNewSafetyDoc(e.target.value)}
                placeholder="t.ex. SDB-TAT-04.pdf"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
