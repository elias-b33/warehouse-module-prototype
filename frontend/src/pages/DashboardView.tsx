import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Package,
  Plug,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { InfoTip } from '../components/ui/InfoTip'
import { ErrorBanner, PageSkeleton } from '../components/ui/StateBlocks'
import {
  CodeBadge,
  KmaStatusBadge,
  PicklistStatusBadge,
  ShelfBadge,
} from '../components/ui/StatusBadge'
import { api } from '../lib/api'
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatSek,
  formatShortDateTime,
  formatWeight,
  getErrorMessage,
  humanizeSwedishText,
  pluralizeSv,
} from '../lib/format'
import { GLOSSARY } from '../lib/glossary'
import type { DashboardDto } from '../types/api'
import type { NavigationIntent } from '../types/navigation'

interface DashboardViewProps {
  onNavigate: (intent: NavigationIntent) => void
  refreshSignal: number
  onDashboardLoaded?: (data: DashboardDto) => void
}

type TodoSeverity = 'critical' | 'warning' | 'info'

interface TodoItem {
  id: string
  severity: TodoSeverity
  icon: ReactNode
  title: string
  detail: string
  actionLabel: string
  intent: NavigationIntent
}

const SEVERITY_ORDER: Record<TodoSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
}

const SEVERITY_STYLES: Record<TodoSeverity, { bar: string; label: string; text: string }> = {
  critical: { bar: 'bg-[#B91C1C]', label: 'Brådskande', text: 'text-[#991B1B]' },
  warning: { bar: 'bg-[#B45309]', label: 'Bör göras', text: 'text-[#92400E]' },
  info: { bar: 'bg-[#134E4A]', label: 'Nästa steg', text: 'text-[#134E4A]' },
}

/** Turn the dashboard data into a short, prioritised list of things a person should do next. */
function buildTodos(data: DashboardDto): TodoItem[] {
  const todos: TodoItem[] = []

  for (const pl of data.recentPicklists) {
    if (pl.status === 'Levererad' || pl.status === 'Skickad') continue

    if (pl.criticalFindingsCount > 0) {
      todos.push({
        id: `pl-critical-${pl.id}`,
        severity: 'critical',
        icon: <AlertOctagon className="h-4 w-4 text-[#B91C1C]" />,
        title: `${pl.picklistNumber} har ${pluralizeSv(pl.criticalFindingsCount, 'kritisk avvikelse', 'kritiska avvikelser')}`,
        detail: `${pl.title} · ${pl.projectName}. Måste åtgärdas innan listan kan godkännas.`,
        actionLabel: 'Åtgärda',
        intent: { page: 'picklists', picklistId: pl.id },
      })
    } else if (pl.status === 'Utkast' && pl.aiReviewStatus === 'EjGranskad') {
      todos.push({
        id: `pl-review-${pl.id}`,
        severity: 'warning',
        icon: <ClipboardCheck className="h-4 w-4 text-[#B45309]" />,
        title: `${pl.picklistNumber} är inte kontrollerad`,
        detail: `${pl.title} · behövs ${formatDate(pl.neededByDate)}. Kör kontrollen och godkänn listan.`,
        actionLabel: 'Kontrollera',
        intent: { page: 'picklists', picklistId: pl.id },
      })
    } else if (pl.status === 'Utkast' || pl.status === 'AiGranskad') {
      todos.push({
        id: `pl-approve-${pl.id}`,
        severity: 'info',
        icon: <ClipboardCheck className="h-4 w-4 text-[#134E4A]" />,
        title: `${pl.picklistNumber} väntar på godkännande`,
        detail: `${pl.title} · behövs ${formatDate(pl.neededByDate)}.`,
        actionLabel: 'Öppna',
        intent: { page: 'picklists', picklistId: pl.id },
      })
    } else if (pl.status === 'Packad') {
      todos.push({
        id: `pl-ship-${pl.id}`,
        severity: 'info',
        icon: <Truck className="h-4 w-4 text-[#134E4A]" />,
        title: `${pl.picklistNumber} är packad och klar att skickas`,
        detail: `${pl.title} · ${formatWeight(pl.totalWeightKg)}. Boka transport till arbetsplatsen.`,
        actionLabel: 'Boka transport',
        intent: { page: 'transports', bookTransportPicklistId: pl.id },
      })
    }
  }

  for (const pb of data.projectBudgets) {
    if (pb.kmaStatus === 'ÅtgärdKrävs') {
      todos.push({
        id: `kma-${pb.projectId}`,
        severity: 'critical',
        icon: <AlertTriangle className="h-4 w-4 text-[#B91C1C]" />,
        title: `KMA-åtgärd krävs i ${pb.code}`,
        detail: `${pb.name}. En eller flera kontrollpunkter uppfyller inte kraven.`,
        actionLabel: 'Visa kontroller',
        intent: { page: 'projects', projectId: pb.projectId },
      })
    }
    if (pb.utilizationPercent > 100) {
      todos.push({
        id: `budget-${pb.projectId}`,
        severity: 'warning',
        icon: <AlertTriangle className="h-4 w-4 text-[#B45309]" />,
        title: `${pb.code} är över materialbudget`,
        detail: `${formatPercent(pb.utilizationPercent)} av ${formatSek(pb.budgetSek)} använt eller reserverat.`,
        actionLabel: 'Visa ekonomi',
        intent: { page: 'economy' },
      })
    }
  }

  if (data.kpis.failedSyncJobs > 0) {
    todos.push({
      id: 'sync-failed',
      severity: 'critical',
      icon: <Plug className="h-4 w-4 text-[#B91C1C]" />,
      title: `${pluralizeSv(data.kpis.failedSyncJobs, 'överföring', 'överföringar')} till andra system misslyckades`,
      detail: 'T.ex. bokföring i Fortnox. Uppgifterna finns kvar och kan skickas igen.',
      actionLabel: 'Visa och försök igen',
      intent: { page: 'integrations' },
    })
  }

  if (data.kpis.lowStockArticleCount > 0) {
    todos.push({
      id: 'low-stock',
      severity: 'warning',
      icon: <Package className="h-4 w-4 text-[#B45309]" />,
      title: `${pluralizeSv(data.kpis.lowStockArticleCount, 'artikel', 'artiklar')} behöver beställas`,
      detail: 'Ledigt saldo är nere på eller under beställningspunkten.',
      actionLabel: 'Visa artiklar',
      intent: { page: 'inventory', lowStockOnly: true },
    })
  }

  return todos.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
}

/** Map an activity reference (PL-…, PRJ-…, TR-…) to the page that shows it. */
function referenceIntent(
  referenceId: string | null,
  data: DashboardDto,
): NavigationIntent | null {
  if (!referenceId) return null
  const pl = data.recentPicklists.find((p) => p.picklistNumber === referenceId)
  if (pl) return { page: 'picklists', picklistId: pl.id }
  const prj = data.projectBudgets.find((p) => p.code === referenceId)
  if (prj) return { page: 'projects', projectId: prj.projectId }
  if (referenceId.startsWith('TR-')) return { page: 'transports' }
  return null
}

export function DashboardView({
  onNavigate,
  refreshSignal,
  onDashboardLoaded,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardDto | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const requestKey = `${refreshSignal}|${reloadToken}`
  const [loadState, setLoadState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  })

  useEffect(() => {
    let cancelled = false
    api
      .getDashboard()
      .then((result) => {
        if (cancelled) return
        setData(result)
        setLoadState({ key: requestKey, error: null })
        onDashboardLoaded?.(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadState({ key: requestKey, error: getErrorMessage(err) })
      })
    return () => {
      cancelled = true
    }
  }, [requestKey, onDashboardLoaded])

  const retry = useCallback(() => setReloadToken((t) => t + 1), [])
  const error = loadState.key === requestKey ? loadState.error : null

  const todos = useMemo(() => (data ? buildTodos(data) : []), [data])

  if (!data && !error) {
    return <PageSkeleton />
  }

  if (!data) {
    return (
      <ErrorBanner
        title="Översikten kunde inte laddas"
        message={error ?? ''}
        onRetry={retry}
      />
    )
  }

  const {
    kpis,
    lowStockAlerts,
    projectBudgets,
    recentActivity,
    recentPicklists,
  } = data

  const netCostTotal = projectBudgets.reduce((sum, p) => sum + p.netCostSek, 0)
  const netPct = kpis.totalBudgetSek > 0 ? (netCostTotal / kpis.totalBudgetSek) * 100 : 0
  const criticalTodos = todos.filter((t) => t.severity === 'critical').length

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera översikten – du ser senast hämtade siffror"
          message={error}
          onRetry={retry}
        />
      )}

      {/* What needs doing */}
      <section
        aria-labelledby="todo-heading"
        className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D9DDD9] px-4 py-3">
          <h2 id="todo-heading" className="text-[14px] font-semibold text-[#111827]">
            Att göra nu
          </h2>
          <p className="text-xs text-[#4B5563]">
            {todos.length === 0
              ? 'Allt är i ordning'
              : `${pluralizeSv(todos.length, 'sak', 'saker')} att ta hand om${
                  criticalTodos > 0 ? `, varav ${criticalTodos} brådskande` : ''
                }`}
          </p>
        </div>
        {todos.length === 0 ? (
          <div className="flex items-center gap-2.5 px-4 py-5 text-[13px] text-[#374151]">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A]" />
            Inget kräver åtgärd just nu. Nya plocklistor, avvikelser och lagerbrister
            dyker upp här.
          </div>
        ) : (
          <ul className="divide-y divide-[#E8EBE8]">
            {todos.slice(0, 6).map((todo, index) => {
              const style = SEVERITY_STYLES[todo.severity]
              // Only the single most important item gets the filled "do this first" button.
              const isFirst = index === 0
              return (
                <li key={todo.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pr-4 pl-5">
                  <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${style.bar}`} />
                  <span className="mt-0.5 shrink-0 self-start">{todo.icon}</span>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-[13px] font-semibold text-[#111827]">
                      <span className={`mr-2 text-[11px] font-semibold tracking-wide uppercase ${style.text}`}>
                        {style.label}
                      </span>
                      {todo.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4B5563]">{todo.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(todo.intent)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[5px] px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isFirst
                        ? 'bg-[#134E4A] text-white hover:bg-[#0F3F3C]'
                        : 'border border-[#CFD5D2] bg-white text-[#134E4A] hover:bg-[#F3F4F2]'
                    }`}
                  >
                    {todo.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </li>
              )
            })}
            {todos.length > 6 && (
              <li className="px-5 py-2.5 text-xs text-[#4B5563]">
                + {todos.length - 6} till – se respektive sida.
              </li>
            )}
          </ul>
        )}
      </section>

      {/* Key figures */}
      <section aria-label="Nyckeltal" className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-1 gap-px bg-[#E5E7E5] sm:grid-cols-2 lg:grid-cols-4 [&>*]:bg-white">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'picklists' })}
            className="px-5 py-4 text-left transition-colors hover:!bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
              Pågående plocklistor
            </p>
            <p className="mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {kpis.openPicklists}
            </p>
            <p className="mt-1.5 text-xs text-[#4B5563]">
              {kpis.openCriticalFindings > 0 ? (
                <span className="font-medium text-[#B91C1C]">
                  {pluralizeSv(kpis.openCriticalFindings, 'kritisk avvikelse', 'kritiska avvikelser')}
                </span>
              ) : (
                'Inga kritiska avvikelser'
              )}
              {' · '}
              {kpis.picklistsAwaitingAiReview > 0
                ? `${kpis.picklistsAwaitingAiReview} ej kontrollerad${kpis.picklistsAwaitingAiReview === 1 ? '' : 'e'}`
                : 'alla kontrollerade'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'inventory', lowStockOnly: true })}
            className="px-5 py-4 text-left transition-colors hover:!bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
              Lågt lagersaldo
            </p>
            <p
              className={`mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap tabular-nums ${
                kpis.lowStockArticleCount > 0 ? 'text-[#B91C1C]' : 'text-[#111827]'
              }`}
            >
              {kpis.lowStockArticleCount}
            </p>
            <p className="mt-1.5 text-xs text-[#4B5563]">
              {kpis.lowStockArticleCount === 1 ? 'artikel' : 'artiklar'} under
              beställningspunkt
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'transports' })}
            className="px-5 py-4 text-left transition-colors hover:!bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
              Transporter ej levererade
            </p>
            <p className="mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {kpis.plannedTransports}
            </p>
            <p className="mt-1.5 text-xs text-[#4B5563]">Bokade eller på väg</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'economy' })}
            className="px-5 py-4 text-left transition-colors hover:!bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
              Materialkostnad (netto)
            </p>
            <p className="mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {formatSek(netCostTotal)}
            </p>
            <p className="mt-1.5 text-xs text-[#4B5563] tabular-nums">
              {formatPercent(netPct)} av {formatSek(kpis.totalBudgetSek)} ·{' '}
              {formatSek(kpis.totalReservedSek)} reserverat
            </p>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="min-w-0 space-y-5 xl:col-span-8">
          {/* Picklists */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Senaste plocklistor
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'picklists' })}
                className="inline-flex h-8 items-center gap-1 rounded-[5px] px-2 text-xs font-medium text-[#134E4A] hover:bg-[#F3F4F2]"
              >
                Alla plocklistor
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {recentPicklists.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#4B5563]">
                Inga plocklistor ännu. Skapa en med knappen ”Ny plocklista”.
              </p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5">Plocklista</th>
                      <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Status</th>
                      <th scope="col" className="hidden px-3 py-2.5 whitespace-nowrap sm:table-cell">Kontroll</th>
                      <th scope="col" className="hidden px-3 py-2.5 text-right whitespace-nowrap md:table-cell">Vikt</th>
                      <th scope="col" className="hidden px-3 py-2.5 text-right whitespace-nowrap sm:table-cell">Belopp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBE8]">
                    {recentPicklists.map((pl) => {
                      const open = () => onNavigate({ page: 'picklists', picklistId: pl.id })
                      return (
                        <tr
                          key={pl.id}
                          onClick={open}
                          className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                        >
                          <td className="min-w-0 px-3 py-2.5 align-top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                open()
                              }}
                              className="text-left"
                            >
                              <span className="flex flex-wrap items-baseline gap-x-2">
                                <CodeBadge>{pl.picklistNumber}</CodeBadge>
                                <span className="text-[11px] text-[#4B5563] tabular-nums">
                                  behövs {formatDate(pl.neededByDate)}
                                </span>
                              </span>
                              <span className="mt-0.5 block font-medium text-[#111827] hover:underline">
                                {pl.title}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-[#4B5563]">
                                {pl.projectName}
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-2.5 align-top whitespace-nowrap">
                            <PicklistStatusBadge status={pl.status} />
                          </td>
                          <td className="hidden px-3 py-2.5 align-top whitespace-nowrap sm:table-cell">
                            {pl.criticalFindingsCount > 0 ? (
                              <span className="font-medium text-[#B91C1C] tabular-nums">
                                {pluralizeSv(pl.criticalFindingsCount, 'kritisk avvikelse', 'kritiska avvikelser')}
                              </span>
                            ) : pl.openFindingsCount > 0 ? (
                              <span className="font-medium text-[#B45309] tabular-nums">
                                {pluralizeSv(pl.openFindingsCount, 'avvikelse', 'avvikelser')}
                              </span>
                            ) : pl.aiReviewStatus === 'Godkänd' ? (
                              <span className="inline-flex items-center gap-1 text-[#166534]">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Godkänd
                              </span>
                            ) : (
                              <span className="text-[#4B5563]">Ej kontrollerad</span>
                            )}
                          </td>
                          <td className="hidden px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums md:table-cell">
                            {formatWeight(pl.totalWeightKg)}
                          </td>
                          <td className="hidden px-3 py-2.5 text-right align-top font-medium whitespace-nowrap text-[#111827] tabular-nums sm:table-cell">
                            {formatSek(pl.totalCostSek)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Project budgets */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#111827]">
                Projekt: budget och KMA
                <InfoTip label="Hur räknas budgetutnyttjandet?" align="right">
                  Använt = förbrukat (netto) plus reserverat, i procent av
                  projektets materialbudget. {GLOSSARY.netto}
                </InfoTip>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'economy' })}
                className="inline-flex h-8 items-center gap-1 rounded-[5px] px-2 text-xs font-medium text-[#134E4A] hover:bg-[#F3F4F2]"
              >
                Ekonomi
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="relative overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">Projekt</th>
                    <th scope="col" className="px-3 py-2.5 whitespace-nowrap">KMA</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right whitespace-nowrap sm:table-cell">Netto</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right whitespace-nowrap lg:table-cell">Reserverat</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right whitespace-nowrap md:table-cell">Budget</th>
                    <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">Använt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EBE8]">
                  {projectBudgets.map((pb) => {
                    const over = pb.utilizationPercent > 100
                    const near = pb.utilizationPercent >= 85
                    const fillWidth = Math.min(100, Math.max(0, pb.utilizationPercent))
                    const open = () => onNavigate({ page: 'projects', projectId: pb.projectId })
                    return (
                      <tr
                        key={pb.projectId}
                        onClick={open}
                        className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                      >
                        <td className="min-w-0 px-3 py-2.5 align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              open()
                            }}
                            className="text-left"
                          >
                            <CodeBadge>{pb.code}</CodeBadge>
                            <span className="mt-0.5 block font-medium text-[#111827] hover:underline">
                              {pb.name}
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                          <KmaStatusBadge status={pb.kmaStatus} />
                        </td>
                        <td className="hidden px-3 py-2.5 text-right align-top font-medium whitespace-nowrap text-[#111827] tabular-nums sm:table-cell">
                          {formatSek(pb.netCostSek)}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums lg:table-cell">
                          {formatSek(pb.reservedSek)}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums md:table-cell">
                          {formatSek(pb.budgetSek)}
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap tabular-nums">
                          <div className="flex items-center justify-end gap-2">
                            <div
                              className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[#E5E8E5] sm:block"
                              aria-hidden="true"
                            >
                              <div
                                className={`h-full ${
                                  over ? 'bg-[#B91C1C]' : near ? 'bg-[#B45309]' : 'bg-[#134E4A]'
                                }`}
                                style={{ width: `${fillWidth}%` }}
                              />
                            </div>
                            <span
                              className={`w-12 text-right text-[12px] font-medium ${
                                over ? 'text-[#B91C1C]' : near ? 'text-[#B45309]' : 'text-[#374151]'
                              }`}
                            >
                              {formatPercent(pb.utilizationPercent)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-5 xl:col-span-4">
          {/* Low stock */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#111827]">
                Lågt lagersaldo
                <InfoTip label="Vad är beställningspunkt?" align="right">
                  {GLOSSARY.bestallningspunkt}
                </InfoTip>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'inventory', lowStockOnly: true })}
                className="inline-flex h-8 items-center gap-1 rounded-[5px] px-2 text-xs font-medium text-[#134E4A] hover:bg-[#F3F4F2]"
              >
                Visa i lagret
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {lowStockAlerts.length === 0 ? (
              <p className="flex items-center gap-2 px-4 py-5 text-xs text-[#374151]">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                Alla artiklar har tillräckligt saldo.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8EBE8]">
                {lowStockAlerts.map((item) => (
                  <li key={item.articleId}>
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'inventory', lowStockOnly: true })}
                      className="flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left text-xs transition-colors hover:bg-[#F7F8F7]"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium text-[#111827]">{item.name}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-[#4B5563]">
                          <span className="font-mono">{item.sku}</span>
                          <span>
                            Hylla <ShelfBadge location={item.shelfLocation} />
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-right whitespace-nowrap tabular-nums">
                        <span className="block font-semibold text-[#B91C1C]">
                          {formatNumber(item.availableQuantity)} {item.unit} ledigt
                        </span>
                        <span className="block text-[11px] text-[#4B5563]">
                          min {formatNumber(item.minStockLevel)} {item.unit}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Activity */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Senaste händelser
              </h2>
            </div>

            {recentActivity.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#4B5563]">
                Inga händelser ännu.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8EBE8]">
                {recentActivity.slice(0, 6).map((act) => {
                  const target = referenceIntent(act.referenceId, data)
                  const failed = act.severity === 'Kritisk'
                  const body = (
                    <>
                      <span className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-xs font-medium ${failed ? 'text-[#991B1B]' : 'text-[#111827]'}`}
                        >
                          {failed && (
                            <AlertOctagon
                              aria-label="Misslyckad:"
                              className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-[#B91C1C]"
                            />
                          )}
                          {humanizeSwedishText(act.title)}
                        </span>
                        <span className="shrink-0 text-[11px] whitespace-nowrap text-[#4B5563] tabular-nums">
                          {formatShortDateTime(act.timestamp)}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-snug text-[#4B5563]">
                        {humanizeSwedishText(act.description)}
                      </span>
                      <span className="mt-1 flex items-center gap-2 text-[11px] text-[#4B5563]">
                        {act.referenceId && (
                          <span className={`font-mono ${target ? 'text-[#134E4A] underline-offset-2 group-hover:underline' : 'text-[#374151]'}`}>
                            {act.referenceId}
                          </span>
                        )}
                        <span>{act.actor}</span>
                      </span>
                    </>
                  )
                  return (
                    <li key={act.id}>
                      {target ? (
                        <button
                          type="button"
                          onClick={() => onNavigate(target)}
                          className="group block w-full px-4 py-2.5 text-left transition-colors hover:bg-[#F7F8F7]"
                        >
                          {body}
                        </button>
                      ) : (
                        <div className="px-4 py-2.5">{body}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
