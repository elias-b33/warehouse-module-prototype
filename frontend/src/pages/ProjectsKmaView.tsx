import {
  ArrowUpRight,
  Building2,
  FileText,
  MapPin,
  Plus,
  Search,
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
  formatSafetyDataSheetCode,
  formatSek,
  formatShortDateTime,
  formatWeight,
  getErrorMessage,
  pluralizeSv,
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

  const loadDetail = useCallback(
    async (id: number) => {
      setLoadingDetail(true)
      try {
        const result = await api.getProject(id)
        setDetail(result)
      } catch (err) {
        toast.error('Kunde inte läsa projektdata', getErrorMessage(err))
      } finally {
        setLoadingDetail(false)
      }
    },
    [toast],
  )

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
        `KMA-kontroll uppdaterad till ”${KMA_STATUS_LABELS[res.item.status]}”`,
        `Projektets samlade KMA-status: ${KMA_STATUS_LABELS[res.projectKmaStatus]}.`,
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
        'KMA-kontrollpunkt tillagd',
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
    () => articles.filter((a) => a.requiresSafetyDataSheet || a.requiresPpe),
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

      {/* Flush Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] pb-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Sök projektkod, projektnamn eller beställare…"
              className="h-8 w-full rounded-[5px] border border-[#CFD5D2] bg-white pr-3 pl-8 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#134E4A] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ProjectStatus | '')
            }
            className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
          >
            <option value="">Alla statusar</option>
            <option value="Aktiv">Aktiv</option>
            <option value="Planerad">Planerad</option>
            <option value="Pausad">Pausad</option>
            <option value="Avslutad">Avslutad</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            onNavigate({ page: 'picklists', openCreatePicklist: true })
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2]"
        >
          <Plus className="h-3.5 w-3.5 text-[#134E4A]" />
          Beställ material till projekt
        </button>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Sticky Left Project Rail */}
        <aside className="xl:sticky xl:top-[64px] xl:col-span-4 xl:max-h-[calc(100vh-84px)] xl:overflow-y-auto 2xl:col-span-3">
          {projects.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-4 w-4" />}
              title="Inga projekt hittades"
              description="Justera sökning eller statusfilter."
            />
          ) : (
            <div className="divide-y divide-[#E8EBE8] overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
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
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`block w-full border-l-[3px] px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-l-[#134E4A] bg-[#134E4A]/[0.06]'
                        : 'border-l-transparent bg-white hover:bg-[#F7F8F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <CodeBadge>{p.code}</CodeBadge>
                      <KmaStatusBadge status={p.kmaStatus} />
                    </div>
                    <h3 className="mt-1.5 text-[13px] font-semibold text-[#111827]">
                      {p.name}
                    </h3>
                    <p className="mt-0.5 text-xs leading-snug text-[#6B7280]">
                      {p.customer} · {ENVIRONMENT_TYPE_LABELS[p.environmentType]}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
                      <span className="whitespace-nowrap">
                        KMA {p.kmaApprovedCount}/{p.kmaTotalCount}
                      </span>
                      <span className="whitespace-nowrap">
                        {pluralizeSv(p.picklistCount, 'plocklista', 'plocklistor')}
                      </span>
                      <span className="whitespace-nowrap">
                        Budget {usedPct} %
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </aside>

        {/* Right Detail Panel */}
        <div className="space-y-5 xl:col-span-8 2xl:col-span-9">
          {!detail || loadingDetail ? (
            <div className="rounded-[6px] border border-[#D9DDD9] bg-white p-10 text-center text-xs text-[#6B7280]">
              {loadingDetail
                ? 'Hämtar projektdetaljer och KMA-kontroller…'
                : 'Välj ett projekt till vänster.'}
            </div>
          ) : (
            <>
              {/* Project Overview Panel */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <CodeBadge>{detail.code}</CodeBadge>
                        <ProjectStatusBadge status={detail.status} />
                        <KmaStatusBadge status={detail.kmaStatus} />
                        <span className="text-xs text-[#6B7280]">
                          {ENVIRONMENT_TYPE_LABELS[detail.environmentType]}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold text-[#111827]">
                        {detail.name}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-[#9CA3AF]" />
                          {detail.customer}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#9CA3AF]" />
                          {detail.siteAddress}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAddCheck(true)}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ny KMA-kontroll
                    </button>
                  </div>

                  <div className="mt-4 border-l-[3px] border-[#134E4A] bg-[#F7F8F7] py-2 pr-3 pl-3 text-xs text-[#374151]">
                    <span className="font-semibold text-[#111827]">
                      KMA- &amp; miljökrav (styr granskning):{' '}
                    </span>
                    {detail.kmaRequirements}
                  </div>
                </div>

                {/* Symmetrical Economy Strip */}
                <div className="grid grid-cols-2 divide-y divide-[#E5E8E5] border-t border-[#D9DDD9] bg-[#F7F8F7] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="px-4 py-3 tabular-nums">
                    <p className="text-[11px] font-medium text-[#6B7280]">
                      Materialbudget
                    </p>
                    <p className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                      {formatSek(detail.budgetSek)}
                    </p>
                  </div>
                  <div className="px-4 py-3 tabular-nums">
                    <p className="text-[11px] font-medium text-[#6B7280]">
                      Netto förbrukat
                    </p>
                    <p className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                      {formatSek(detail.netCostSek)}
                    </p>
                  </div>
                  <div className="px-4 py-3 tabular-nums">
                    <p className="text-[11px] font-medium text-[#6B7280]">
                      Reserverat
                    </p>
                    <p className="mt-0.5 text-sm font-semibold whitespace-nowrap text-[#111827]">
                      {formatSek(detail.reservedCostSek)}
                    </p>
                  </div>
                  <div className="px-4 py-3 tabular-nums">
                    <p className="text-[11px] font-medium text-[#6B7280]">
                      Kvarvarande
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-semibold whitespace-nowrap ${
                        detail.remainingBudgetSek < 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#134E4A]'
                      }`}
                    >
                      {formatSek(detail.remainingBudgetSek)}
                    </p>
                  </div>
                </div>
              </section>

              {/* KMA Checklist */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] px-4 py-3">
                  <h3 className="text-[13px] font-semibold text-[#111827]">
                    KMA-kontrollpunkter ({detail.kmaApprovedCount}/
                    {detail.kmaTotalCount} godkända)
                  </h3>
                  <div className="inline-flex rounded-[5px] border border-[#CFD5D2] bg-[#F7F8F7] p-0.5">
                    {(['', 'Kvalitet', 'Miljö', 'Arbetsmiljö'] as const).map(
                      (cat) => (
                        <button
                          key={cat || 'all'}
                          type="button"
                          onClick={() => setKmaCategoryFilter(cat)}
                          className={`rounded-[4px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            kmaCategoryFilter === cat
                              ? 'bg-[#134E4A] text-white'
                              : 'text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          {cat || 'Alla'}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[#E8EBE8]">
                  {filteredChecks.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-[#6B7280]">
                      Inga KMA-kontrollpunkter i vald kategori.
                    </p>
                  ) : (
                    filteredChecks.map((check) => (
                      <div
                        key={check.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <KmaCategoryBadge category={check.category} />
                            <span className="text-[13px] font-medium text-[#111827]">
                              {check.title}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                            <span>Ansvarig: {check.responsible}</span>
                            <span className="tabular-nums">
                              {formatShortDateTime(check.updatedAt)}
                            </span>
                            {check.linkedSafetyDoc && (
                              <span className="inline-flex items-center gap-1 font-mono text-[#374151]">
                                <FileText className="h-3 w-3 text-[#9CA3AF]" />
                                {check.linkedSafetyDoc}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="inline-flex shrink-0 items-center rounded-[5px] border border-[#CFD5D2] bg-[#F7F8F7] p-0.5">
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
                                className={`rounded-[4px] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${
                                  active
                                    ? st === 'ÅtgärdKrävs'
                                      ? 'bg-[#FEE2E2] font-semibold text-[#991B1B]'
                                      : st === 'Godkänd'
                                        ? 'bg-[#134E4A] text-white'
                                        : 'bg-white font-semibold text-[#111827] ring-1 ring-[#CFD5D2]'
                                    : 'text-[#4B5563] hover:text-[#111827]'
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

              {/* Projektets plocklistor — Full-width ERP table */}
              <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
                  <h3 className="text-[13px] font-semibold text-[#111827]">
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
                    className="text-xs font-medium text-[#134E4A] hover:underline"
                  >
                    + Ny plocklista
                  </button>
                </div>

                {detail.picklists.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[#6B7280]">
                    Inga plocklistor kopplade till detta projekt ännu.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                        <tr>
                          <th className="px-4 py-2 whitespace-nowrap">Nr</th>
                          <th className="px-4 py-2">Benämning</th>
                          <th className="px-4 py-2 whitespace-nowrap">Status</th>
                          <th className="px-4 py-2 whitespace-nowrap">
                            Kontroll
                          </th>
                          <th className="px-4 py-2 text-right whitespace-nowrap">
                            Vikt
                          </th>
                          <th className="px-4 py-2 text-right whitespace-nowrap">
                            Belopp
                          </th>
                          <th className="w-8 px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8EBE8]">
                        {detail.picklists.map((pl) => (
                          <tr
                            key={pl.id}
                            onClick={() =>
                              onNavigate({
                                page: 'picklists',
                                picklistId: pl.id,
                              })
                            }
                            className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                          >
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <CodeBadge>{pl.picklistNumber}</CodeBadge>
                            </td>
                            <td className="px-4 py-2.5 font-medium text-[#111827]">
                              {pl.title}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <PicklistStatusBadge status={pl.status} />
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <AiReviewStatusBadge status={pl.aiReviewStatus} />
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap text-[#4B5563] tabular-nums">
                              {formatWeight(pl.totalWeightKg)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-medium whitespace-nowrap text-[#111827] tabular-nums">
                              {formatSek(pl.totalCostSek)}
                            </td>
                            <td className="px-2 py-2.5 text-right text-[#9CA3AF]">
                              <ArrowUpRight className="inline h-3.5 w-3.5" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Kopplade transporter + SDB/PPE */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                  <div className="border-b border-[#D9DDD9] px-4 py-3">
                    <h3 className="text-[13px] font-semibold text-[#111827]">
                      Kopplade transporter ({detail.transports.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-[#E8EBE8]">
                    {detail.transports.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-[#6B7280]">
                        Inga transporter bokade för projektet ännu.
                      </p>
                    ) : (
                      detail.transports.map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => onNavigate({ page: 'transports' })}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F7F8F7]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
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
                      ))
                    )}
                  </div>
                </section>

                <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
                  <div className="border-b border-[#D9DDD9] px-4 py-3">
                    <h3 className="text-[13px] font-semibold text-[#111827]">
                      Säkerhetsdatablad (SDB) &amp; Skyddskrav
                    </h3>
                  </div>
                  <div className="divide-y divide-[#E8EBE8]">
                    {safetyArticles.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-[#6B7280]">
                        Inga SDB/PPE-krävande artiklar registrerade.
                      </p>
                    ) : (
                      safetyArticles.slice(0, 5).map((art) => (
                        <div
                          key={art.id}
                          className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <CodeBadge>{art.sku}</CodeBadge>
                              <span className="font-medium text-[#111827]">
                                {art.name}
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                            {art.requiresSafetyDataSheet && (
                              <span className="whitespace-nowrap text-[#374151]">
                                {formatSafetyDataSheetCode(
                                  art.safetyDataSheetCode,
                                )}
                              </span>
                            )}
                            {art.requiresPpe && (
                              <span className="font-semibold whitespace-nowrap text-[#B45309]">
                                PPE
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add KMA Check Modal */}
      <Modal
        open={showAddCheck}
        onClose={() => setShowAddCheck(false)}
        title="Lägg till KMA-kontrollpunkt"
        subtitle={detail ? `${detail.code} — ${detail.name}` : undefined}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAddCheck(false)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="add-kma-check-form"
              disabled={submittingCheck || !newTitle.trim()}
              className="rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Kategori
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as KmaCategory)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
              >
                <option value="Kvalitet">Kvalitet</option>
                <option value="Miljö">Miljö</option>
                <option value="Arbetsmiljö">Arbetsmiljö</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Status
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as KmaCheckStatus)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
              >
                <option value="Pågår">Pågår</option>
                <option value="Godkänd">Godkänd</option>
                <option value="ÅtgärdKrävs">Åtgärd krävs</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Kontrollpunkt / Krav *
            </label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="t.ex. Verifiera BASTA-registrering för tätskikt"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Ansvarig
              </label>
              <input
                type="text"
                value={newResponsible}
                onChange={(e) => setNewResponsible(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Kopplat SDB / Dokument
              </label>
              <input
                type="text"
                value={newSafetyDoc}
                onChange={(e) => setNewSafetyDoc(e.target.value)}
                placeholder="t.ex. SDB-TAT-04.pdf"
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 font-mono text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
