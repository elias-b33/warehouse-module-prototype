import { History } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import {
  STOCK_MOVEMENT_LABELS,
  formatNumber,
  formatSek,
  formatShortDateTime,
} from '../../lib/format'
import { useAsyncData } from '../../lib/useAsyncData'
import type {
  ArticleDto,
  StockMovementDto,
  StockMovementType,
} from '../../types/api'
import { EmptyState, ErrorBanner } from '../ui/StateBlocks'
import { StockMovementBadge } from '../ui/StatusBadge'
import { HelpTip } from '../ui/HelpTip'
import { buttonClass, selectFilterClass } from '../ui/controls'
import { MOVEMENT_DESCRIPTIONS } from './inventoryTerms'

const MOVEMENT_TYPES: StockMovementType[] = [
  'Inleverans',
  'Reservation',
  'Uttag',
  'Retur',
  'Justering',
]

const TAKE = 100

interface StockMovementsTabProps {
  articles: ArticleDto[]
  /** Changes whenever stock may have changed (refresh button or local mutation). */
  version: number
}

function QuantityChange({ mv }: { mv: StockMovementDto }) {
  // A reservation only changes what is booked; the stock on the shelf stays the same.
  if (mv.movementType === 'Reservation') {
    const released = mv.reservedDelta < 0
    return (
      <span className={released ? 'text-ink-2' : 'text-warn-strong'}>
        {formatNumber(Math.abs(mv.reservedDelta))} {mv.unit} {released ? 'släppt' : 'bokat'}
        <span className="block text-xs font-normal text-ink-3">
          saldot oförändrat
        </span>
      </span>
    )
  }
  const positive = mv.quantityDelta > 0
  // A dispatch releases the list's whole reservation; say so when less was sent.
  const releasedMore =
    mv.reservedDelta < 0 && Math.abs(mv.reservedDelta) !== Math.abs(mv.quantityDelta)
  return (
    <span className={positive ? 'text-ink' : mv.quantityDelta < 0 ? 'text-danger' : 'text-ink-3'}>
      {positive ? '+' : ''}
      {formatNumber(mv.quantityDelta)} {mv.unit}
      {releasedMore && (
        <span className="block text-xs font-normal text-ink-3">
          bokat {formatNumber(Math.abs(mv.reservedDelta))} {mv.unit} släppt
        </span>
      )}
    </span>
  )
}

export function StockMovementsTab({ articles, version }: StockMovementsTabProps) {
  const [typeFilter, setTypeFilter] = useState<StockMovementType | ''>('')
  const [articleFilter, setArticleFilter] = useState<number | ''>('')

  const { data, error, loading, reload } = useAsyncData(
    () =>
      api.getStockMovements({
        movementType: typeFilter || undefined,
        articleId: articleFilter === '' ? undefined : articleFilter,
        take: TAKE,
      }),
    `${typeFilter}|${articleFilter}`,
    version,
  )
  const movements = data ?? []
  const filtersActive = typeFilter !== '' || articleFilter !== ''

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="min-w-0">
          <label htmlFor="mv-type" className="block text-xs font-medium text-ink-3">
            Typ av händelse
          </label>
          <select
            id="mv-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as StockMovementType | '')}
            className={`${selectFilterClass} mt-1`}
          >
            <option value="">Alla typer</option>
            {MOVEMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {STOCK_MOVEMENT_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0 flex-1 sm:flex-none">
          <label htmlFor="mv-article" className="block text-xs font-medium text-ink-3">
            Artikel
          </label>
          <select
            id="mv-article"
            value={articleFilter}
            onChange={(e) => setArticleFilter(e.target.value ? Number(e.target.value) : '')}
            className={`${selectFilterClass} mt-1 w-full sm:w-72`}
          >
            <option value="">Alla artiklar</option>
            {articles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.sku} — {a.name}
              </option>
            ))}
          </select>
        </div>
        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setTypeFilter('')
              setArticleFilter('')
            }}
            className={buttonClass('ghost')}
          >
            Rensa filter
          </button>
        )}
        <p className="w-full text-xs text-ink-3 sm:ml-auto sm:w-auto" aria-live="polite">
          {loading
            ? 'Hämtar…'
            : movements.length >= TAKE
              ? `Visar de ${TAKE} senaste händelserna`
              : `${movements.length} händelser`}
        </p>
      </div>

      <details className="rounded-xs border border-line bg-white px-3.5 py-2 text-xs text-ink-2">
        <summary className="cursor-pointer font-medium text-ink">
          Vad betyder typerna?
        </summary>
        <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {MOVEMENT_TYPES.map((t) => (
            <div key={t} className="flex min-w-0 gap-2">
              <dt className="w-24 shrink-0">
                <StockMovementBadge type={t} />
              </dt>
              <dd className="text-xs leading-snug text-ink-3">{MOVEMENT_DESCRIPTIONS[t]}</dd>
            </div>
          ))}
        </dl>
      </details>

      {error && (
        <ErrorBanner title="Lagerhistoriken kunde inte hämtas" message={error} onRetry={reload} />
      )}

      {!loading && movements.length === 0 && !error ? (
        <EmptyState
          icon={<History className="h-4 w-4" />}
          title={filtersActive ? 'Inga händelser matchar filtret' : 'Inga lagerhändelser ännu'}
          description={
            filtersActive
              ? 'Välj en annan typ eller artikel, eller rensa filtret.'
              : 'Inleveranser, reservationer, uttag och returer bokförs automatiskt här.'
          }
        />
      ) : (
        <>
          <div className={`hidden overflow-hidden rounded-xs border border-line bg-white md:block ${loading ? 'opacity-60' : ''}`}>
            <div className="relative overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ink bg-paper text-xs font-semibold text-ink-2">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Händelse</th>
                    <th scope="col" className="px-3 py-2.5">Artikel</th>
                    <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">Ändring</th>
                    <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-0.5">
                        Saldo efter
                        <HelpTip label="Saldo efter">Antal i lager direkt efter händelsen.</HelpTip>
                      </span>
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">À-pris</th>
                    <th scope="col" className="min-w-[220px] px-3 py-2.5">Utförd av &amp; notering</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {movements.map((mv) => (
                    <tr key={mv.id} className="align-top hover:bg-paper-2">
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StockMovementBadge type={mv.movementType} />
                        <p className="mt-1 text-xs text-ink-3 tabular-nums">
                          {formatShortDateTime(mv.createdAt)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono text-xs text-ink-3">{mv.articleSku}</p>
                        <p className="font-medium text-ink">{mv.articleName}</p>
                        {mv.picklistNumber && (
                          <p className="mt-0.5 text-xs text-ink-3">
                            Plocklista <span className="font-mono text-ink-2">{mv.picklistNumber}</span>
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">
                        <QuantityChange mv={mv} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap text-ink tabular-nums">
                        {formatNumber(mv.resultingStock)} {mv.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-3 tabular-nums">
                        {formatSek(mv.unitCostSek)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-ink">{mv.performedBy}</p>
                        {mv.note && (
                          <p className="mt-0.5 text-xs leading-snug text-ink-3">{mv.note}</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ul className={`space-y-2 md:hidden ${loading ? 'opacity-60' : ''}`} aria-label="Lagerhändelser">
            {movements.map((mv) => (
              <li key={mv.id} className="rounded-xs border border-line bg-white p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <StockMovementBadge type={mv.movementType} />
                    <p className="mt-1 font-medium text-ink">{mv.articleName}</p>
                    <p className="font-mono text-xs text-ink-3">
                      {mv.articleSku}
                      {mv.picklistNumber ? ` · ${mv.picklistNumber}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-semibold tabular-nums">
                    <QuantityChange mv={mv} />
                    <p className="text-xs font-normal text-ink-3">
                      Saldo {formatNumber(mv.resultingStock)} {mv.unit}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-ink-3">
                  {formatShortDateTime(mv.createdAt)} · {mv.performedBy}
                  {mv.note ? ` — ${mv.note}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
