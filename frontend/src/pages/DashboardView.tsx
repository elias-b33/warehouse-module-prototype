import { ArrowRight } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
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

  const {
    kpis,
    lowStockAlerts,
    projectBudgets,
    recentActivity,
    recentPicklists,
  } = data

  const netSpentTotal = Math.max(0, kpis.totalSpentSek - kpis.totalReturnedSek)
  const totalUtilPct =
    kpis.totalBudgetSek > 0
      ? ((netSpentTotal + kpis.totalReservedSek) / kpis.totalBudgetSek) * 100
      : 0

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera nyckeltal"
          message={error}
          onRetry={() => void loadDashboard()}
        />
      )}

      {/* Top Row: 4 Strictly Symmetrical Operational KPI Columns */}
      <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-1 divide-y divide-[#E5E7E5] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'picklists' })}
            className="px-5 py-4 text-left transition-colors hover:bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Öppna plocklistor
            </p>
            <p className="mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {kpis.openPicklists}
            </p>
            <p className="mt-1.5 truncate text-xs text-[#4B5563]">
              <span
                className={
                  kpis.openCriticalFindings > 0
                    ? 'font-medium text-[#B91C1C]'
                    : ''
                }
              >
                {pluralizeSv(
                  kpis.openCriticalFindings,
                  'kritisk avvikelse',
                  'kritiska avvikelser',
                )}
              </span>
              {' · '}
              {kpis.picklistsAwaitingAiReview > 0
                ? pluralizeSv(
                    kpis.picklistsAwaitingAiReview,
                    'ogranskad',
                    'ogranskade',
                  )
                : 'alla granskade'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'inventory', lowStockOnly: true })}
            className="px-5 py-4 text-left transition-colors hover:bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Under beställningspunkt
            </p>
            <p
              className={`mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap tabular-nums ${
                kpis.lowStockArticleCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#111827]'
              }`}
            >
              {kpis.lowStockArticleCount}
            </p>
            <p className="mt-1.5 truncate text-xs text-[#4B5563]">
              Artiklar med lågt lagersaldo
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigate({
                page: kpis.failedSyncJobs > 0 ? 'integrations' : 'transports',
              })
            }
            className="px-5 py-4 text-left transition-colors hover:bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Aktiva transporter
            </p>
            <p className="mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {kpis.plannedTransports}
            </p>
            <p className="mt-1.5 truncate text-xs text-[#4B5563]">
              {kpis.failedSyncJobs > 0 ? (
                <span className="font-medium text-[#B91C1C]">
                  {kpis.failedSyncJobs} synkfel i Outbox
                </span>
              ) : (
                'Alla integrationer synkade'
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'economy' })}
            className="px-5 py-4 text-left transition-colors hover:bg-[#F7F8F7]"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Materialkostnad (netto)
            </p>
            <p className="mt-1.5 text-[26px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {formatSek(netSpentTotal)}
            </p>
            <p className="mt-1.5 truncate text-xs text-[#4B5563] tabular-nums">
              {formatPercent(totalUtilPct)} av {formatSek(kpis.totalBudgetSek)}{' '}
              budget
            </p>
          </button>
        </div>
      </section>

      {/* Main Full-Width Operational Split */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Left 8 Columns: Picklists + Project Budgets (Zero clipping at 1280×800) */}
        <div className="space-y-5 xl:col-span-8">
          {/* Aktuella plocklistor */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Aktuella plocklistor
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'picklists' })}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#134E4A] hover:underline"
              >
                Visa alla
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {recentPicklists.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#6B7280]">
                Inga plocklistor registrerade ännu.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                    <tr>
                      <th className="px-3 py-2.5 whitespace-nowrap">Nr</th>
                      <th className="px-3 py-2.5">Plocklista &amp; Projekt</th>
                      <th className="hidden px-3 py-2.5 whitespace-nowrap 2xl:table-cell">
                        Behov
                      </th>
                      <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">
                        Kontroll
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Vikt
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Belopp
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBE8]">
                    {recentPicklists.map((pl) => (
                      <tr
                        key={pl.id}
                        onClick={() =>
                          onNavigate({ page: 'picklists', picklistId: pl.id })
                        }
                        className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                      >
                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                          <CodeBadge>{pl.picklistNumber}</CodeBadge>
                          <p className="mt-0.5 text-[10.5px] text-[#6B7280] tabular-nums 2xl:hidden">
                            {formatDate(pl.neededByDate)}
                          </p>
                        </td>
                        <td className="min-w-0 px-3 py-2.5 align-top">
                          <p className="font-medium text-[#111827]">
                            {pl.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            <span className="font-mono whitespace-nowrap text-[#4B5563]">
                              {pl.projectCode}
                            </span>{' '}
                            · {pl.projectName}
                          </p>
                        </td>
                        <td className="hidden px-3 py-2.5 align-top whitespace-nowrap text-[#4B5563] tabular-nums 2xl:table-cell">
                          {formatDate(pl.neededByDate)}
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                          <PicklistStatusBadge status={pl.status} />
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                          {pl.criticalFindingsCount > 0 ? (
                            <span className="font-medium text-[#B91C1C] tabular-nums">
                              {pluralizeSv(
                                pl.criticalFindingsCount,
                                'kritisk',
                                'kritiska',
                              )}
                            </span>
                          ) : pl.openFindingsCount > 0 ? (
                            <span className="font-medium text-[#B45309] tabular-nums">
                              {pluralizeSv(
                                pl.openFindingsCount,
                                'avvikelse',
                                'avvikelser',
                              )}
                            </span>
                          ) : pl.aiReviewStatus === 'Godkänd' ? (
                            <span className="text-[#166534]">Godkänd</span>
                          ) : (
                            <span className="text-[#6B7280]">Ej granskad</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums">
                          {formatWeight(pl.totalWeightKg)}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top font-medium whitespace-nowrap text-[#111827] tabular-nums">
                          {formatSek(pl.totalCostSek)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Projektbudget & KMA-status — Zero clipping at 1280×800 */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Projektbudget &amp; KMA-status
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'economy' })}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#134E4A] hover:underline"
              >
                Ekonomiöversikt
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                  <tr>
                    <th className="px-3 py-2.5">Projekt</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">KMA</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      Netto
                    </th>
                    <th className="hidden px-3 py-2.5 text-right whitespace-nowrap 2xl:table-cell">
                      Reserverat
                    </th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      Budget
                    </th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      Utnyttjande
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EBE8]">
                  {projectBudgets.map((pb) => {
                    const over = pb.utilizationPercent > 100
                    const fillWidth = Math.min(
                      100,
                      Math.max(0, pb.utilizationPercent),
                    )
                    return (
                      <tr
                        key={pb.projectId}
                        onClick={() =>
                          onNavigate({
                            page: 'projects',
                            projectId: pb.projectId,
                          })
                        }
                        className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                      >
                        <td className="min-w-0 px-3 py-2.5 align-top">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <CodeBadge>{pb.code}</CodeBadge>
                            <span className="font-medium text-[#111827]">
                              {pb.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                          <KmaStatusBadge status={pb.kmaStatus} />
                        </td>
                        <td className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
                          <p className="font-medium text-[#111827]">
                            {formatSek(pb.netCostSek)}
                          </p>
                          {pb.reservedSek > 0 && (
                            <p className="mt-0.5 text-[10.5px] text-[#6B7280] 2xl:hidden">
                              Res. {formatSek(pb.reservedSek)}
                            </p>
                          )}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums 2xl:table-cell">
                          {formatSek(pb.reservedSek)}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#4B5563] tabular-nums">
                          {formatSek(pb.budgetSek)}
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap tabular-nums">
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-1 w-14 overflow-hidden rounded-full bg-[#E5E8E5]">
                              <div
                                className={`h-full ${
                                  over
                                    ? 'bg-[#B91C1C]'
                                    : pb.utilizationPercent >= 85
                                      ? 'bg-[#B45309]'
                                      : 'bg-[#134E4A]'
                                }`}
                                style={{ width: `${fillWidth}%` }}
                              />
                            </div>
                            <span
                              className={`w-11 text-right font-mono text-[11.5px] font-medium ${
                                over
                                  ? 'text-[#B91C1C]'
                                  : pb.utilizationPercent >= 85
                                    ? 'text-[#B45309]'
                                    : 'text-[#374151]'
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

        {/* Right 4 Columns: Reorder Points + Balanced Audit Log */}
        <div className="space-y-5 xl:col-span-4">
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="flex items-center justify-between border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Beställningspunkter
              </h2>
              <button
                type="button"
                onClick={() =>
                  onNavigate({ page: 'inventory', lowStockOnly: true })
                }
                className="text-xs font-medium text-[#134E4A] hover:underline"
              >
                Fyll på
              </button>
            </div>

            {lowStockAlerts.length === 0 ? (
              <p className="px-4 py-6 text-xs text-[#4B5563]">
                Samtliga artiklar ligger över beställningspunkt.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                  <tr>
                    <th className="px-3.5 py-2">Artikel</th>
                    <th className="px-2 py-2 whitespace-nowrap">Hylla</th>
                    <th className="px-3.5 py-2 text-right whitespace-nowrap">
                      Ledigt / Min
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EBE8]">
                  {lowStockAlerts.map((item) => (
                    <tr
                      key={item.articleId}
                      onClick={() =>
                        onNavigate({ page: 'inventory', lowStockOnly: true })
                      }
                      className="cursor-pointer transition-colors hover:bg-[#F7F8F7]"
                    >
                      <td className="px-3.5 py-2.5">
                        <p className="font-medium text-[#111827]">
                          {item.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                          {item.sku}
                        </p>
                      </td>
                      <td className="px-2 py-2.5 align-top whitespace-nowrap">
                        <ShelfBadge location={item.shelfLocation} />
                      </td>
                      <td className="px-3.5 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-[#B91C1C]">
                          {formatNumber(item.availableQuantity)}
                        </span>
                        <span className="text-[#6B7280]">
                          {' '}
                          / {formatNumber(item.minStockLevel)} {item.unit}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Händelselogg — Capped to 5 concise rows for clean vertical balance */}
          <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
            <div className="border-b border-[#D9DDD9] px-4 py-3">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Händelselogg
              </h2>
            </div>

            {recentActivity.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#6B7280]">
                Ingen aktivitet loggad ännu.
              </p>
            ) : (
              <div className="divide-y divide-[#E8EBE8]">
                {recentActivity.slice(0, 5).map((act) => (
                  <div key={act.id} className="px-4 py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-xs font-medium text-[#111827]">
                        {humanizeSwedishText(act.title)}
                      </p>
                      <span className="shrink-0 font-mono text-[10.5px] whitespace-nowrap text-[#6B7280] tabular-nums">
                        {formatShortDateTime(act.timestamp)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#4B5563]">
                      {humanizeSwedishText(act.description)}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[#6B7280]">
                      {act.referenceId && (
                        <span className="font-mono text-[#374151]">
                          {act.referenceId}
                        </span>
                      )}
                      <span>{act.actor}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
