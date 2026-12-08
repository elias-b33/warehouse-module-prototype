import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  PackageX,
  Plug,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ErrorBanner, PageSkeleton } from '../components/ui/StateBlocks'
import {
  AiReviewStatusBadge,
  CodeBadge,
  FindingSeverityBadge,
  KmaStatusBadge,
  PicklistStatusBadge,
  ShelfBadge,
} from '../components/ui/StatusBadge'
import { api } from '../lib/api'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatSek,
  formatWeight,
  getErrorMessage,
} from '../lib/format'
import type { DashboardDto } from '../types/api'
import type { NavigationIntent } from '../types/navigation'

interface DashboardViewProps {
  onNavigate: (intent: NavigationIntent) => void
  refreshSignal: number
  onDashboardLoaded?: (data: DashboardDto) => void
}

export function DashboardView({
  onNavigate,
  refreshSignal,
  onDashboardLoaded,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await api.getDashboard()
      setData(result)
      onDashboardLoaded?.(result)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [onDashboardLoaded])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard, refreshSignal])

  if (loading && !data) {
    return <PageSkeleton />
  }

  if (error && !data) {
    return (
      <ErrorBanner
        title="Översikten kunde inte laddas"
        message={error}
        onRetry={() => void loadDashboard()}
      />
    )
  }

  if (!data) return null

  const { kpis, aiSavings, lowStockAlerts, projectBudgets, recentActivity, recentPicklists } =
    data

  const netSpentTotal = Math.max(0, kpis.totalSpentSek - kpis.totalReturnedSek)

  return (
    <div className="space-y-6">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera alla nyckeltal"
          message={error}
          onRetry={() => void loadDashboard()}
        />
      )}

      {/* KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'projects' })}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-all hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Aktiva projekt
            </span>
            <Building2 className="h-4 w-4 text-slate-400 group-hover:text-slate-700" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.activeProjects}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Budget {formatSek(kpis.totalBudgetSek)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ page: 'picklists' })}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-all hover:border-amber-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Öppna plocklistor
            </span>
            <ClipboardList className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.openPicklists}
          </p>
          <p className="mt-1 text-xs text-amber-700">
            {kpis.picklistsAwaitingAiReview > 0
              ? `${kpis.picklistsAwaitingAiReview} väntar på AI-granskning`
              : 'Alla öppna har granskats'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ page: 'picklists' })}
          className={`group rounded-xl border p-4 text-left shadow-2xs transition-all hover:shadow-sm ${
            kpis.openCriticalFindings > 0
              ? 'border-red-200 bg-red-50/50 hover:border-red-300'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Kritiska AI-avvikelser
            </span>
            <AlertOctagon
              className={`h-4 w-4 ${
                kpis.openCriticalFindings > 0
                  ? 'text-red-600'
                  : 'text-emerald-600'
              }`}
            />
          </div>
          <p
            className={`mt-2.5 text-2xl font-bold tabular-nums ${
              kpis.openCriticalFindings > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {kpis.openCriticalFindings}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {kpis.openCriticalFindings > 0
              ? 'Kräver åtgärd före godkännande'
              : 'Inga blockerande fynd'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ page: 'inventory', lowStockOnly: true })}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-all hover:border-amber-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Lågt lagersaldo
            </span>
            <PackageX
              className={`h-4 w-4 ${
                kpis.lowStockArticleCount > 0
                  ? 'text-amber-600'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.lowStockArticleCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Artiklar under beställningspunkt
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ page: 'transports' })}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-all hover:border-blue-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Aktiva transporter
            </span>
            <Truck className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.plannedTransports}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Planerade eller på väg till site
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ page: 'integrations' })}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-all hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Outbox &amp; Synk
            </span>
            <Plug
              className={`h-4 w-4 ${
                kpis.failedSyncJobs > 0 ? 'text-red-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.failedSyncJobs > 0
              ? `${kpis.failedSyncJobs} fel`
              : `${kpis.pendingSyncJobs} kö`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.failedSyncJobs > 0
              ? 'Klicka för att granska & köra om'
              : 'Fortnox, KMA & Transport synkat'}
          </p>
        </button>
      </section>

      {/* AI Impact Banner */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 text-white shadow-sm">
        <div className="grid gap-6 p-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/30">
              <Sparkles className="h-3.5 w-3.5" />
              Hybrid AI-granskning i drift
            </div>
            <h2 className="mt-3 text-xl font-bold tracking-tight text-white">
              Stoppade felleveranser och KMA-avvikelser före utlastning
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              Varje plocklista kontrolleras automatiskt mot tillbehörsregler,
              rör- och skivdimensioner, projektets miljöklassning, säkerhetsdatablad
              och budget.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'picklists' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
              >
                Öppna Plocklistor &amp; AI
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'economy' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 ring-1 ring-slate-700 transition-colors hover:bg-slate-700"
              >
                Visa projektbudgetar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <div className="rounded-xl bg-slate-800/90 p-4 ring-1 ring-slate-700/80">
              <p className="text-[11px] font-medium text-slate-400">
                Förhindrad felkostnad
              </p>
              <p className="mt-2 text-xl font-bold text-amber-400 tabular-nums">
                {formatSek(aiSavings.estimatedPreventedErrorsSek)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Uppskattad besparing
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/90 p-4 ring-1 ring-slate-700/80">
              <p className="text-[11px] font-medium text-slate-400">
                Kritiska fel stoppade
              </p>
              <p className="mt-2 text-xl font-bold text-white tabular-nums">
                {aiSavings.criticalIssuesPrevented} st
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Av {aiSavings.totalFindingsDetected} fynd totalt
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/90 p-4 ring-1 ring-slate-700/80">
              <p className="text-[11px] font-medium text-slate-400">
                1-klicksåtgärdade
              </p>
              <p className="mt-2 text-xl font-bold text-emerald-400 tabular-nums">
                {aiSavings.findingsApplied} st
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {aiSavings.findingsDismissed} motiverat avvisade
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/90 p-4 ring-1 ring-slate-700/80">
              <p className="text-[11px] font-medium text-slate-400">
                Sparad arbetstid
              </p>
              <p className="mt-2 text-xl font-bold text-white tabular-nums">
                {formatNumber(aiSavings.estimatedSavedHours, 1)} h
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {aiSavings.totalReviewsRun} körda granskningar
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-column Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Recent Picklists + Project Budgets */}
        <div className="space-y-6 xl:col-span-8">
          {/* Active Picklists */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Aktuella plocklistor
                </h3>
                <p className="text-xs text-slate-500">
                  Klicka på en plocklista för AI-granskning, plockläge eller retur
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'picklists' })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
              >
                Visa alla
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {recentPicklists.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-slate-500">
                  Inga plocklistor registrerade ännu.
                </p>
              ) : (
                recentPicklists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() =>
                      onNavigate({ page: 'picklists', picklistId: pl.id })
                    }
                    className="flex w-full flex-col gap-2.5 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CodeBadge>{pl.picklistNumber}</CodeBadge>
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {pl.title}
                        </span>
                        {pl.criticalFindingsCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                            <AlertOctagon className="h-3 w-3" />
                            {pl.criticalFindingsCount} kritisk
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {pl.projectCode} · {pl.projectName}
                        </span>
                        <span>Behov: {formatDate(pl.neededByDate)}</span>
                        <span>{pl.itemCount} rader</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                      <AiReviewStatusBadge status={pl.aiReviewStatus} />
                      <PicklistStatusBadge status={pl.status} />
                      <div className="ml-2 text-right tabular-nums">
                        <p className="text-xs font-semibold text-slate-900">
                          {formatSek(pl.totalCostSek)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatWeight(pl.totalWeightKg)}
                        </p>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* Project Budget & KMA Status */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Projektbudget &amp; KMA-efterlevnad
                </h3>
                <p className="text-xs text-slate-500">
                  Nettokostnad {formatSek(netSpentTotal)} · Reserverat{' '}
                  {formatSek(kpis.totalReservedSek)} · Returer{' '}
                  {formatSek(kpis.totalReturnedSek)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'economy' })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800"
              >
                Ekonomivy
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 p-5">
              {projectBudgets.map((pb) => {
                const spentPct =
                  pb.budgetSek > 0
                    ? Math.min(100, (Math.max(0, pb.netCostSek) / pb.budgetSek) * 100)
                    : 0
                const reservedPct =
                  pb.budgetSek > 0
                    ? Math.min(
                        100 - spentPct,
                        (Math.max(0, pb.reservedSek) / pb.budgetSek) * 100,
                      )
                    : 0
                const over = pb.utilizationPercent > 100

                return (
                  <div
                    key={pb.projectId}
                    className="py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            page: 'projects',
                            projectId: pb.projectId,
                          })
                        }
                        className="flex items-center gap-2 text-left hover:text-amber-700"
                      >
                        <CodeBadge>{pb.code}</CodeBadge>
                        <span className="text-sm font-semibold text-slate-900">
                          {pb.name}
                        </span>
                      </button>
                      <div className="flex items-center gap-2">
                        <KmaStatusBadge status={pb.kmaStatus} />
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            over
                              ? 'text-red-600'
                              : pb.utilizationPercent >= 85
                                ? 'text-amber-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {formatPercent(pb.utilizationPercent)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="flex h-full w-full">
                        <div
                          className={`h-full ${
                            over ? 'bg-red-600' : 'bg-slate-800'
                          }`}
                          style={{ width: `${spentPct}%` }}
                          title={`Netto förbrukat: ${formatSek(pb.netCostSek)}`}
                        />
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${reservedPct}%` }}
                          title={`Reserverat: ${formatSek(pb.reservedSek)}`}
                        />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-slate-800" />
                          Netto: <strong className="text-slate-800">{formatSek(pb.netCostSek)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-amber-400" />
                          Reserverat: <strong className="text-slate-800">{formatSek(pb.reservedSek)}</strong>
                        </span>
                        {pb.returnedSek > 0 && (
                          <span className="text-emerald-700">
                            Krediterade returer: -{formatSek(pb.returnedSek)}
                          </span>
                        )}
                      </div>
                      <span>
                        Budget: <strong className="text-slate-800">{formatSek(pb.budgetSek)}</strong>
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Low Stock + Recent Activity */}
        <div className="space-y-6 xl:col-span-4">
          {/* Low Stock Alerts */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Lagersaldovarningar
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate({ page: 'inventory', lowStockOnly: true })
                }
                className="text-xs font-semibold text-amber-700 hover:text-amber-800"
              >
                Fyll på lager
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {lowStockAlerts.length === 0 ? (
                <div className="flex items-center gap-2.5 px-5 py-6 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Alla artiklar ligger över miniminivå.
                </div>
              ) : (
                lowStockAlerts.map((item) => (
                  <div key={item.articleId} className="px-5 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {item.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <CodeBadge>{item.sku}</CodeBadge>
                          <ShelfBadge location={item.shelfLocation} />
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-sm font-bold text-red-600">
                          {formatNumber(item.availableQuantity)} {item.unit}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Min: {formatNumber(item.minStockLevel)} {item.unit}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Activity Feed */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Senaste händelser
                </h3>
              </div>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>

            <div className="divide-y divide-slate-100">
              {recentActivity.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-slate-500">
                  Ingen aktivitet loggad ännu.
                </p>
              ) : (
                recentActivity.slice(0, 8).map((act) => (
                  <div key={act.id} className="px-5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        {act.title}
                      </p>
                      {act.severity && (
                        <FindingSeverityBadge severity={act.severity} />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {act.description}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      {act.referenceId && (
                        <CodeBadge className="text-[10px]">
                          {act.referenceId}
                        </CodeBadge>
                      )}
                      <span>{act.actor}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(act.timestamp)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
