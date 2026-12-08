import { ArrowDownToLine, Pencil } from 'lucide-react'
import { formatNumber, formatSek, formatWeight } from '../../lib/format'
import type { ArticleDto } from '../../types/api'
import { HelpTip } from '../ui/HelpTip'
import { buttonClass, iconButtonClass } from '../ui/controls'
import { ArticleTags, InactiveBadge, StockLevel } from './ArticleBits'
import { STOCK_TERMS } from './inventoryTerms'

interface ArticleListProps {
  articles: ArticleDto[]
  onRestock: (article: ArticleDto) => void
  onEdit: (article: ArticleDto) => void
}

function ArticleIdentity({ article }: { article: ArticleDto }) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-xs font-medium text-ink-3">
        {article.sku}
      </p>
      <p className="mt-0.5 font-medium text-ink">
        {article.name}
        {!article.isActive && (
          <span className="ml-1.5 align-middle">
            <InactiveBadge />
          </span>
        )}
      </p>
      <p className="mt-0.5 text-xs text-ink-3">
        {article.category}
        {article.dimensionMm ? ` · ${article.dimensionMm}` : ''} ·{' '}
        <span className="whitespace-nowrap tabular-nums">
          {formatWeight(article.weightKg)}/{article.unit}
        </span>
      </p>
    </div>
  )
}

function RowActions({
  article,
  onRestock,
  onEdit,
}: {
  article: ArticleDto
  onRestock: () => void
  onEdit: () => void
}) {
  const needsStock = article.isActive && article.isLowStock
  return (
    <div className="inline-flex items-center justify-end gap-1">
      {article.isActive && (
        <button
          type="button"
          onClick={onRestock}
          aria-label={`Ta emot leverans av ${article.name}`}
          title="Registrera inleverans (varor in till lagret)"
          className={buttonClass(needsStock ? 'secondary' : 'ghost', 'sm')}
        >
          <ArrowDownToLine aria-hidden="true" className="h-3.5 w-3.5" />
          Ta emot
        </button>
      )}
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Redigera ${article.name}`}
        title="Redigera artikel eller rätta saldo"
        className={iconButtonClass('ghost')}
      >
        <Pencil aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  )
}

function HeaderWithHelp({
  children,
  help,
  label,
  align = 'right',
}: {
  children: string
  help: string
  label: string
  align?: 'left' | 'right'
}) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${align === 'right' ? 'justify-end' : ''}`}
    >
      {children}
      <HelpTip label={label}>{help}</HelpTip>
    </span>
  )
}

export function ArticleList({ articles, onRestock, onEdit }: ArticleListProps) {
  return (
    <>
      {/* Desktop / tablet table */}
      <div className="hidden overflow-hidden rounded-xs border border-line bg-white md:block">
        <div className="relative overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Artikelregister med saldo, beställningspunkt och miljömärkning
            </caption>
            <thead className="border-b border-ink bg-paper text-xs font-semibold text-ink-2">
              <tr>
                <th scope="col" className="px-4 py-2.5">
                  Artikel
                </th>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap">
                  Hylla
                </th>
                <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                  <HeaderWithHelp label="I lager" help={STOCK_TERMS.inStock}>
                    I lager
                  </HeaderWithHelp>
                </th>
                <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                  <HeaderWithHelp label="Reserverat" help={STOCK_TERMS.reserved}>
                    Reserverat
                  </HeaderWithHelp>
                </th>
                <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                  <HeaderWithHelp label="Ledigt" help={STOCK_TERMS.available}>
                    Ledigt
                  </HeaderWithHelp>
                </th>
                <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                  <HeaderWithHelp
                    label="Beställ vid"
                    help={STOCK_TERMS.reorderPoint}
                  >
                    Beställ vid
                  </HeaderWithHelp>
                </th>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap">
                  Miljö &amp; säkerhet
                </th>
                <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                  À-pris
                </th>
                <th scope="col" className="px-4 py-2.5 text-right">
                  <span className="sr-only">Åtgärder</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {articles.map((art) => (
                <tr
                  key={art.id}
                  className={
                    art.isActive ? 'hover:bg-paper-2' : 'bg-paper-2 text-ink-3'
                  }
                >
                  <td className="max-w-[24rem] min-w-[15rem] px-4 py-2.5 align-top">
                    <ArticleIdentity article={art} />
                  </td>
                  <td className="px-3 py-2.5 align-top font-mono text-xs whitespace-nowrap text-ink-2">
                    {art.shelfLocation}
                  </td>
                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-ink-2 tabular-nums">
                    {formatNumber(art.stockQuantity)} {art.unit}
                  </td>
                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-ink-3 tabular-nums">
                    {art.reservedQuantity > 0
                      ? `${formatNumber(art.reservedQuantity)} ${art.unit}`
                      : '–'}
                  </td>
                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                    <StockLevel article={art} />
                  </td>
                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-ink-3 tabular-nums">
                    {formatNumber(art.minStockLevel)} {art.unit}
                  </td>
                  <td className="min-w-[11.5rem] px-3 py-2.5 align-top">
                    <ArticleTags article={art} />
                  </td>
                  <td className="px-3 py-2.5 text-right align-top font-medium whitespace-nowrap text-ink tabular-nums">
                    {formatSek(art.unitPriceSek)}
                  </td>
                  <td className="px-3 py-2 text-right align-top whitespace-nowrap">
                    <RowActions
                      article={art}
                      onRestock={() => onRestock(art)}
                      onEdit={() => onEdit(art)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-2.5 md:hidden" aria-label="Artiklar">
        {articles.map((art) => (
          <li
            key={art.id}
            className={`rounded-xs border border-line p-3.5 text-xs ${art.isActive ? 'bg-white' : 'bg-paper-2'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <ArticleIdentity article={art} />
              <span className="shrink-0 font-mono text-xs text-ink-3">
                {art.shelfLocation}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 tabular-nums">
              <div className="min-w-0">
                <dt className="text-xs text-ink-3">Ledigt</dt>
                <dd>
                  <StockLevel article={art} compact />
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-ink-3">Beställ vid</dt>
                <dd className="font-medium text-ink">
                  {formatNumber(art.minStockLevel)} {art.unit}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-ink-3">I lager</dt>
                <dd className="text-ink-2">
                  {formatNumber(art.stockQuantity)} {art.unit}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-ink-3">Reserverat</dt>
                <dd className="text-ink-2">
                  {formatNumber(art.reservedQuantity)} {art.unit}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-2.5">
              <ArticleTags article={art} />
              <span className="font-medium text-ink tabular-nums">
                {formatSek(art.unitPriceSek)}/{art.unit}
              </span>
            </div>
            <div className="mt-2 flex justify-end">
              <RowActions
                article={art}
                onRestock={() => onRestock(art)}
                onEdit={() => onEdit(art)}
              />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
