import {
  formatCreditSek,
  formatNumber,
  formatPercent,
  formatSek,
  formatShortDateTime,
} from '../../lib/format'
import type {
  CategoryCostDto,
  EconomyTotalsDto,
  EconomyTransactionDto,
} from '../../types/api'
import { EmptyState } from '../ui/StateBlocks'
import { StockMovementBadge } from '../ui/StatusBadge'

export function CategoryBreakdown({
  categories,
  totals,
}: {
  categories: CategoryCostDto[]
  totals: EconomyTotalsDto
}) {
  return (
    <section
      aria-labelledby="econ-categories"
      className="flex min-w-0 flex-col overflow-hidden rounded-xs border border-line bg-white"
    >
      <div className="border-b border-line px-4 py-3">
        <h2 id="econ-categories" className="text-[13px] font-semibold text-ink">
          Kostnad per materialkategori
        </h2>
        <p className="mt-0.5 text-xs text-ink-3">Netto per kategori och andel av total nettokostnad</p>
      </div>

      <div className="flex-1 p-4">
        {categories.length === 0 ? (
          <EmptyState
            title="Inget material har skickats än"
            description="Fördelningen visas när plocklistor har skickats till projekten."
          />
        ) : (
          <ul className="space-y-4">
            {categories.map((cat) => (
              <li key={cat.category}>
                <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                  <span className="min-w-0 truncate font-medium text-ink">{cat.category}</span>
                  <span className="shrink-0 whitespace-nowrap text-ink-3">
                    <strong className="font-semibold text-ink">{formatSek(cat.netCostSek)}</strong>{' '}
                    <span className="text-xs">({formatPercent(cat.sharePercent)})</span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-paper-3" aria-hidden="true">
                  <div
                    className="h-full bg-brand"
                    style={{ width: `${Math.min(100, Math.max(2, cat.sharePercent))}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-ink-3 tabular-nums">
                  <span>Brutto {formatSek(cat.spentSek)}</span>
                  {cat.returnedSek > 0 && (
                    <span className="text-ink">Returer {formatCreditSek(cat.returnedSek)}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dl className="border-t border-line bg-paper-2 px-4 py-3 text-xs tabular-nums">
        <div className="flex items-center justify-between text-ink-3">
          <dt>Brutto (skickat)</dt>
          <dd className="font-medium text-ink">{formatSek(totals.totalSpentSek)}</dd>
        </div>
        <div className="mt-1 flex items-center justify-between text-ink-3">
          <dt>Returer</dt>
          <dd className={totals.totalReturnedSek > 0 ? 'font-medium text-ink' : ''}>
            {formatCreditSek(totals.totalReturnedSek)}
          </dd>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-2 font-semibold text-ink">
          <dt>Netto</dt>
          <dd>{formatSek(totals.netCostSek)}</dd>
        </div>
      </dl>
    </section>
  )
}

function Amount({ tx }: { tx: EconomyTransactionDto }) {
  const isCredit = tx.movementType === 'Retur'
  return (
    <span className={isCredit ? 'text-ink' : 'text-ink'}>
      {isCredit ? formatCreditSek(tx.amountSek) : formatSek(Math.abs(tx.amountSek))}
    </span>
  )
}

export function TransactionsTable({ transactions }: { transactions: EconomyTransactionDto[] }) {
  return (
    <section aria-labelledby="econ-tx" className="overflow-hidden rounded-xs border border-line bg-white">
      <div className="border-b border-line px-4 py-3">
        <h2 id="econ-tx" className="text-[13px] font-semibold text-ink">
          Senaste kostnadshändelser
        </h2>
        <p className="mt-0.5 text-xs text-ink-3">
          Uttag ökar projektets kostnad, returer minskar den. Båda bokförs automatiskt i Fortnox.
        </p>
      </div>

      {transactions.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-ink-3">
          Inga uttag eller returer för det här urvalet än.
        </p>
      ) : (
        <>
          <div className="relative hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Senaste uttag och returer</caption>
              <thead className="border-b border-ink bg-paper text-xs font-semibold text-ink-2">
                <tr>
                  <th scope="col" className="px-4 py-2.5 whitespace-nowrap">Tidpunkt</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Typ</th>
                  <th scope="col" className="px-3 py-2.5">Artikel</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Projekt &amp; plocklista</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Utförd av</th>
                  <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">Antal</th>
                  <th scope="col" className="px-4 py-2.5 text-right whitespace-nowrap">Belopp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {transactions.map((tx) => (
                  <tr key={tx.movementId} className="hover:bg-paper-2">
                    <td className="px-4 py-2.5 whitespace-nowrap text-ink-3 tabular-nums">
                      {formatShortDateTime(tx.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StockMovementBadge type={tx.movementType} />
                    </td>
                    <td className="min-w-[12rem] px-3 py-2.5">
                      <p className="font-medium text-ink">{tx.articleName}</p>
                      <p className="font-mono text-xs text-ink-3">{tx.articleSku}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="font-mono text-xs text-ink-2">{tx.projectCode}</p>
                      <p className="font-mono text-xs text-ink-3">{tx.picklistNumber ?? '—'}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-3">{tx.performedBy}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink-2 tabular-nums">
                      {formatNumber(Math.abs(tx.quantityDelta))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">
                      <Amount tx={tx} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line-soft md:hidden" aria-label="Senaste uttag och returer">
            {transactions.map((tx) => (
              <li key={tx.movementId} className="flex items-start justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <StockMovementBadge type={tx.movementType} />
                  <p className="mt-1 font-medium text-ink">{tx.articleName}</p>
                  <p className="text-xs text-ink-3">
                    {formatNumber(Math.abs(tx.quantityDelta))} · {tx.projectCode}
                    {tx.picklistNumber ? ` · ${tx.picklistNumber}` : ''}
                  </p>
                  <p className="text-xs text-ink-3">
                    {formatShortDateTime(tx.createdAt)} · {tx.performedBy}
                  </p>
                </div>
                <p className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                  <Amount tx={tx} />
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
