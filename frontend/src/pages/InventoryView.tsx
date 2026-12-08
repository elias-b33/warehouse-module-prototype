import {
  AlertTriangle,
  ArrowDownToLine,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Drawer } from '../components/ui/Drawer'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import {
  AccessoryRuleTypeBadge,
  CodeBadge,
  ShelfBadge,
  StockMovementBadge,
} from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  ACCESSORY_RULE_TYPE_LABELS,
  ARTICLE_ENV_CLASS_LABELS,
  STOCK_MOVEMENT_LABELS,
  formatNumber,
  formatSek,
  formatShortDateTime,
  formatWeight,
  getErrorMessage,
} from '../lib/format'
import type {
  AccessoryRuleDto,
  AccessoryRuleType,
  ArticleDto,
  ArticleEnvironmentClass,
  EcoCertification,
  StockMovementDto,
  StockMovementType,
} from '../types/api'

interface InventoryViewProps {
  initialLowStockOnly?: boolean
  operatorName: string
  refreshSignal: number
  onDataMutated: () => void
}

type InventoryTab = 'articles' | 'rules' | 'movements'

const ECO_CERTIFICATIONS: EcoCertification[] = [
  'BASTA',
  'SundaHus A',
  'SundaHus B',
  'Ej krav',
]

const MOVEMENT_TYPES: StockMovementType[] = [
  'Inleverans',
  'Reservation',
  'Uttag',
  'Retur',
  'Justering',
]

const RULE_TYPES: AccessoryRuleType[] = [
  'ObligatorisktTillbehör',
  'RekommenderatTillbehör',
  'Inkompatibel',
  'Skyddsutrustning',
]

export function InventoryView({
  initialLowStockOnly = false,
  operatorName,
  refreshSignal,
  onDataMutated,
}: InventoryViewProps) {
  const toast = useToast()

  const [activeTab, setActiveTab] = useState<InventoryTab>('articles')

  const [articles, setArticles] = useState<ArticleDto[]>([])
  const [rules, setRules] = useState<AccessoryRuleDto[]>([])
  const [movements, setMovements] = useState<StockMovementDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [envFilter, setEnvFilter] = useState<ArticleEnvironmentClass | ''>('')
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly)

  const [movementTypeFilter, setMovementTypeFilter] = useState<
    StockMovementType | ''
  >('')
  const [movementArticleFilter, setMovementArticleFilter] = useState<
    number | ''
  >('')

  const [restockTarget, setRestockTarget] = useState<ArticleDto | null>(null)
  const [restockQty, setRestockQty] = useState('25')
  const [restockUnitCost, setRestockUnitCost] = useState('')
  const [restockNote, setRestockNote] = useState('')
  const [restockBusy, setRestockBusy] = useState(false)

  const [articleDrawerMode, setArticleDrawerMode] = useState<
    'create' | 'edit' | null
  >(null)
  const [editingArticle, setEditingArticle] = useState<ArticleDto | null>(null)
  const [artForm, setArtForm] = useState({
    sku: '',
    name: '',
    category: 'Skivmaterial',
    unit: 'st',
    unitPriceSek: '100',
    weightKg: '5',
    stockQuantity: '50',
    minStockLevel: '15',
    shelfLocation: 'A-01-05',
    environmentClass: 'Inomhus' as ArticleEnvironmentClass,
    dimensionMm: '',
    ecoCertification: 'BASTA' as EcoCertification,
    requiresSafetyDataSheet: false,
    safetyDataSheetCode: '',
    requiresPpe: false,
    recommendedPpeSku: '',
    isActive: true,
    stockAdjustmentDelta: '',
    adjustmentNote: '',
  })
  const [savingArticle, setSavingArticle] = useState(false)

  const [showRuleDrawer, setShowRuleDrawer] = useState(false)
  const [ruleSourceId, setRuleSourceId] = useState<number>(0)
  const [ruleRequiredId, setRuleRequiredId] = useState<number>(0)
  const [ruleType, setRuleType] = useState<AccessoryRuleType>(
    'ObligatorisktTillbehör',
  )
  const [ruleRatio, setRuleRatio] = useState('0.1')
  const [ruleMinQty, setRuleMinQty] = useState('1')
  const [ruleDesc, setRuleDesc] = useState('')
  const [savingRule, setSavingRule] = useState(false)

  useEffect(() => {
    setLowStockOnly(initialLowStockOnly)
    if (initialLowStockOnly) setActiveTab('articles')
  }, [initialLowStockOnly])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [artList, ruleList, movList] = await Promise.all([
        api.getArticles({ includeInactive: true }),
        api.getAccessoryRules(),
        api.getStockMovements({
          movementType: movementTypeFilter || undefined,
          articleId:
            movementArticleFilter === '' ? undefined : movementArticleFilter,
          take: 100,
        }),
      ])
      setArticles(artList)
      setRules(ruleList)
      setMovements(movList)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [movementTypeFilter, movementArticleFilter])

  useEffect(() => {
    void loadAll()
  }, [loadAll, refreshSignal])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const a of articles) set.add(a.category)
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'sv-SE'))
  }, [articles])

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase()
    return articles.filter((a) => {
      if (lowStockOnly && !a.isLowStock) return false
      if (categoryFilter && a.category !== categoryFilter) return false
      if (envFilter && a.environmentClass !== envFilter) return false
      if (
        q &&
        !(
          a.sku.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.shelfLocation.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          (a.dimensionMm?.toLowerCase().includes(q) ?? false)
        )
      ) {
        return false
      }
      return true
    })
  }, [articles, search, categoryFilter, envFilter, lowStockOnly])

  const stats = useMemo(() => {
    const active = articles.filter((a) => a.isActive)
    const lowStock = active.filter((a) => a.isLowStock).length
    const totalValue = active.reduce(
      (sum, a) => sum + a.stockQuantity * a.unitPriceSek,
      0,
    )
    const sdbCount = active.filter(
      (a) => a.requiresSafetyDataSheet || a.requiresPpe,
    ).length
    return {
      totalCount: active.length,
      lowStock,
      totalValue,
      sdbCount,
    }
  }, [articles])

  const openRestock = (article: ArticleDto) => {
    setRestockTarget(article)
    setRestockQty(String(Math.max(10, article.minStockLevel)))
    setRestockUnitCost(String(article.unitPriceSek))
    setRestockNote('Inleverans till centrallager')
  }

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!restockTarget) return
    const qty = Number(restockQty)
    if (!Number.isFinite(qty) || qty <= 0) return
    setRestockBusy(true)
    try {
      const unitCost = restockUnitCost.trim() ? Number(restockUnitCost) : null
      const res = await api.restockArticle(restockTarget.id, {
        quantity: qty,
        unitCostSek: unitCost,
        performedBy: operatorName,
        note: restockNote.trim() || null,
      })
      toast.success(
        `Inleverans bokförd (+${formatNumber(qty)} ${res.article.unit})`,
        `${res.article.name} — nytt lagersaldo: ${formatNumber(res.article.stockQuantity)} ${res.article.unit}.`,
      )
      setRestockTarget(null)
      await loadAll()
      onDataMutated()
    } catch (err) {
      toast.error('Inleverans misslyckades', getErrorMessage(err))
    } finally {
      setRestockBusy(false)
    }
  }

  const openCreateArticle = () => {
    setEditingArticle(null)
    setArtForm({
      sku: '',
      name: '',
      category: categories[0] ?? 'Skivmaterial',
      unit: 'st',
      unitPriceSek: '150',
      weightKg: '5',
      stockQuantity: '40',
      minStockLevel: '10',
      shelfLocation: 'C-01-01',
      environmentClass: 'Alla',
      dimensionMm: '',
      ecoCertification: 'BASTA',
      requiresSafetyDataSheet: false,
      safetyDataSheetCode: '',
      requiresPpe: false,
      recommendedPpeSku: '',
      isActive: true,
      stockAdjustmentDelta: '',
      adjustmentNote: '',
    })
    setArticleDrawerMode('create')
  }

  const openEditArticle = (art: ArticleDto) => {
    setEditingArticle(art)
    setArtForm({
      sku: art.sku,
      name: art.name,
      category: art.category,
      unit: art.unit,
      unitPriceSek: String(art.unitPriceSek),
      weightKg: String(art.weightKg),
      stockQuantity: String(art.stockQuantity),
      minStockLevel: String(art.minStockLevel),
      shelfLocation: art.shelfLocation,
      environmentClass: art.environmentClass,
      dimensionMm: art.dimensionMm ?? '',
      ecoCertification: art.ecoCertification,
      requiresSafetyDataSheet: art.requiresSafetyDataSheet,
      safetyDataSheetCode: art.safetyDataSheetCode ?? '',
      requiresPpe: art.requiresPpe,
      recommendedPpeSku: art.recommendedPpeSku ?? '',
      isActive: art.isActive,
      stockAdjustmentDelta: '',
      adjustmentNote: '',
    })
    setArticleDrawerMode('edit')
  }

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingArticle(true)
    try {
      if (articleDrawerMode === 'create') {
        const created = await api.createArticle({
          sku: artForm.sku.trim().toUpperCase(),
          name: artForm.name.trim(),
          category: artForm.category.trim(),
          unit: artForm.unit.trim(),
          unitPriceSek: Number(artForm.unitPriceSek) || 0,
          weightKg: Number(artForm.weightKg) || 0,
          stockQuantity: Number(artForm.stockQuantity) || 0,
          minStockLevel: Number(artForm.minStockLevel) || 0,
          shelfLocation: artForm.shelfLocation.trim().toUpperCase(),
          environmentClass: artForm.environmentClass,
          dimensionMm: artForm.dimensionMm.trim() || null,
          ecoCertification: artForm.ecoCertification,
          requiresSafetyDataSheet: artForm.requiresSafetyDataSheet,
          safetyDataSheetCode: artForm.safetyDataSheetCode.trim() || null,
          requiresPpe: artForm.requiresPpe,
          recommendedPpeSku: artForm.recommendedPpeSku.trim() || null,
          performedBy: operatorName,
        })
        toast.success(
          `Artikel ${created.sku} skapad`,
          `${created.name} upplagd på hylla ${created.shelfLocation}.`,
        )
      } else if (articleDrawerMode === 'edit' && editingArticle) {
        const deltaRaw = artForm.stockAdjustmentDelta.trim()
        const delta = deltaRaw !== '' ? Number(deltaRaw) : null
        const updated = await api.updateArticle(editingArticle.id, {
          sku: artForm.sku.trim().toUpperCase(),
          name: artForm.name.trim(),
          category: artForm.category.trim(),
          unit: artForm.unit.trim(),
          unitPriceSek: Number(artForm.unitPriceSek) || 0,
          weightKg: Number(artForm.weightKg) || 0,
          minStockLevel: Number(artForm.minStockLevel) || 0,
          shelfLocation: artForm.shelfLocation.trim().toUpperCase(),
          environmentClass: artForm.environmentClass,
          dimensionMm: artForm.dimensionMm.trim() || null,
          ecoCertification: artForm.ecoCertification,
          requiresSafetyDataSheet: artForm.requiresSafetyDataSheet,
          safetyDataSheetCode: artForm.safetyDataSheetCode.trim() || null,
          requiresPpe: artForm.requiresPpe,
          recommendedPpeSku: artForm.recommendedPpeSku.trim() || null,
          isActive: artForm.isActive,
          stockAdjustmentDelta:
            delta !== null && Number.isFinite(delta) && delta !== 0
              ? delta
              : null,
          performedBy: operatorName,
          adjustmentNote: artForm.adjustmentNote.trim() || null,
        })
        toast.success(
          `Artikel ${updated.sku} uppdaterad`,
          delta
            ? `Saldojustering (${delta > 0 ? '+' : ''}${delta}) bokförd.`
            : undefined,
        )
      }
      setArticleDrawerMode(null)
      await loadAll()
      onDataMutated()
    } catch (err) {
      toast.error('Kunde inte spara artikel', getErrorMessage(err))
    } finally {
      setSavingArticle(false)
    }
  }

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ruleSourceId || !ruleRequiredId || !ruleDesc.trim()) return
    setSavingRule(true)
    try {
      const created = await api.createAccessoryRule({
        sourceArticleId: ruleSourceId,
        requiredArticleId: ruleRequiredId,
        ruleType,
        quantityRatio: Number(ruleRatio) || 0,
        minQuantity: Number(ruleMinQty) || 1,
        description: ruleDesc.trim(),
        isActive: true,
      })
      toast.success(
        'AI-tillbehörsregel sparad',
        `${created.sourceArticleSku} → ${created.requiredArticleSku} aktiverad.`,
      )
      setShowRuleDrawer(false)
      setRuleDesc('')
      await loadAll()
    } catch (err) {
      toast.error('Kunde inte skapa AI-regel', getErrorMessage(err))
    } finally {
      setSavingRule(false)
    }
  }

  const handleDeleteRule = async (rule: AccessoryRuleDto) => {
    try {
      await api.deleteAccessoryRule(rule.id)
      toast.info(
        'AI-regel borttagen',
        `${rule.sourceArticleSku} → ${rule.requiredArticleSku}`,
      )
      await loadAll()
    } catch (err) {
      toast.error('Kunde inte ta bort regel', getErrorMessage(err))
    }
  }

  if (loading && articles.length === 0) {
    return <PageSkeleton />
  }

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Lagerdata kunde inte hämtas"
          message={error}
          onRetry={() => void loadAll()}
        />
      )}

      {/* Symmetrical 4-Column Metric Strip */}
      <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-2 divide-y divide-[#E5E7E5] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Aktiva artiklar
            </p>
            <p className="mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {stats.totalCount}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              {categories.length} materialkategorier
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Under beställningspunkt
            </p>
            <p
              className={`mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap tabular-nums ${
                stats.lowStock > 0 ? 'text-[#B91C1C]' : 'text-[#111827]'
              }`}
            >
              {stats.lowStock}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Kräver påfyllning / inleverans
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Totalt lagervärde
            </p>
            <p className="mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {formatSek(stats.totalValue)}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Fysiskt saldo i centrallager
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
              Regler &amp; SDB/PPE
            </p>
            <p className="mt-1.5 text-[24px] leading-tight font-bold whitespace-nowrap text-[#111827] tabular-nums">
              {rules.length} / {stats.sdbCount}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Tillbehörsregler · SDB-artiklar
            </p>
          </div>
        </div>
      </section>

      {/* Flush Tabs + Forest Petrol CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('articles')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'articles'
                ? 'border-[#134E4A] font-semibold text-[#0F3F3C]'
                : 'border-transparent text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Artikelregister ({articles.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'rules'
                ? 'border-[#134E4A] font-semibold text-[#0F3F3C]'
                : 'border-transparent text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            AI-tillbehörsregler ({rules.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('movements')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'movements'
                ? 'border-[#134E4A] font-semibold text-[#0F3F3C]'
                : 'border-transparent text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Lagertransaktioner ({movements.length})
          </button>
        </div>

        <div className="pb-2">
          {activeTab === 'articles' && (
            <button
              type="button"
              onClick={openCreateArticle}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C]"
            >
              <Plus className="h-3.5 w-3.5" />
              Ny artikel
            </button>
          )}
          {activeTab === 'rules' && (
            <button
              type="button"
              onClick={() => {
                if (articles.length >= 2) {
                  setRuleSourceId((prev) => prev || articles[0].id)
                  setRuleRequiredId((prev) => prev || articles[1].id)
                }
                setShowRuleDrawer(true)
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C]"
            >
              <Plus className="h-3.5 w-3.5" />
              Ny AI-regel
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ARTICLES */}
      {activeTab === 'articles' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Sök SKU, artikelnamn, dimension eller hyllplats…"
                className="h-8 w-full rounded-[5px] border border-[#CFD5D2] bg-white pr-3 pl-8 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#134E4A] focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
            >
              <option value="">Alla kategorier</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={envFilter}
              onChange={(e) =>
                setEnvFilter(e.target.value as ArticleEnvironmentClass | '')
              }
              className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
            >
              <option value="">Alla miljöklasser</option>
              <option value="Inomhus">Inomhus</option>
              <option value="Utomhus">Utomhus</option>
              <option value="Alla">Alla miljöer</option>
            </select>

            <button
              type="button"
              onClick={() => setLowStockOnly((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                lowStockOnly
                  ? 'border-[#E5B8B8] bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#CFD5D2] bg-white text-[#374151] hover:bg-[#F3F4F2]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Endast lågt saldo ({stats.lowStock})
            </button>
          </div>

          {filteredArticles.length === 0 ? (
            <EmptyState
              icon={<Package className="h-4 w-4" />}
              title="Inga artiklar matchar filtret"
              description="Justera sökning, kategori eller lågt-saldo-filtret."
            />
          ) : (
            <div className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                    <tr>
                      <th className="px-4 py-2.5">Artikel &amp; SKU</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">Hylla</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        I lager
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Reserverat
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Ledigt / Min
                      </th>
                      <th className="px-3 py-2.5">Miljö &amp; KMA</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        À-pris
                      </th>
                      <th className="px-4 py-2.5 text-right whitespace-nowrap">
                        Åtgärd
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBE8]">
                    {filteredArticles.map((art) => {
                      const fillPct =
                        art.minStockLevel > 0
                          ? Math.min(
                              100,
                              Math.max(
                                4,
                                Math.round(
                                  (art.availableQuantity /
                                    (art.minStockLevel * 2)) *
                                    100,
                                ),
                              ),
                            )
                          : 100
                      return (
                        <tr
                          key={art.id}
                          className={
                            !art.isActive
                              ? 'bg-[#F7F8F7] opacity-60'
                              : 'hover:bg-[#F7F8F7]'
                          }
                        >
                          <td className="px-4 py-2.5 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <CodeBadge>{art.sku}</CodeBadge>
                              <span className="font-medium text-[#111827]">
                                {art.name}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#6B7280]">
                              {art.category}
                              {art.dimensionMm ? ` · ${art.dimensionMm}` : ''} ·{' '}
                              <span className="whitespace-nowrap tabular-nums">
                                {formatWeight(art.weightKg)}/{art.unit}
                              </span>
                            </p>
                          </td>
                          <td className="px-3 py-2.5 align-top whitespace-nowrap">
                            <ShelfBadge location={art.shelfLocation} />
                          </td>
                          <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#374151] tabular-nums">
                            {formatNumber(art.stockQuantity)} {art.unit}
                          </td>
                          <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#6B7280] tabular-nums">
                            {formatNumber(art.reservedQuantity)} {art.unit}
                          </td>
                          <td className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
                            <div>
                              <span
                                className={`font-semibold ${
                                  art.isLowStock
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#111827]'
                                }`}
                              >
                                {formatNumber(art.availableQuantity)}
                              </span>
                              <span className="text-[#6B7280]">
                                {' '}
                                / {formatNumber(art.minStockLevel)} {art.unit}
                              </span>
                            </div>
                            <div className="mt-1 ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-[#E5E7E5]">
                              <div
                                className={`h-full rounded-full ${
                                  art.isLowStock
                                    ? 'bg-[#B91C1C]'
                                    : 'bg-[#134E4A]'
                                }`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#4B5563]">
                              <span className="whitespace-nowrap">
                                {ARTICLE_ENV_CLASS_LABELS[art.environmentClass]}
                              </span>
                              <span className="text-[#D1D5DB]">·</span>
                              <span className="whitespace-nowrap">
                                {art.ecoCertification}
                              </span>
                              {art.requiresSafetyDataSheet && (
                                <span className="font-mono text-[10.5px] font-medium whitespace-nowrap text-[#374151]">
                                  · SDB
                                </span>
                              )}
                              {art.requiresPpe && (
                                <span className="font-mono text-[10.5px] font-semibold whitespace-nowrap text-[#B45309]">
                                  · PPE
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right align-top font-medium whitespace-nowrap text-[#111827] tabular-nums">
                            {formatSek(art.unitPriceSek)}
                          </td>
                          <td className="px-4 py-2.5 text-right align-top whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openRestock(art)}
                                className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#CFD5D2] bg-white px-2 text-[11px] font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2]"
                              >
                                <ArrowDownToLine className="h-3 w-3 text-[#134E4A]" />
                                Inleverans
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditArticle(art)}
                                title="Redigera artikel"
                                aria-label={`Redigera ${art.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#CFD5D2] bg-white text-[#4B5563] hover:bg-[#F3F4F2] hover:text-[#111827]"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI ACCESSORY RULES */}
      {activeTab === 'rules' && (
        <div className="space-y-3.5">
          <p className="text-xs text-[#4B5563]">
            Deterministiska regler som automatiskt utvärderas vid granskning av
            plocklistor (obligatoriska tillbehör, fästdon, skyddsutrustning och
            inkompatibla kombinationer).
          </p>

          {rules.length === 0 ? (
            <EmptyState
              icon={<SlidersHorizontal className="h-4 w-4" />}
              title="Inga AI-tillbehörsregler konfigurerade"
              description="Skapa en tillbehörs- eller skyddsregel så aktiveras den omedelbart vid granskning."
            />
          ) : (
            <div className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                    <tr>
                      <th className="px-4 py-2.5">Källartikel (Trigger)</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">
                        Regeltyp
                      </th>
                      <th className="px-3 py-2.5">Krävd / Relaterad artikel</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Kvot / Min
                      </th>
                      <th className="px-3 py-2.5">Beskrivning</th>
                      <th className="w-10 px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBE8]">
                    {rules.map((rule) => (
                      <tr key={rule.id} className="hover:bg-[#F7F8F7]">
                        <td className="px-4 py-2.5">
                          <CodeBadge>{rule.sourceArticleSku}</CodeBadge>
                          <p className="mt-0.5 font-medium text-[#111827]">
                            {rule.sourceArticleName}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <AccessoryRuleTypeBadge ruleType={rule.ruleType} />
                        </td>
                        <td className="px-3 py-2.5">
                          <CodeBadge>{rule.requiredArticleSku}</CodeBadge>
                          <p className="mt-0.5 font-medium text-[#111827]">
                            {rule.requiredArticleName}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                          <p className="font-mono font-medium text-[#111827]">
                            × {formatNumber(rule.quantityRatio)}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            Min {formatNumber(rule.minQuantity)}
                          </p>
                        </td>
                        <td className="max-w-xs px-3 py-2.5 text-[#4B5563]">
                          {rule.description}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteRule(rule)}
                            title="Ta bort regel"
                            className="rounded p-1 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STOCK MOVEMENTS */}
      {activeTab === 'movements' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={movementTypeFilter}
              onChange={(e) =>
                setMovementTypeFilter(e.target.value as StockMovementType | '')
              }
              className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
            >
              <option value="">Alla transaktionstyper</option>
              {MOVEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {STOCK_MOVEMENT_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              value={movementArticleFilter}
              onChange={(e) =>
                setMovementArticleFilter(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
              className="h-8 min-w-[220px] rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
            >
              <option value="">Alla artiklar</option>
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.sku} — {a.name}
                </option>
              ))}
            </select>
          </div>

          {movements.length === 0 ? (
            <EmptyState
              icon={<History className="h-4 w-4" />}
              title="Inga lagertransaktioner hittades"
              description="Inleveranser, reservationer, uttag och returer bokförs automatiskt här."
            />
          ) : (
            <div className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                    <tr>
                      <th className="px-3 py-2.5 whitespace-nowrap">
                        Typ &amp; Tid
                      </th>
                      <th className="px-3 py-2.5">Artikel &amp; Plocklista</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Förändring
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        Saldo
                      </th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">
                        À-pris
                      </th>
                      <th className="min-w-[240px] px-3 py-2.5">
                        Utförd av &amp; Notering
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBE8]">
                    {movements.map((mv) => (
                      <tr
                        key={mv.id}
                        className="align-top transition-colors hover:bg-[#F7F8F7]"
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <StockMovementBadge type={mv.movementType} />
                          <p className="mt-1 text-[11px] text-[#6B7280] tabular-nums">
                            {formatShortDateTime(mv.createdAt)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <CodeBadge>{mv.articleSku}</CodeBadge>
                            <span className="font-medium text-[#111827]">
                              {mv.articleName}
                            </span>
                          </div>
                          {mv.picklistNumber && (
                            <p className="mt-0.5 text-[11px] text-[#6B7280]">
                              Plocklista:{' '}
                              <span className="font-mono text-[#374151]">
                                {mv.picklistNumber}
                              </span>
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold whitespace-nowrap tabular-nums">
                          <span
                            className={
                              mv.quantityDelta > 0
                                ? 'text-[#134E4A]'
                                : mv.quantityDelta < 0
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#4B5563]'
                            }
                          >
                            {mv.quantityDelta > 0 ? '+' : ''}
                            {formatNumber(mv.quantityDelta)} {mv.unit}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap text-[#111827] tabular-nums">
                          {formatNumber(mv.resultingStock)} {mv.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-[#4B5563] tabular-nums">
                          {formatSek(mv.unitCostSek)}
                        </td>
                        <td className="min-w-[240px] px-3 py-2.5">
                          <p className="font-medium whitespace-nowrap text-[#111827]">
                            {mv.performedBy}
                          </p>
                          {mv.note && (
                            <p className="mt-0.5 text-[11.5px] leading-snug text-[#6B7280]">
                              {mv.note}
                            </p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Restock Drawer */}
      <Drawer
        open={restockTarget !== null}
        onClose={() => setRestockTarget(null)}
        title="Registrera inleverans"
        subtitle={
          restockTarget
            ? `${restockTarget.sku} — ${restockTarget.name} (Saldo: ${formatNumber(restockTarget.stockQuantity)} ${restockTarget.unit})`
            : undefined
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRestockTarget(null)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="restock-form"
              disabled={restockBusy}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              {restockBusy ? 'Bokför…' : 'Bekräfta inleverans'}
            </button>
          </>
        }
      >
        <form
          id="restock-form"
          onSubmit={(e) => void handleRestockSubmit(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Antal ({restockTarget?.unit}) *
              </label>
              <input
                type="number"
                required
                min="0.1"
                step="any"
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs font-semibold tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Inköpspris (kr / {restockTarget?.unit})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={restockUnitCost}
                onChange={(e) => setRestockUnitCost(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Leverantör / Följesedelnotering
            </label>
            <input
              type="text"
              value={restockNote}
              onChange={(e) => setRestockNote(e.target.value)}
              placeholder="t.ex. Beijer Byggmaterial, följesedel #88412"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </form>
      </Drawer>

      {/* Create / Edit Article Drawer */}
      <Drawer
        open={articleDrawerMode !== null}
        onClose={() => setArticleDrawerMode(null)}
        title={
          articleDrawerMode === 'create'
            ? 'Ny lagerartikel'
            : `Redigera ${editingArticle?.sku ?? ''}`
        }
        subtitle="Artikelmetadata, hyllplats, miljöcertifiering samt SDB/PPE-krav"
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setArticleDrawerMode(null)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="article-form"
              disabled={savingArticle}
              className="rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              {savingArticle ? 'Sparar…' : 'Spara artikel'}
            </button>
          </>
        }
      >
        <form
          id="article-form"
          onSubmit={(e) => void handleSaveArticle(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                SKU / Artikelnummer *
              </label>
              <input
                type="text"
                required
                value={artForm.sku}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, sku: e.target.value }))
                }
                placeholder="GIPS-STD-13"
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 font-mono text-xs uppercase focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#374151]">
                Artikelnamn *
              </label>
              <input
                type="text"
                required
                value={artForm.name}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, name: e.target.value }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Kategori *
              </label>
              <input
                type="text"
                required
                value={artForm.category}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, category: e.target.value }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Enhet *
              </label>
              <input
                type="text"
                required
                value={artForm.unit}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, unit: e.target.value }))
                }
                placeholder="st, fpk, rulle"
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                À-pris (kr) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={artForm.unitPriceSek}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, unitPriceSek: e.target.value }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Vikt (kg) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={artForm.weightKg}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, weightKg: e.target.value }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {articleDrawerMode === 'create' && (
              <div>
                <label className="block text-xs font-medium text-[#374151]">
                  Ingående saldo *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={artForm.stockQuantity}
                  onChange={(e) =>
                    setArtForm((p) => ({ ...p, stockQuantity: e.target.value }))
                  }
                  className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Miniminivå *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={artForm.minStockLevel}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, minStockLevel: e.target.value }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Hyllplats *
              </label>
              <input
                type="text"
                required
                value={artForm.shelfLocation}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, shelfLocation: e.target.value }))
                }
                placeholder="A-01-01"
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 font-mono text-xs uppercase focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Dimension
              </label>
              <input
                type="text"
                value={artForm.dimensionMm}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, dimensionMm: e.target.value }))
                }
                placeholder="t.ex. 32mm"
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Miljöklassning
              </label>
              <select
                value={artForm.environmentClass}
                onChange={(e) =>
                  setArtForm((p) => ({
                    ...p,
                    environmentClass: e.target.value as ArticleEnvironmentClass,
                  }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              >
                <option value="Inomhus">Inomhus</option>
                <option value="Utomhus">Utomhus</option>
                <option value="Alla">Alla miljöer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Miljöcertifiering
              </label>
              <select
                value={artForm.ecoCertification}
                onChange={(e) =>
                  setArtForm((p) => ({
                    ...p,
                    ecoCertification: e.target.value as EcoCertification,
                  }))
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              >
                {ECO_CERTIFICATIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[#E5E8E5] pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={artForm.requiresSafetyDataSheet}
                  onChange={(e) =>
                    setArtForm((p) => ({
                      ...p,
                      requiresSafetyDataSheet: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-[#CFD5D2] accent-[#134E4A]"
                />
                Kräver säkerhetsdatablad (SDB)
              </label>
              {artForm.requiresSafetyDataSheet && (
                <input
                  type="text"
                  value={artForm.safetyDataSheetCode}
                  onChange={(e) =>
                    setArtForm((p) => ({
                      ...p,
                      safetyDataSheetCode: e.target.value,
                    }))
                  }
                  placeholder="SDB-kod t.ex. SDB-FOG-01"
                  className="w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-1.5 font-mono text-xs"
                />
              )}
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={artForm.requiresPpe}
                  onChange={(e) =>
                    setArtForm((p) => ({ ...p, requiresPpe: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-[#CFD5D2] accent-[#134E4A]"
                />
                Kräver personlig skyddsutrustning (PPE)
              </label>
              {artForm.requiresPpe && (
                <input
                  type="text"
                  value={artForm.recommendedPpeSku}
                  onChange={(e) =>
                    setArtForm((p) => ({
                      ...p,
                      recommendedPpeSku: e.target.value,
                    }))
                  }
                  placeholder="PPE SKU t.ex. PPE-ANDNING-P3"
                  className="w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-1.5 font-mono text-xs"
                />
              )}
            </div>
          </div>

          {articleDrawerMode === 'edit' && (
            <div className="grid grid-cols-1 gap-3 border-t border-[#E5E8E5] pt-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#374151]">
                  Inventeringsjustering (+/− delta, valfritt)
                </label>
                <input
                  type="number"
                  step="any"
                  value={artForm.stockAdjustmentDelta}
                  onChange={(e) =>
                    setArtForm((p) => ({
                      ...p,
                      stockAdjustmentDelta: e.target.value,
                    }))
                  }
                  placeholder="t.ex. -2 eller +5"
                  className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#374151]">
                  Orsak för saldojustering
                </label>
                <input
                  type="text"
                  value={artForm.adjustmentNote}
                  onChange={(e) =>
                    setArtForm((p) => ({
                      ...p,
                      adjustmentNote: e.target.value,
                    }))
                  }
                  placeholder="t.ex. Inventering april 2026"
                  className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          )}
        </form>
      </Drawer>

      {/* Create AI Accessory Rule Drawer */}
      <Drawer
        open={showRuleDrawer}
        onClose={() => setShowRuleDrawer(false)}
        title="Ny AI-tillbehörsregel"
        subtitle="Utvärderas automatiskt av regelmotorn vid granskning"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowRuleDrawer(false)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="create-rule-form"
              disabled={savingRule || !ruleDesc.trim()}
              className="rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              {savingRule ? 'Sparar…' : 'Aktivera regel'}
            </button>
          </>
        }
      >
        <form
          id="create-rule-form"
          onSubmit={(e) => void handleCreateRule(e)}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Källartikel (trigger) *
            </label>
            <select
              value={ruleSourceId}
              onChange={(e) => setRuleSourceId(Number(e.target.value))}
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.sku} — {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Krävd / relaterad artikel *
            </label>
            <select
              value={ruleRequiredId}
              onChange={(e) => setRuleRequiredId(Number(e.target.value))}
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.sku} — {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Regeltyp
              </label>
              <select
                value={ruleType}
                onChange={(e) =>
                  setRuleType(e.target.value as AccessoryRuleType)
                }
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              >
                {RULE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {ACCESSORY_RULE_TYPE_LABELS[rt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Kvot (t.ex. 0.05)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={ruleRatio}
                onChange={(e) => setRuleRatio(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Minsta antal
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={ruleMinQty}
                onChange={(e) => setRuleMinQty(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Regelförklaring (visas i granskningen) *
            </label>
            <textarea
              rows={3}
              required
              value={ruleDesc}
              onChange={(e) => setRuleDesc(e.target.value)}
              placeholder="t.ex. 1 förpackning gipsskruv krävs per 20 gipsskivor."
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </form>
      </Drawer>
    </div>
  )
}
