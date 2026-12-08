import { Download, RefreshCw } from 'lucide-react'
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
  formatCreditSek,
  formatNumber,
  formatPercent,
  formatSek,
  formatShortDateTime,
  getErrorMessage,
  pluralizeSv,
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
        'Semikolonseparerad fil (UTF-8 BOM) klar för Excel.',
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
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera ekonomidata"
          message={error}
          onRetry={() => void loadData()}
        />
      )}

      {/* Flush Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-medium text-[#4B5563]">Projekt:</label>
          <select
            value={projectFilter}
            onChange={(e) =>
              setProjectFilter(e.target.value ? Number(e.target.value) : '')
            }
            className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#111827] focus:border-[#134E4A] focus:outline-none"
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
            className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#4B5563]" />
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
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingProjectId !== null ? 'animate-spin' : ''}`}
              />
              Synka till Fortnox
              {projectFilter !== '' ? ` (${firstSyncTarget.code})` : ''}
            </button>
          )}
        </div>
      </div>

      {/* Symmetrical 4-Column Executive KPI Strip */}
      <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-1 divide-y divide-[#E5E7E5] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Total materialbudget
            </p>
            <p className="mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {formatSek(totals.totalBudgetSek)}
            </p>
            <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
              Nyttjandegrad: {formatPercent(totals.overallUtilizationPercent)}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Nettokostnad (uttag − returer)
            </p>
            <p className="mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {formatSek(totals.netCostSek)}
            </p>
            <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
              Brutto {formatSek(totals.totalSpentSek)} · Returer{' '}
              <span
                className={
                  totals.totalReturnedSek > 0
                    ? 'font-medium text-[#134E4A]'
                    : 'text-[#6B7280]'
                }
              >
                {formatCreditSek(totals.totalReturnedSek)}
              </span>
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Reserverat på plocklistor
            </p>
            <p className="mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {formatSek(totals.totalReservedSek)}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Godkända och packade före utlastning
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Kvarvarande budget
            </p>
            <p
              className={`mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap tabular-nums ${
                totals.remainingBudgetSek < 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#134E4A]'
              }`}
            >
              {formatSek(totals.remainingBudgetSek)}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Efter nettouttag &amp; aktiva reservationer
            </p>
          </div>
        </div>
      </section>

      {/* Mid Grid: 8-col Project Budgets + 4-col Category Breakdown */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white xl:col-span-8">
          <div className="border-b border-[#D9DDD9] px-4 py-3">
            <h2 className="text-[13px] font-semibold text-[#111827]">
              Projektbudgetar &amp; Fortnox-synkronisering
            </h2>
          </div>

          <div className="divide-y divide-[#E8EBE8]">
            {econProjects.map((p) => {
              const netPct =
                p.budgetSek > 0
                  ? Math.min(
                      100,
                      (Math.max(0, p.netCostSek) / p.budgetSek) * 100,
                    )
                  : 0
              const reservedPct =
                p.budgetSek > 0
                  ? Math.min(
                      100 - netPct,
                      (Math.max(0, p.reservedSek) / p.budgetSek) * 100,
                    )
                  : 0

              return (
                <div key={p.projectId} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CodeBadge>{p.code}</CodeBadge>
                        <h3 className="text-[13px] font-semibold text-[#111827]">
                          {p.name}
                        </h3>
                        <ProjectStatusBadge status={p.status} />
                        <KmaStatusBadge status={p.kmaStatus} />
                        {p.isOverBudget && (
                          <span className="rounded-[4px] bg-[#FEE2E2] px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#991B1B]">
                            Över budget
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#6B7280]">
                        {p.customer} ·{' '}
                        {pluralizeSv(p.picklistCount, 'plocklista', 'plocklistor')}{' '}
                        · Senaste Fortnox-synk:{' '}
                        <span className="font-medium text-[#374151]">
                          {formatShortDateTime(p.lastFortnoxSyncAt)}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={syncingProjectId === p.projectId}
                      onClick={() =>
                        void handleSyncFortnox(p.projectId, p.code)
                      }
                      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border border-[#CFD5D2] bg-white px-2.5 text-[11px] font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 text-[#134E4A] ${
                          syncingProjectId === p.projectId ? 'animate-spin' : ''
                        }`}
                      />
                      Synka Fortnox
                    </button>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                      <span>Budgetutnyttjande (netto + reserverat)</span>
                      <span
                        className={`font-mono font-medium ${
                          p.isOverBudget ? 'text-[#B91C1C]' : 'text-[#374151]'
                        }`}
                      >
                        Utnyttjat: {formatPercent(p.utilizationPercent)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E5]">
                      <div className="flex h-full w-full">
                        <div
                          className={
                            p.isOverBudget ? 'bg-[#B91C1C]' : 'bg-[#134E4A]'
                          }
                          style={{ width: `${netPct}%` }}
                        />
                        <div
                          className="bg-[#D97706]/70"
                          style={{ width: `${reservedPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-2 text-xs tabular-nums sm:grid-cols-6">
                    <div>
                      <p className="text-[10.5px] text-[#6B7280]">Budget</p>
                      <p className="font-medium whitespace-nowrap text-[#111827]">
                        {formatSek(p.budgetSek)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[#6B7280]">Brutto</p>
                      <p className="whitespace-nowrap text-[#374151]">
                        {formatSek(p.spentSek)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[#6B7280]">Returer</p>
                      <p
                        className={`whitespace-nowrap ${
                          p.returnedSek > 0
                            ? 'font-medium text-[#134E4A]'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {formatCreditSek(p.returnedSek)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[#6B7280]">Netto</p>
                      <p className="font-semibold whitespace-nowrap text-[#111827]">
                        {formatSek(p.netCostSek)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[#6B7280]">Reserverat</p>
                      <p className="whitespace-nowrap text-[#374151]">
                        {formatSek(p.reservedSek)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-[#6B7280]">
                        Kvar av budget
                      </p>
                      <p
                        className={`font-semibold whitespace-nowrap ${
                          p.remainingBudgetSek < 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#134E4A]'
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

        <section className="flex flex-col overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white xl:col-span-4">
          <div className="border-b border-[#D9DDD9] px-4 py-3">
            <h2 className="text-[13px] font-semibold text-[#111827]">
              Kostnad per materialkategori
            </h2>
          </div>

          <div className="flex-1 p-4">
            {costByCategory.length === 0 ? (
              <EmptyState
                title="Inga bokförda materialuttag"
                description="Kostnadsfördelning visas när plocklistor har utlevererats."
              />
            ) : (
              <div className="space-y-4">
                {costByCategory.map((cat) => (
                  <div key={cat.category}>
                    <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                      <span className="truncate font-medium text-[#111827]">
                        {cat.category}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[#4B5563]">
                        <strong className="font-semibold text-[#111827]">
                          {formatSek(cat.netCostSek)}
                        </strong>{' '}
                        <span className="text-[11px] text-[#6B7280]">
                          ({formatPercent(cat.sharePercent)})
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E5]">
                      <div
                        className="h-full bg-[#134E4A]"
                        style={{
                          width: `${Math.min(100, Math.max(2, cat.sharePercent))}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#6B7280] tabular-nums">
                      <span>Brutto {formatSek(cat.spentSek)}</span>
                      {cat.returnedSek > 0 && (
                        <span className="text-[#134E4A]">
                          Retur {formatCreditSek(cat.returnedSek)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[#D9DDD9] bg-[#F7F8F7] px-4 py-3 text-xs tabular-nums">
            <div className="flex items-center justify-between text-[#4B5563]">
              <span>Brutto uttag</span>
              <span className="font-medium text-[#111827]">
                {formatSek(totals.totalSpentSek)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[#4B5563]">
              <span>Krediterade returer</span>
              <span
                className={
                  totals.totalReturnedSek > 0
                    ? 'font-medium text-[#134E4A]'
                    : 'text-[#6B7280]'
                }
              >
                {formatCreditSek(totals.totalReturnedSek)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-[#E5E8E5] pt-2 font-semibold text-[#111827]">
              <span>Totalt netto</span>
              <span>{formatSek(totals.netCostSek)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Full-Width Bottom Transactions Ledger */}
      <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="border-b border-[#D9DDD9] px-4 py-3">
          <h2 className="text-[13px] font-semibold text-[#111827]">
            Senaste ekonomiska transaktioner ({recentTransactions.length})
          </h2>
        </div>

        {recentTransactions.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[#6B7280]">
            Inga ekonomiska transaktioner registrerade för valt urval.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Tidpunkt</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Projekt</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Plocklista</th>
                  <th className="px-3 py-2.5">Artikel</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Typ</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Utförd av</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Antal
                  </th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">
                    Belopp
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBE8]">
                {recentTransactions.map((tx) => {
                  const isCredit = tx.movementType === 'Retur'
                  return (
                    <tr key={tx.movementId} className="hover:bg-[#F7F8F7]">
                      <td className="px-4 py-2.5 whitespace-nowrap text-[#6B7280] tabular-nums">
                        {formatShortDateTime(tx.createdAt)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <CodeBadge>{tx.projectCode}</CodeBadge>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {tx.picklistNumber ? (
                          <CodeBadge>{tx.picklistNumber}</CodeBadge>
                        ) : (
                          <span className="text-[#9CA3AF]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-medium text-[#111827]">
                          {tx.articleName}
                        </span>{' '}
                        <span className="font-mono text-[11px] text-[#6B7280]">
                          {tx.articleSku}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StockMovementBadge type={tx.movementType} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#4B5563]">
                        {tx.performedBy}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-[#374151] tabular-nums">
                        {tx.quantityDelta > 0 ? '+' : ''}
                        {formatNumber(tx.quantityDelta)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums ${
                          isCredit ? 'text-[#134E4A]' : 'text-[#111827]'
                        }`}
                      >
                        {isCredit
                          ? formatCreditSek(tx.amountSek)
                          : formatSek(Math.abs(tx.amountSek))}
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
  )
}
