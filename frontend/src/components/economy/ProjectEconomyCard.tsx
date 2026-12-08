import { CheckCircle2, CircleDashed, RefreshCw, Send } from 'lucide-react'
import {
  formatCreditSek,
  formatPercent,
  formatSek,
  pluralizeSv,
} from '../../lib/format'
import type { ProjectEconomyDetailDto } from '../../types/api'
import { KmaStatusBadge, ProjectStatusBadge } from '../ui/StatusBadge'
import { HelpTip } from '../common/HelpTip'
import { buttonClass } from '../common/formStyles'
import { ECONOMY_TERMS, getSyncState } from './economyTerms'

/** Budget bar: net cost (petrol) + reserved (amber, striped) + remaining (grey). */
export function BudgetBar({
  budget,
  net,
  reserved,
  overBudget,
}: {
  budget: number
  net: number
  reserved: number
  overBudget: boolean
}) {
  const netPct = budget > 0 ? Math.min(100, (Math.max(0, net) / budget) * 100) : 0
  const reservedPct =
    budget > 0 ? Math.min(100 - netPct, (Math.max(0, reserved) / budget) * 100) : 0
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E8E5]" aria-hidden="true">
      <div className="flex h-full w-full">
        <div className={overBudget ? 'bg-[#B91C1C]' : 'bg-[#134E4A]'} style={{ width: `${netPct}%` }} />
        <div
          className="bg-[#D97706]"
          style={{
            width: `${reservedPct}%`,
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(255,255,255,.35) 0 3px, transparent 3px 6px)',
          }}
        />
      </div>
    </div>
  )
}

export function BudgetLegend() {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#4B5563]">
      <span className="inline-flex items-center gap-1">
        <span className="h-2 w-3 rounded-[2px] bg-[#134E4A]" aria-hidden="true" /> Förbrukat (netto)
      </span>
      <span className="inline-flex items-center gap-1">
        <span
          className="h-2 w-3 rounded-[2px] bg-[#D97706]"
          style={{ backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,.35) 0 3px, transparent 3px 6px)' }}
          aria-hidden="true"
        />{' '}
        Reserverat
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="h-2 w-3 rounded-[2px] bg-[#E5E8E5]" aria-hidden="true" /> Kvar
      </span>
    </p>
  )
}

function Figure({
  label,
  help,
  value,
  className = 'text-[#111827]',
}: {
  label: string
  help: string
  value: string
  className?: string
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-0.5 text-[11px] text-[#4B5563]">
        {label}
        <HelpTip label={label}>{help}</HelpTip>
      </dt>
      <dd className={`text-[12.5px] whitespace-nowrap tabular-nums ${className}`}>{value}</dd>
    </div>
  )
}

interface ProjectEconomyCardProps {
  project: ProjectEconomyDetailDto
  syncing: boolean
  disabled: boolean
  onSync: () => void
}

export function ProjectEconomyCard({ project: p, syncing, disabled, onSync }: ProjectEconomyCardProps) {
  const sync = getSyncState(p)
  return (
    <article className="p-4" aria-labelledby={`econ-${p.projectId}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11.5px] text-[#4B5563]">{p.code}</p>
          <h3 id={`econ-${p.projectId}`} className="text-[13px] font-semibold text-[#111827]">
            {p.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <ProjectStatusBadge status={p.status} />
            <KmaStatusBadge status={p.kmaStatus} />
            {p.isOverBudget && (
              <span className="rounded-[4px] bg-[#FEE2E2] px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#991B1B]">
                Över budget
              </span>
            )}
            <span className="text-[11.5px] text-[#4B5563]">
              {p.customer} · {pluralizeSv(p.picklistCount, 'plocklista', 'plocklistor')}
            </span>
          </div>
        </div>

        <div className="flex w-full min-w-0 items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end sm:gap-1">
          <p
            className={`min-w-0 text-[11.5px] sm:text-right ${
              sync.tone === 'pending' ? 'text-[#92400E]' : 'text-[#4B5563]'
            }`}
          >
            <span className="inline-flex items-center gap-1 font-medium">
              {sync.tone === 'ok' ? (
                <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#134E4A]" />
              ) : sync.tone === 'pending' ? (
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <CircleDashed aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              )}
              {sync.label}
            </span>
            <span className="block text-[11px] text-[#4B5563]">{sync.detail}</span>
          </p>
          {sync.tone !== 'none' && (
            <button
              type="button"
              disabled={disabled}
              onClick={onSync}
              aria-label={`Skicka kostnadssammanställning för ${p.code} till Fortnox`}
              className={buttonClass(sync.tone === 'pending' ? 'secondary' : 'ghostNeutral', 'sm')}
            >
              <Send aria-hidden="true" className={`h-3.5 w-3.5 ${syncing ? 'animate-pulse' : ''}`} />
              {syncing ? 'Skickar…' : sync.tone === 'pending' ? 'Skicka till Fortnox' : 'Skicka igen'}
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
          <span className="inline-flex items-center gap-0.5 text-[#4B5563]">
            Använt av budget
            <HelpTip label="Använt av budget">{ECONOMY_TERMS.utilization}</HelpTip>
          </span>
          <span className={`font-medium ${p.isOverBudget ? 'text-[#B91C1C]' : 'text-[#374151]'}`}>
            {formatPercent(p.utilizationPercent)}
          </span>
        </div>
        <BudgetBar budget={p.budgetSek} net={p.netCostSek} reserved={p.reservedSek} overBudget={p.isOverBudget} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
        <Figure label="Budget" help={ECONOMY_TERMS.budget} value={formatSek(p.budgetSek)} />
        <Figure label="Brutto" help={ECONOMY_TERMS.spent} value={formatSek(p.spentSek)} className="text-[#374151]" />
        <Figure
          label="Returer"
          help={ECONOMY_TERMS.returned}
          value={formatCreditSek(p.returnedSek)}
          className={p.returnedSek > 0 ? 'font-medium text-[#134E4A]' : 'text-[#4B5563]'}
        />
        <Figure label="Netto" help={ECONOMY_TERMS.net} value={formatSek(p.netCostSek)} className="font-semibold text-[#111827]" />
        <Figure label="Reserverat" help={ECONOMY_TERMS.reserved} value={formatSek(p.reservedSek)} className={p.reservedSek > 0 ? 'text-[#92400E]' : 'text-[#4B5563]'} />
        <Figure
          label="Kvar av budget"
          help={ECONOMY_TERMS.remaining}
          value={formatSek(p.remainingBudgetSek)}
          className={`font-semibold ${p.remainingBudgetSek < 0 ? 'text-[#B91C1C]' : 'text-[#134E4A]'}`}
        />
      </dl>
    </article>
  )
}
