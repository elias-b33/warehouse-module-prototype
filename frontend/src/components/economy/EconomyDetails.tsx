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
      className="flex min-w-0 flex-col overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white"
    >
      <div className="border-b border-[#D9DDD9] px-4 py-3">
        <h2 id="econ-categories" className="text-[13px] font-semibold text-[#111827]">
          Kostnad per materialkategori
        </h2>
        <p className="mt-0.5 text-[11.5px] text-[#4B5563]">Netto per kategori och andel av total nettokostnad</p>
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
                  <span className="min-w-0 truncate font-medium text-[#111827]">{cat.category}</span>
                  <span className="shrink-0 whitespace-nowrap text-[#4B5563]">
                    <strong className="font-semibold text-[#111827]">{formatSek(cat.netCostSek)}</strong>{' '}
                    <span className="text-[11px]">({formatPercent(cat.sharePercent)})</span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E5]" aria-hidden="true">
                  <div
                    className="h-full bg-[#134E4A]"
                    style={{ width: `${Math.min(100, Math.max(2, cat.sharePercent))}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
                  <span>Brutto {formatSek(cat.spentSek)}</span>
                  {cat.returnedSek > 0 && (
                    <span className="text-[#134E4A]">Returer {formatCreditSek(cat.returnedSek)}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dl className="border-t border-[#D9DDD9] bg-[#F7F8F7] px-4 py-3 text-xs tabular-nums">
        <div className="flex items-center justify-between text-[#4B5563]">
          <dt>Brutto (skickat)</dt>
          <dd className="font-medium text-[#111827]">{formatSek(totals.totalSpentSek)}</dd>
        </div>
        <div className="mt-1 flex items-center justify-between text-[#4B5563]">
          <dt>Returer</dt>
          <dd className={totals.totalReturnedSek > 0 ? 'font-medium text-[#134E4A]' : ''}>
            {formatCreditSek(totals.totalReturnedSek)}
          </dd>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-[#E5E8E5] pt-2 font-semibold text-[#111827]">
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
    <span className={isCredit ? 'text-[#134E4A]' : 'text-[#111827]'}>
      {isCredit ? formatCreditSek(tx.amountSek) : formatSek(Math.abs(tx.amountSek))}
    </span>
  )
}

export function TransactionsTable({ transactions }: { transactions: EconomyTransactionDto[] }) {
  return (
    <section aria-labelledby="econ-tx" className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
      <div className="border-b border-[#D9DDD9] px-4 py-3">
        <h2 id="econ-tx" className="text-[13px] font-semibold text-[#111827]">
          Senaste kostnadshändelser
        </h2>
        <p className="mt-0.5 text-[11.5px] text-[#4B5563]">
          Uttag ökar projektets kostnad, returer minskar den. Båda bokförs automatiskt i Fortnox.
        </p>
      </div>

      {transactions.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-[#4B5563]">
          Inga uttag eller returer för det här urvalet än.
        </p>
      ) : (
        <>
          <div className="relative hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Senaste uttag och returer</caption>
              <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11.5px] font-semibold text-[#374151]">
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
              <tbody className="divide-y divide-[#E8EBE8]">
                {transactions.map((tx) => (
                  <tr key={tx.movementId} className="hover:bg-[#F7F8F7]">
                    <td className="px-4 py-2.5 whitespace-nowrap text-[#4B5563] tabular-nums">
                      {formatShortDateTime(tx.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StockMovementBadge type={tx.movementType} />
                    </td>
                    <td className="min-w-[12rem] px-3 py-2.5">
                      <p className="font-medium text-[#111827]">{tx.articleName}</p>
                      <p className="font-mono text-[11px] text-[#4B5563]">{tx.articleSku}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="font-mono text-[11.5px] text-[#374151]">{tx.projectCode}</p>
                      <p className="font-mono text-[11px] text-[#4B5563]">{tx.picklistNumber ?? '—'}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-[#4B5563]">{tx.performedBy}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[#374151] tabular-nums">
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

          <ul className="divide-y divide-[#E8EBE8] md:hidden" aria-label="Senaste uttag och returer">
            {transactions.map((tx) => (
              <li key={tx.movementId} className="flex items-start justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <StockMovementBadge type={tx.movementType} />
                  <p className="mt-1 font-medium text-[#111827]">{tx.articleName}</p>
                  <p className="text-[11px] text-[#4B5563]">
                    {formatNumber(Math.abs(tx.quantityDelta))} · {tx.projectCode}
                    {tx.picklistNumber ? ` · ${tx.picklistNumber}` : ''}
                  </p>
                  <p className="text-[11px] text-[#4B5563]">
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
