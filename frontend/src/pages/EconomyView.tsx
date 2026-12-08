import { Download, Send } from 'lucide-react'
import { useState } from 'react'
import { CategoryBreakdown, TransactionsTable } from '../components/economy/EconomyDetails'
import { FortnoxPanel } from '../components/economy/FortnoxPanel'
import {
  BudgetBar,
  BudgetLegend,
  ProjectEconomyCard,
} from '../components/economy/ProjectEconomyCard'
import { ECONOMY_TERMS } from '../components/economy/economyTerms'
import { explainError } from '../components/integrations/integrationTerms'
import { retryWithFeedback } from '../components/integrations/retryLog'
import { HelpTip } from '../components/common/HelpTip'
import { buttonClass, selectFilterClass } from '../components/common/formStyles'
import { EmptyState, ErrorBanner, PageSkeleton } from '../components/ui/StateBlocks'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  formatCreditSek,
  formatPercent,
  formatSek,
  getErrorMessage,
} from '../lib/format'
import { useAsyncData } from '../lib/useAsyncData'
import type {
  EconomySummaryDto,
  IntegrationSyncLogDto,
  ProjectEconomyDetailDto,
  ProjectListItemDto,
} from '../types/api'

interface EconomyViewProps {
  refreshSignal: number
  onDataMutated: () => void
}

interface EconomyData {
  summary: EconomySummaryDto
  projects: ProjectListItemDto[]
  failedFortnox: IntegrationSyncLogDto[]
}

function Kpi({
  title,
  help,
  value,
  note,
  valueClass = 'text-[#111827]',
}: {
  title: string
  help: string
  value: string
  note: React.ReactNode
  valueClass?: string
}) {
  return (
    <div className="min-w-0 bg-white px-4 py-4 sm:px-5">
      <p className="flex items-center gap-0.5 text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
        {title}
        <HelpTip label={title}>{help}</HelpTip>
      </p>
      <p className={`mt-1.5 text-[20px] leading-tight font-bold whitespace-nowrap tabular-nums sm:text-[22px] ${valueClass}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-[#4B5563] tabular-nums">{note}</p>
    </div>
  )
}

export function EconomyView({ refreshSignal, onDataMutated }: EconomyViewProps) {
  const toast = useToast()
  const [projectFilter, setProjectFilter] = useState<number | ''>('')
  const [exportingCsv, setExportingCsv] = useState(false)
  const [syncingIds, setSyncingIds] = useState<number[]>([])
  const [retryingId, setRetryingId] = useState<number | null>(null)

  const { data, error, loading, reload } = useAsyncData<EconomyData>(
    async () => {
      const [summary, projects, failedFortnox] = await Promise.all([
        api.getEconomySummary(projectFilter === '' ? undefined : { projectId: projectFilter }),
        api.getProjects(),
        api.getIntegrationLogs({ systemName: 'Fortnox Ekonomi', status: 'Misslyckad', take: 20 }),
      ])
      return { summary, projects, failedFortnox }
    },
    String(projectFilter),
    refreshSignal,
  )

  const busy = syncingIds.length > 0 || retryingId !== null

  const handleExportCsv = async () => {
    setExportingCsv(true)
    try {
      const blob = await api.exportEconomyCsv(projectFilter === '' ? undefined : { projectId: projectFilter })
      const code = data?.projects.find((p) => p.id === projectFilter)?.code
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = code ? `byggkma-ekonomi-${code}.csv` : 'byggkma-ekonomi.csv'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.success('CSV-filen är nedladdad', 'Öppna den i Excel — kolumner och svenska tecken visas rätt.')
    } catch (err) {
      toast.error('CSV-filen kunde inte skapas', getErrorMessage(err))
    } finally {
      setExportingCsv(false)
    }
  }

  /** Sends project summaries one at a time and reports the outcome in one toast. */
  const syncProjects = async (targets: ProjectEconomyDetailDto[]) => {
    if (targets.length === 0) return
    setSyncingIds(targets.map((t) => t.projectId))
    const ok: string[] = []
    const failed: { code: string; why: string }[] = []
    for (const p of targets) {
      try {
        const log = await api.syncProjectEconomy(p.projectId)
        if (log.status === 'Synkad') ok.push(p.code)
        else {
          const why = explainError(log.responseMessage)
          failed.push({ code: p.code, why: `${why.summary} ${why.action}` })
        }
      } catch (err) {
        failed.push({ code: p.code, why: getErrorMessage(err) })
      }
      setSyncingIds((ids) => ids.filter((id) => id !== p.projectId))
    }
    setSyncingIds([])

    if (failed.length === 0) {
      toast.success(
        ok.length === 1 ? `${ok[0]} är skickat till Fortnox` : `${ok.length} projekt är skickade till Fortnox`,
        'Fortnox projektuppföljning har nu samma siffror som ByggKMA.',
      )
    } else if (ok.length === 0) {
      toast.error(
        failed.length === 1 ? `${failed[0].code} kunde inte skickas till Fortnox` : `Inget av ${failed.length} projekt kunde skickas`,
        `${failed[0].why} Misslyckade överföringar visas under ”Så hänger det ihop med Fortnox”.`,
      )
    } else {
      toast.warning(
        `${ok.length} skickade, ${failed.length} misslyckades`,
        `Misslyckades: ${failed.map((f) => f.code).join(', ')}. ${failed[0].why}`,
      )
    }
    reload()
    onDataMutated()
  }

  const handleRetry = async (log: IntegrationSyncLogDto) => {
    setRetryingId(log.id)
    const updated = await retryWithFeedback(log, toast)
    setRetryingId(null)
    if (updated) {
      reload()
      onDataMutated()
    }
  }

  if (!data && loading) return <PageSkeleton />
  if (!data && error) {
    return <ErrorBanner title="Ekonomin kunde inte hämtas" message={error} onRetry={reload} />
  }
  if (!data) return null

  const { summary, projects, failedFortnox } = data
  const { totals, projects: econProjects, costByCategory, recentTransactions } = summary
  const unsynced = econProjects.filter((p) => p.hasUnsyncedChanges)
  const totalOver = totals.remainingBudgetSek < 0

  return (
    <div className="space-y-5">
      {error && <ErrorBanner title="Ekonomin kunde inte uppdateras" message={error} onRetry={reload} />}

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D9DDD9] pb-3.5">
        <div className="w-full min-w-0 sm:w-auto">
          <label htmlFor="econ-project" className="block text-[11px] font-medium text-[#4B5563]">
            Projekt
          </label>
          <select
            id="econ-project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value ? Number(e.target.value) : '')}
            className={`${selectFilterClass} mt-1 w-full sm:w-auto sm:max-w-[22rem]`}
          >
            <option value="">Alla projekt ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportCsv()}
            className={`${buttonClass('secondary')} flex-1 sm:flex-none`}
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            {exportingCsv ? 'Skapar fil…' : 'Ladda ner CSV'}
          </button>
          <button
            type="button"
            disabled={busy || unsynced.length === 0}
            onClick={() => void syncProjects(unsynced)}
            title={unsynced.length === 0 ? 'Alla projekt stämmer redan med Fortnox' : undefined}
            className={`${buttonClass('primary')} flex-1 sm:flex-none`}
          >
            <Send aria-hidden="true" className="h-3.5 w-3.5" />
            {syncingIds.length > 0
              ? 'Skickar…'
              : unsynced.length === 0
                ? 'Allt skickat till Fortnox'
                : `Skicka ${unsynced.length} ändrade projekt till Fortnox`}
          </button>
        </div>
      </div>

      <section aria-label="Ekonomin i siffror" className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-1 gap-px bg-[#E5E7E5] sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            title="Materialbudget"
            help={ECONOMY_TERMS.budget}
            value={formatSek(totals.totalBudgetSek)}
            note={`${formatPercent(totals.overallUtilizationPercent)} använt eller reserverat`}
          />
          <Kpi
            title="Förbrukat (netto)"
            help={ECONOMY_TERMS.net}
            value={formatSek(totals.netCostSek)}
            note={
              <>
                Brutto {formatSek(totals.totalSpentSek)} · returer{' '}
                <span className={totals.totalReturnedSek > 0 ? 'font-medium text-[#134E4A]' : undefined}>
                  {formatCreditSek(totals.totalReturnedSek)}
                </span>
              </>
            }
          />
          <Kpi
            title="Reserverat"
            help={ECONOMY_TERMS.reserved}
            value={formatSek(totals.totalReservedSek)}
            note="Godkänt men inte skickat än"
            valueClass="text-[#92400E]"
          />
          <Kpi
            title="Kvar av budget"
            help={ECONOMY_TERMS.remaining}
            value={formatSek(totals.remainingBudgetSek)}
            note={totalOver ? 'Över budget!' : 'Budget − netto − reserverat'}
            valueClass={totalOver ? 'text-[#B91C1C]' : 'text-[#134E4A]'}
          />
        </div>
        <div className="space-y-1.5 border-t border-[#E5E7E5] px-4 py-3 sm:px-5">
          <BudgetBar
            budget={totals.totalBudgetSek}
            net={totals.netCostSek}
            reserved={totals.totalReservedSek}
            overBudget={totalOver}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <BudgetLegend />
            <p className="text-[11px] text-[#4B5563] tabular-nums">
              Så räknar vi: {formatSek(totals.totalBudgetSek)} − {formatSek(totals.netCostSek)} −{' '}
              {formatSek(totals.totalReservedSek)} = <strong className="font-semibold text-[#111827]">{formatSek(totals.remainingBudgetSek)}</strong>
            </p>
          </div>
        </div>
      </section>

      <FortnoxPanel
        unsyncedCount={unsynced.length}
        projectCount={econProjects.length}
        failedLogs={failedFortnox}
        retryingId={retryingId}
        onRetry={(log) => void handleRetry(log)}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section
          aria-labelledby="econ-projects"
          className="min-w-0 overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white xl:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9DDD9] px-4 py-3">
            <h2 id="econ-projects" className="text-[13px] font-semibold text-[#111827]">
              Projekt ({econProjects.length})
            </h2>
            <BudgetLegend />
          </div>
          {econProjects.length === 0 ? (
            <EmptyState title="Inga projekt" description="Det finns inga projekt för det här urvalet." />
          ) : (
            <div className="divide-y divide-[#E8EBE8]">
              {econProjects.map((p) => (
                <ProjectEconomyCard
                  key={p.projectId}
                  project={p}
                  syncing={syncingIds.includes(p.projectId)}
                  disabled={busy}
                  onSync={() => void syncProjects([p])}
                />
              ))}
            </div>
          )}
        </section>

        <div className="min-w-0 xl:col-span-4">
          <CategoryBreakdown categories={costByCategory} totals={totals} />
        </div>
      </div>

      <TransactionsTable transactions={recentTransactions} />
    </div>
  )
}
