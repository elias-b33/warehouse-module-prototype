import {
  AlertTriangle,
  History,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { AccessoryRulesTab } from '../components/inventory/AccessoryRulesTab'
import { ArticleFormDrawer } from '../components/inventory/ArticleFormDrawer'
import { ArticleList } from '../components/inventory/ArticleList'
import {
  ECO_CERT_DESCRIPTIONS,
  ENV_CLASS_EXPLANATION,
  PPE_EXPLANATION,
  SDB_EXPLANATION,
  STOCK_TERMS,
} from '../components/inventory/inventoryTerms'
import { RestockDrawer } from '../components/inventory/RestockDrawer'
import { StockMovementsTab } from '../components/inventory/StockMovementsTab'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import { buttonClass, selectFilterClass, tabClass } from '../components/common/formStyles'
import { api } from '../lib/api'
import { formatSek } from '../lib/format'
import { useAsyncData } from '../lib/useAsyncData'
import type {
  AccessoryRuleDto,
  ArticleDto,
  ArticleEnvironmentClass,
} from '../types/api'

interface InventoryViewProps {
  initialLowStockOnly?: boolean
  operatorName: string
  refreshSignal: number
  onDataMutated: () => void
}

type InventoryTab = 'articles' | 'rules' | 'movements'

interface InventoryData {
  articles: ArticleDto[]
  rules: AccessoryRuleDto[]
}

export function InventoryView({
  initialLowStockOnly = false,
  operatorName,
  refreshSignal,
  onDataMutated,
}: InventoryViewProps) {
  const [activeTab, setActiveTab] = useState<InventoryTab>('articles')
  const [mutationCount, setMutationCount] = useState(0)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [envFilter, setEnvFilter] = useState<ArticleEnvironmentClass | ''>('')
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly)
  const [showInactive, setShowInactive] = useState(false)

  // Follow the "show low stock" deep link from the dashboard when it changes
  // (adjusting state during render instead of in an effect).
  const [prevInitialLowStock, setPrevInitialLowStock] = useState(initialLowStockOnly)
  if (prevInitialLowStock !== initialLowStockOnly) {
    setPrevInitialLowStock(initialLowStockOnly)
    setLowStockOnly(initialLowStockOnly)
    if (initialLowStockOnly) setActiveTab('articles')
  }

  const [restockTarget, setRestockTarget] = useState<ArticleDto | null>(null)
  const [articleDrawer, setArticleDrawer] = useState<
    { mode: 'create' } | { mode: 'edit'; article: ArticleDto } | null
  >(null)

  const { data, error, loading, reload, setData } = useAsyncData<InventoryData>(
    async () => {
      const [articles, rules] = await Promise.all([
        api.getArticles({ includeInactive: true }),
        api.getAccessoryRules(),
      ])
      return { articles, rules }
    },
    'inventory',
    refreshSignal,
  )
  const articles = useMemo(() => data?.articles ?? [], [data])
  const rules = data?.rules ?? []

  const afterMutation = () => {
    reload()
    setMutationCount((n) => n + 1)
    onDataMutated()
  }

  const patchArticle = (updated: ArticleDto) =>
    setData((prev) =>
      prev
        ? {
            ...prev,
            articles: prev.articles.some((a) => a.id === updated.id)
              ? prev.articles.map((a) => (a.id === updated.id ? updated : a))
              : [...prev.articles, updated],
          }
        : prev,
    )

  const categories = useMemo(
    () =>
      Array.from(new Set(articles.map((a) => a.category))).sort((a, b) =>
        a.localeCompare(b, 'sv-SE'),
      ),
    [articles],
  )

  const stats = useMemo(() => {
    const active = articles.filter((a) => a.isActive)
    return {
      activeCount: active.length,
      inactiveCount: articles.length - active.length,
      lowStock: active.filter((a) => a.isLowStock).length,
      totalValue: active.reduce((s, a) => s + a.stockQuantity * a.unitPriceSek, 0),
      safetyCount: active.filter((a) => a.requiresSafetyDataSheet || a.requiresPpe).length,
    }
  }, [articles])

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase()
    return articles.filter((a) => {
      if (!showInactive && !a.isActive) return false
      if (lowStockOnly && !(a.isActive && a.isLowStock)) return false
      if (categoryFilter && a.category !== categoryFilter) return false
      if (envFilter && a.environmentClass !== envFilter) return false
      if (
        q &&
        ![a.sku, a.name, a.shelfLocation, a.category, a.dimensionMm ?? ''].some((v) =>
          v.toLowerCase().includes(q),
        )
      ) {
        return false
      }
      return true
    })
  }, [articles, search, categoryFilter, envFilter, lowStockOnly, showInactive])

  const visibleTotal = showInactive ? articles.length : stats.activeCount
  const filtersActive = Boolean(search.trim() || categoryFilter || envFilter || lowStockOnly)
  const clearFilters = () => {
    setSearch('')
    setCategoryFilter('')
    setEnvFilter('')
    setLowStockOnly(false)
  }

  if (!data && loading) return <PageSkeleton />

  if (!data && error) {
    return <ErrorBanner title="Lagret kunde inte hämtas" message={error} onRetry={reload} />
  }

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner title="Lagret kunde inte uppdateras" message={error} onRetry={reload} />
      )}

      {/* Key figures */}
      <section aria-label="Lagret i siffror" className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-2 gap-px bg-[#E5E7E5] lg:grid-cols-4">
          <div className="min-w-0 bg-white px-4 py-4 sm:px-5">
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">Aktiva artiklar</p>
            <p className="mt-1.5 text-[22px] leading-tight font-bold text-[#111827] tabular-nums">{stats.activeCount}</p>
            <p className="mt-1 text-xs text-[#4B5563]">i {categories.length} kategorier</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('articles')
              setLowStockOnly((v) => !v)
            }}
            aria-pressed={lowStockOnly}
            className="min-w-0 bg-white px-4 py-4 text-left transition-colors hover:bg-[#F7F8F7] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none focus-visible:ring-inset sm:px-5"
          >
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">Behöver beställas</p>
            <p className={`mt-1.5 text-[22px] leading-tight font-bold tabular-nums ${stats.lowStock > 0 ? 'text-[#B91C1C]' : 'text-[#111827]'}`}>
              {stats.lowStock}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              {lowStockOnly ? 'Visas nu — klicka för alla' : 'Ledigt saldo vid eller under beställningspunkten'}
            </p>
          </button>
          <div className="min-w-0 bg-white px-4 py-4 sm:px-5">
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">Lagervärde</p>
            <p className="mt-1.5 text-[22px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">{formatSek(stats.totalValue)}</p>
            <p className="mt-1 text-xs text-[#4B5563]">I lager × à-pris</p>
          </div>
          <div className="min-w-0 bg-white px-4 py-4 sm:px-5">
            <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">Säkerhetsmärkta</p>
            <p className="mt-1.5 text-[22px] leading-tight font-bold text-[#111827] tabular-nums">{stats.safetyCount}</p>
            <p className="mt-1 text-xs text-[#4B5563]">Kräver datablad eller skyddsutrustning</p>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-b border-[#D9DDD9]">
        <div role="tablist" aria-label="Lagervyer" className="-mb-px flex max-w-full overflow-x-auto">
          <button type="button" role="tab" aria-selected={activeTab === 'articles'} onClick={() => setActiveTab('articles')} className={tabClass(activeTab === 'articles')}>
            <Package aria-hidden="true" className="h-3.5 w-3.5" />
            Artiklar ({stats.activeCount})
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'rules'} onClick={() => setActiveTab('rules')} className={tabClass(activeTab === 'rules')}>
            <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
            Tillbehörsregler ({rules.length})
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'movements'} onClick={() => setActiveTab('movements')} className={tabClass(activeTab === 'movements')}>
            <History aria-hidden="true" className="h-3.5 w-3.5" />
            Lagerhistorik
          </button>
        </div>
        {activeTab === 'articles' && (
          <div className="pb-2">
            <button type="button" onClick={() => setArticleDrawer({ mode: 'create' })} className={buttonClass('primary')}>
              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              Ny artikel
            </button>
          </div>
        )}
      </div>

      {activeTab === 'articles' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[240px] sm:flex-1 sm:max-w-md">
              <label htmlFor="inv-search" className="sr-only">Sök artikel</label>
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
              <input
                id="inv-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Sök artikelnummer, namn, dimension eller hylla…"
                className="h-8 w-full rounded-[5px] border border-[#CFD5D2] bg-white pr-3 pl-8 text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#134E4A] focus-visible:ring-2 focus-visible:ring-[#134E4A]/30 focus-visible:outline-none"
              />
            </div>
            <label htmlFor="inv-category" className="sr-only">Kategori</label>
            <select id="inv-category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${selectFilterClass} w-[calc(50%-5px)] min-w-0 sm:w-auto`}>
              <option value="">Alla kategorier</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <label htmlFor="inv-env" className="sr-only">Miljöklass</label>
            <select id="inv-env" value={envFilter} onChange={(e) => setEnvFilter(e.target.value as ArticleEnvironmentClass | '')} className={`${selectFilterClass} w-[calc(50%-5px)] min-w-0 sm:w-auto`}>
              <option value="">Alla miljöer</option>
              <option value="Inomhus">Inomhus</option>
              <option value="Utomhus">Utomhus</option>
              <option value="Alla">Alla miljöer (universal)</option>
            </select>
            <button
              type="button"
              aria-pressed={lowStockOnly}
              onClick={() => setLowStockOnly((v) => !v)}
              className={`inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[5px] border px-2.5 text-xs font-medium whitespace-nowrap transition-colors sm:w-auto focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none ${
                lowStockOnly ? 'border-[#E5B8B8] bg-[#FEF2F2] text-[#991B1B]' : 'border-[#CFD5D2] bg-white text-[#374151] hover:bg-[#F3F4F2]'
              }`}
            >
              <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
              Behöver beställas ({stats.lowStock})
            </button>
            {stats.inactiveCount > 0 && (
              <label className="inline-flex min-h-8 items-center gap-1.5 text-xs text-[#374151]">
                <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 accent-[#134E4A]" />
                Visa inaktiva ({stats.inactiveCount})
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#4B5563]">
            <p aria-live="polite">
              Visar {filteredArticles.length} av {visibleTotal} artiklar
              {filtersActive && (
                <>
                  {' · '}
                  <button type="button" onClick={clearFilters} className="font-medium text-[#134E4A] underline underline-offset-2 hover:text-[#0F3F3C] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none">
                    Rensa filter
                  </button>
                </>
              )}
            </p>
            <details className="group w-full text-xs sm:w-auto">
              <summary className="cursor-pointer font-medium text-[#134E4A] sm:text-right">
                Vad betyder kolumnerna och märkningarna?
              </summary>
              <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-[5px] border border-[#D9DDD9] bg-white p-3 text-[11.5px] leading-snug text-[#374151] sm:max-w-2xl sm:grid-cols-2">
                <div><dt className="font-semibold">I lager</dt><dd>{STOCK_TERMS.inStock}</dd></div>
                <div><dt className="font-semibold">Reserverat</dt><dd>{STOCK_TERMS.reserved}</dd></div>
                <div><dt className="font-semibold">Ledigt</dt><dd>{STOCK_TERMS.available} Stapeln visar ledigt saldo; strecket i mitten är beställningspunkten.</dd></div>
                <div><dt className="font-semibold">Beställ vid</dt><dd>{STOCK_TERMS.reorderPoint}</dd></div>
                <div><dt className="font-semibold">Inomhus / Utomhus / Alla miljöer</dt><dd>{ENV_CLASS_EXPLANATION}</dd></div>
                <div><dt className="font-semibold">BASTA / SundaHus</dt><dd>{ECO_CERT_DESCRIPTIONS.BASTA} {ECO_CERT_DESCRIPTIONS['SundaHus A']}</dd></div>
                <div><dt className="font-semibold">SDB</dt><dd>{SDB_EXPLANATION}</dd></div>
                <div><dt className="font-semibold">PPE</dt><dd>{PPE_EXPLANATION}</dd></div>
              </dl>
            </details>
          </div>

          {filteredArticles.length === 0 ? (
            <EmptyState
              icon={<Package className="h-4 w-4" />}
              title={articles.length === 0 ? 'Lagret är tomt' : 'Inga artiklar matchar filtret'}
              description={articles.length === 0 ? 'Lägg upp den första artikeln med ”Ny artikel”.' : 'Ändra sökningen eller rensa filtret för att se alla artiklar.'}
              action={
                filtersActive ? (
                  <button type="button" onClick={clearFilters} className={buttonClass('secondary')}>Rensa filter</button>
                ) : undefined
              }
            />
          ) : (
            <ArticleList
              articles={filteredArticles}
              onRestock={setRestockTarget}
              onEdit={(article) => setArticleDrawer({ mode: 'edit', article })}
            />
          )}
        </div>
      )}

      {activeTab === 'rules' && (
        <AccessoryRulesTab rules={rules} articles={articles} onChanged={afterMutation} />
      )}

      {activeTab === 'movements' && (
        <StockMovementsTab articles={articles} version={refreshSignal * 1000 + mutationCount} />
      )}

      {restockTarget && (
        <RestockDrawer
          article={restockTarget}
          operatorName={operatorName}
          onClose={() => setRestockTarget(null)}
          onRestocked={(res) => {
            patchArticle(res.article)
            setRestockTarget(null)
            afterMutation()
          }}
        />
      )}

      {articleDrawer && (
        <ArticleFormDrawer
          mode={articleDrawer.mode}
          article={articleDrawer.mode === 'edit' ? articleDrawer.article : null}
          allArticles={articles}
          operatorName={operatorName}
          onClose={() => setArticleDrawer(null)}
          onSaved={(saved) => {
            patchArticle(saved)
            setArticleDrawer(null)
            afterMutation()
          }}
        />
      )}
    </div>
  )
}
