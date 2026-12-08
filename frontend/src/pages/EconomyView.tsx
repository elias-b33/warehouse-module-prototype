import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  RefreshCw,
  Send,
  TrendingDown,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import {
  CodeBadge,
  KmaStatusBadge,
  ProjectStatusBadge,
  StockMovementBadge,
} from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  formatDateTime,
  formatNumber,
  formatPercent,
  formatSek,
  getErrorMessage,
} from '../lib/format'
import type { EconomySummaryDto, ProjectListItemDto } from '../types/api'

interface EconomyViewProps {
  refreshSignal: number
  onDataMutated: () => void
}

export function EconomyView({
  refreshSignal,
  onDataMutated,
}: EconomyViewProps) {
  const toast = useToast()

  const [summary, setSummary] = useState<EconomySummaryDto | null>(null)
  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [projectFilter, setProjectFilter] = useState<number | ''>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [exportingCsv, setExportingCsv] = useState(false)
  const [syncingProjectId, setSyncingProjectId] = useState<number | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [econ, projList] = await Promise.all([
        api.getEconomySummary(
          projectFilter === '' ? undefined : { projectId: projectFilter },
        ),
        api.getProjects(),
      ])
      setSummary(econ)
      setProjects(projList)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [projectFilter])

  useEffect(() => {
    void loadData()
  }, [loadData, refreshSignal])

  const handleExportCsv = async () => {
    setExportingCsv(true)
    try {
      const blob = await api.exportEconomyCsv(
        projectFilter === '' ? undefined : { projectId: projectFilter },
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download =
        projectFilter === ''
          ? 'byggkma-ekonomi.csv'
          : `byggkma-ekonomi-projekt-${projectFilter}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.success(
        'CSV-rapport exporterad',
        'Semikolonseparerad fil med UTF-8 BOM redo för svensk Excel.',
      )
    } catch (err) {
      toast.error('CSV-export misslyckades', getErrorMessage(err))
    } finally {
      setExportingCsv(false)
    }
  }

  const handleSyncFortnox = async (projectId: number, projectCode: string) => {
    setSyncingProjectId(projectId)
    try {
      const log = await api.syncProjectEconomy(projectId)
      if (log.status === 'Synkad') {
        toast.success(
          `${projectCode} synkad till Fortnox Ekonomi`,
          log.responseMessage ?? `Referens: ${log.referenceId}`,
        )
      } else {
        toast.warning(
          `Fortnox-synk för ${projectCode}: ${log.status}`,
          log.responseMessage ?? 'Kontrollera Outbox under Integrationer.',
        )
      }
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Fortnox-synk misslyckades', getErrorMessage(err))
    } finally {
      setSyncingProjectId(null)
    }
  }

  if (loading && !summary) {
    return <PageSkeleton />
  }

  if (error && !summary) {
    return (
      <ErrorBanner
        title="Ekonomiöversikt kunde inte hämtas"
        message={error}
        onRetry={() => void loadData()}
      />
    )
  }

  if (!summary) return null

  const { totals, projects: econProjects, costByCategory, recentTransactions } =
    summary

  const firstSyncTarget = econProjects[0] ?? null

  return (
    <div className="space-y-6">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera ekonomidata"
          message={error}
          onRetry={() => void loadData()}
        />
      )}

      {/* Top Action & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-semibold text-slate-600">
            Filtrera projekt:
          </label>
          <select
            value={projectFilter}
            onChange={(e) =>
              setProjectFilter(e.target.value ? Number(e.target.value) : '')
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
          >
            <option value="">Alla projekt ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-slate-600" />
            {exportingCsv ? 'Exporterar…' : 'Exportera CSV'}
          </button>

          {firstSyncTarget && (
            <button
              type="button"
              disabled={syncingProjectId !== null}
              onClick={() =>
                void handleSyncFortnox(
                  firstSyncTarget.projectId,
                  firstSyncTarget.code,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              {syncingProjectId !== null ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Synka till Fortnox
              {projectFilter !== '' ? ` (${firstSyncTarget.code})` : ''}
            </button>
          )}
        </div>
      </div>

      {/* Executive KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total materialbudget</span>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatSek(totals.totalBudgetSek)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Nyttjandegrad: {formatPercent(totals.overallUtilizationPercent)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Nettokostnad (uttag − returer)</span>
            <BarChart3 className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatSek(totals.netCostSek)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Brutto {formatSek(totals.totalSpentSek)} · Returer{' '}
            <span className="font-semibold text-emerald-700">
              -{formatSek(totals.totalReturnedSek)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Reserverat på plocklistor</span>
            <TrendingDown className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {formatSek(totals.totalReservedSek)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Godkända / packade före utlastning
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Kvarvarande budget</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              totals.remainingBudgetSek < 0
                ? 'text-red-600'
                : 'text-emerald-700'
            }`}
          >
            {formatSek(totals.remainingBudgetSek)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Efter nettouttag &amp; aktiva reservationer
          </p>
        </div>
      </section>

      {/* Project Budgets Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Projektbudgetar &amp; Fortnox-synkronisering
          </h2>
          <p className="text-xs text-slate-500">
            Stapeldiagram visar nettoförbrukat (mörk) + reserverat (amber) mot
            total projektbudget
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {econProjects.map((p) => {
            const netPct =
              p.budgetSek > 0
                ? Math.min(100, (Math.max(0, p.netCostSek) / p.budgetSek) * 100)
                : 0
            const reservedPct =
              p.budgetSek > 0
                ? Math.min(
                    100 - netPct,
                    (Math.max(0, p.reservedSek) / p.budgetSek) * 100,
                  )
                : 0

            return (
              <div key={p.projectId} className="p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CodeBadge>{p.code}</CodeBadge>
                      <h3 className="text-sm font-bold text-slate-900">
                        {p.name}
                      </h3>
                      <ProjectStatusBadge status={p.status} />
                      <KmaStatusBadge status={p.kmaStatus} />
                      {p.isOverBudget && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          <AlertTriangle className="h-3 w-3" />
                          Över budget
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Beställare: {p.customer} · {p.picklistCount} plocklistor ·
                      Senaste Fortnox-synk:{' '}
                      <strong className="text-slate-700">
                        {formatDateTime(p.lastFortnoxSyncAt)}
                      </strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={syncingProjectId === p.projectId}
                    onClick={() => void handleSyncFortnox(p.projectId, p.code)}
                    className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-50 lg:self-auto"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        syncingProjectId === p.projectId ? 'animate-spin' : ''
                      }`}
                    />
                    {syncingProjectId === p.projectId
                      ? 'Synkar…'
                      : 'Synka till Fortnox'}
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="mt-3.5">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="flex h-full w-full">
                      <div
                        className={`h-full transition-all ${
                          p.isOverBudget ? 'bg-red-600' : 'bg-slate-800'
                        }`}
                        style={{ width: `${netPct}%` }}
                      />
                      <div
                        className="h-full bg-amber-400 transition-all"
                        style={{ width: `${reservedPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Tabular Numbers Strip */}
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs tabular-nums sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <p className="text-[11px] text-slate-500">Budget</p>
                    <p className="font-bold text-slate-900">
                      {formatSek(p.budgetSek)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Brutto uttag</p>
                    <p className="font-semibold text-slate-800">
                      {formatSek(p.spentSek)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">
                      Returer (kredit)
                    </p>
                    <p className="font-semibold text-emerald-700">
                      -{formatSek(p.returnedSek)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Nettokostnad</p>
                    <p className="font-bold text-slate-900">
                      {formatSek(p.netCostSek)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Reserverat</p>
                    <p className="font-semibold text-amber-700">
                      {formatSek(p.reservedSek)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">
                      Kvar ({formatPercent(p.utilizationPercent)} nyttjat)
                    </p>
                    <p
                      className={`font-bold ${
                        p.remainingBudgetSek < 0
                          ? 'text-red-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatSek(p.remainingBudgetSek)}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Bottom Grid: Category Breakdown + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Kostnadsfördelning per materialkategori
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Nettokostnad efter krediterade returer
          </p>

          {costByCategory.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Inga bokförda materialuttag"
                description="När plocklistor skickas och levereras fördelas kostnaderna per kategori här."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {costByCategory.map((cat) => (
                <div key={cat.category}>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {cat.category}
                    </span>
                    <span className="text-slate-700">
                      <strong>{formatSek(cat.netCostSek)}</strong> (
                      {formatPercent(cat.sharePercent)})
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${Math.min(100, Math.max(2, cat.sharePercent))}%`,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>Brutto: {formatSek(cat.spentSek)}</span>
                    {cat.returnedSek > 0 && (
                      <span className="text-emerald-700">
                        Retur: -{formatSek(cat.returnedSek)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs xl:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Senaste ekonomiska transaktioner ({recentTransactions.length})
            </h3>
            <p className="text-xs text-slate-500">
              Spårbar kostnads- och kreditlogg kopplad till lagerbokföringen
            </p>
          </div>

          {recentTransactions.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-slate-500">
              Inga ekonomiska transaktioner registrerade för valt urval.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Datum</th>
                    <th className="px-4 py-2.5">Projekt / PL</th>
                    <th className="px-4 py-2.5">Artikel</th>
                    <th className="px-4 py-2.5">Typ</th>
                    <th className="px-4 py-2.5 text-right">Antal</th>
                    <th className="px-4 py-2.5 text-right">Belopp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTransactions.map((tx) => {
                    const isCredit = tx.movementType === 'Retur'
                    return (
                      <tr key={tx.movementId} className="hover:bg-slate-50/80">
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">
                          {formatDateTime(tx.createdAt)}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-mono font-semibold text-slate-800">
                            {tx.projectCode}
                          </p>
                          {tx.picklistNumber && (
                            <p className="font-mono text-[11px] text-slate-500">
                              {tx.picklistNumber}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900">
                            {tx.articleName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {tx.articleSku}
                          </p>
                        </td>
                        <td className="px-4 py-2.5">
                          <StockMovementBadge type={tx.movementType} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {tx.quantityDelta > 0 ? '+' : ''}
                          {formatNumber(tx.quantityDelta)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                            isCredit ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isCredit ? '-' : ''}
                          {formatSek(Math.abs(tx.amountSek))}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
