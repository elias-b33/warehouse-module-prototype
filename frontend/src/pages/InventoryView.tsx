import {
  AlertTriangle,
  ArrowDownToLine,
  Edit3,
  FileText,
  HardHat,
  History,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from '../components/ui/Modal'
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
  formatDateTime,
  formatNumber,
  formatSek,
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

  // Data
  const [articles, setArticles] = useState<ArticleDto[]>([])
  const [rules, setRules] = useState<AccessoryRuleDto[]>([])
  const [movements, setMovements] = useState<StockMovementDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Article Filters
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [envFilter, setEnvFilter] = useState<ArticleEnvironmentClass | ''>('')
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStockOnly)

  // Movement Filters
  const [movementTypeFilter, setMovementTypeFilter] = useState<
    StockMovementType | ''
  >('')
  const [movementArticleFilter, setMovementArticleFilter] = useState<
    number | ''
  >('')

  // Restock Modal
  const [restockTarget, setRestockTarget] = useState<ArticleDto | null>(null)
  const [restockQty, setRestockQty] = useState('25')
  const [restockUnitCost, setRestockUnitCost] = useState('')
  const [restockNote, setRestockNote] = useState('')
  const [restockBusy, setRestockBusy] = useState(false)

  // Create / Edit Article Modal
  const [articleModalMode, setArticleModalMode] = useState<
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

  // Create Accessory Rule Modal
  const [showRuleModal, setShowRuleModal] = useState(false)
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
        `Inleverans registrerad (+${formatNumber(qty)} ${res.article.unit})`,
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
    setArticleModalMode('create')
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
    setArticleModalMode('edit')
  }

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingArticle(true)
    try {
      if (articleModalMode === 'create') {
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
          `${created.name} upplagd på hyllplats ${created.shelfLocation}.`,
        )
      } else if (articleModalMode === 'edit' && editingArticle) {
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
          delta ? `Saldojustering (${delta > 0 ? '+' : ''}${delta}) bokförd.` : undefined,
        )
      }
      setArticleModalMode(null)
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
        'Ny AI-tillbehörsregel sparad',
        `${created.sourceArticleSku} → ${created.requiredArticleSku} aktiverad i regelmotorn.`,
      )
      setShowRuleModal(false)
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

      {/* Top Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Aktiva artiklar</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Fördelade på {categories.length} kategorier
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Lågt lagersaldo</p>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              stats.lowStock > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {stats.lowStock}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Under beställningspunkt
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Totalt lagervärde
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatSek(stats.totalValue)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Fysiskt saldo i centrallager
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Aktiva AI-regler &amp; SDB
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-600 tabular-nums">
            {rules.length} / {stats.sdbCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Tillbehörsregler · SDB/PPE-artiklar
          </p>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('articles')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'articles'
                ? 'border-amber-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="h-4 w-4" />
            Artikelregister ({articles.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'rules'
                ? 'border-amber-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            AI-tillbehörsregler ({rules.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('movements')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === 'movements'
                ? 'border-amber-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="h-4 w-4" />
            Lagertransaktioner ({movements.length})
          </button>
        </div>

        <div className="pb-2">
          {activeTab === 'articles' && (
            <button
              type="button"
              onClick={openCreateArticle}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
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
                setShowRuleModal(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Plus className="h-4 w-4" />
              Ny AI-regel
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ARTICLES */}
      {activeTab === 'articles' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Sök SKU, artikelnamn, dimension eller hyllplats..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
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
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Alla miljöklasser</option>
              <option value="Inomhus">Inomhus</option>
              <option value="Utomhus">Utomhus</option>
              <option value="Alla">Alla miljöer</option>
            </select>

            <button
              type="button"
              onClick={() => setLowStockOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                lowStockOnly
                  ? 'border-red-300 bg-red-50 text-red-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Endast lågt saldo ({stats.lowStock})
            </button>
          </div>

          {filteredArticles.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" />}
              title="Inga artiklar matchar filtret"
              description="Justera sökning, kategori eller lågt-saldo-filtret."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Artikel &amp; SKU</th>
                      <th className="px-4 py-3">Kategori &amp; Hylla</th>
                      <th className="px-4 py-3 text-right">I lager</th>
                      <th className="px-4 py-3 text-right">Reserverat</th>
                      <th className="px-4 py-3 text-right">Ledigt saldo</th>
                      <th className="px-4 py-3">Miljö &amp; KMA</th>
                      <th className="px-4 py-3 text-right">Pris / Vikt</th>
                      <th className="px-4 py-3 text-right">Åtgärder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredArticles.map((art) => (
                      <tr
                        key={art.id}
                        className={
                          !art.isActive
                            ? 'bg-slate-50/70 opacity-60'
                            : art.isLowStock
                              ? 'bg-red-50/25 hover:bg-red-50/40'
                              : 'hover:bg-slate-50/80'
                        }
                      >
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <CodeBadge>{art.sku}</CodeBadge>
                            {art.dimensionMm && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                {art.dimensionMm}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-semibold text-slate-900">
                            {art.name}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-slate-700">
                            {art.category}
                          </p>
                          <div className="mt-1">
                            <ShelfBadge location={art.shelfLocation} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right align-top font-medium text-slate-700 tabular-nums">
                          {formatNumber(art.stockQuantity)} {art.unit}
                        </td>
                        <td className="px-4 py-3 text-right align-top text-amber-700 tabular-nums">
                          {formatNumber(art.reservedQuantity)} {art.unit}
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          <span
                            className={`text-sm font-bold ${
                              art.isLowStock
                                ? 'text-red-600'
                                : 'text-emerald-700'
                            }`}
                          >
                            {formatNumber(art.availableQuantity)} {art.unit}
                          </span>
                          <p className="text-[10px] text-slate-500">
                            Min: {formatNumber(art.minStockLevel)} {art.unit}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              {ARTICLE_ENV_CLASS_LABELS[art.environmentClass]}
                            </span>
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                              {art.ecoCertification}
                            </span>
                            {art.requiresSafetyDataSheet && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-orange-50 px-1.5 py-0.5 font-mono text-[10px] text-orange-900">
                                <FileText className="h-2.5 w-2.5" />
                                SDB
                              </span>
                            )}
                            {art.requiresPpe && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-900">
                                <HardHat className="h-2.5 w-2.5" />
                                PPE
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          <p className="font-semibold text-slate-900">
                            {formatSek(art.unitPriceSek)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatWeight(art.weightKg)} / {art.unit}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRestock(art)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              <ArrowDownToLine className="h-3 w-3" />
                              Inleverans
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditArticle(art)}
                              title="Redigera artikel"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </div>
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

      {/* TAB 2: AI ACCESSORY RULES */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
            <p className="font-semibold">
              Konfigurerbara domänregler för Hybrid AI-granskningsmotorn
            </p>
            <p className="mt-1 text-amber-900">
              Reglerna nedan styr deterministiska kontroller av obligatoriska
              tillbehör, fästdon, skyddsutrustning (PPE) och inkompatibla
              kombinationer med exakt kvotberäkning vid varje AI-granskning.
            </p>
          </div>

          {rules.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="Inga AI-tillbehörsregler konfigurerade"
              description="Skapa din första tillbehörs- eller skyddsregel så aktiveras den omedelbart vid AI-granskning."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Källartikel (Trigger)</th>
                      <th className="px-4 py-3">Regeltyp</th>
                      <th className="px-4 py-3">Krävd / Relaterad artikel</th>
                      <th className="px-4 py-3 text-right">Kvot / Min</th>
                      <th className="px-4 py-3">Beskrivning</th>
                      <th className="px-4 py-3 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rules.map((rule) => (
                      <tr key={rule.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <CodeBadge>{rule.sourceArticleSku}</CodeBadge>
                          <p className="mt-1 font-medium text-slate-900">
                            {rule.sourceArticleName}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <AccessoryRuleTypeBadge ruleType={rule.ruleType} />
                        </td>
                        <td className="px-4 py-3">
                          <CodeBadge>{rule.requiredArticleSku}</CodeBadge>
                          <p className="mt-1 font-medium text-slate-900">
                            {rule.requiredArticleName}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <p className="font-semibold text-slate-900">
                            × {formatNumber(rule.quantityRatio)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Min: {formatNumber(rule.minQuantity)}
                          </p>
                        </td>
                        <td className="max-w-xs px-4 py-3 text-slate-600">
                          {rule.description}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteRule(rule)}
                            title="Ta bort AI-regel"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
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

      {/* TAB 3: STOCK MOVEMENTS AUDIT LEDGER */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <select
              value={movementTypeFilter}
              onChange={(e) =>
                setMovementTypeFilter(e.target.value as StockMovementType | '')
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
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
              className="min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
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
              icon={<History className="h-5 w-5" />}
              title="Inga lagertransaktioner hittades"
              description="Inleveranser, reservationer, uttag och returer loggas automatiskt här."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Tidpunkt</th>
                      <th className="px-4 py-3">Typ</th>
                      <th className="px-4 py-3">Artikel</th>
                      <th className="px-4 py-3">Plocklista</th>
                      <th className="px-4 py-3 text-right">Förändring</th>
                      <th className="px-4 py-3 text-right">Saldo efter</th>
                      <th className="px-4 py-3 text-right">Á-kostnad</th>
                      <th className="px-4 py-3">Utförd av &amp; Notering</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {movements.map((mv) => (
                      <tr key={mv.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">
                          {formatDateTime(mv.createdAt)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StockMovementBadge type={mv.movementType} />
                        </td>
                        <td className="px-4 py-2.5">
                          <CodeBadge>{mv.articleSku}</CodeBadge>
                          <p className="mt-0.5 text-slate-800">
                            {mv.articleName}
                          </p>
                        </td>
                        <td className="px-4 py-2.5">
                          {mv.picklistNumber ? (
                            <CodeBadge>{mv.picklistNumber}</CodeBadge>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                          <span
                            className={
                              mv.quantityDelta > 0
                                ? 'text-emerald-700'
                                : mv.quantityDelta < 0
                                  ? 'text-red-700'
                                  : 'text-slate-600'
                            }
                          >
                            {mv.quantityDelta > 0 ? '+' : ''}
                            {formatNumber(mv.quantityDelta)} {mv.unit}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-800 tabular-nums">
                          {formatNumber(mv.resultingStock)} {mv.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                          {formatSek(mv.unitCostSek)}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-800">
                            {mv.performedBy}
                          </p>
                          {mv.note && (
                            <p className="text-[11px] text-slate-500">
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

      {/* Restock Modal */}
      <Modal
        open={restockTarget !== null}
        onClose={() => setRestockTarget(null)}
        title="Registrera inleverans till lager"
        subtitle={
          restockTarget
            ? `${restockTarget.sku} — ${restockTarget.name} (Nuvarande saldo: ${formatNumber(restockTarget.stockQuantity)} ${restockTarget.unit})`
            : undefined
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRestockTarget(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="restock-form"
              disabled={restockBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <ArrowDownToLine className="h-4 w-4" />
              {restockBusy ? 'Bokför inleverans…' : 'Bekräfta inleverans'}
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
              <label className="block text-xs font-semibold text-slate-700">
                Antal ({restockTarget?.unit}) *
              </label>
              <input
                type="number"
                required
                min="0.1"
                step="any"
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold tabular-nums focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Inköpspris (kr / {restockTarget?.unit})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={restockUnitCost}
                onChange={(e) => setRestockUnitCost(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Leverantör / Följesedelnotering
            </label>
            <input
              type="text"
              value={restockNote}
              onChange={(e) => setRestockNote(e.target.value)}
              placeholder="t.ex. Beijer Byggmaterial, följesedel #88412"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </form>
      </Modal>

      {/* Create / Edit Article Modal */}
      <Modal
        open={articleModalMode !== null}
        onClose={() => setArticleModalMode(null)}
        title={
          articleModalMode === 'create'
            ? 'Lägg upp ny lagerartikel'
            : `Redigera artikel ${editingArticle?.sku ?? ''}`
        }
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setArticleModalMode(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="article-form"
              disabled={savingArticle}
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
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
              <label className="block text-xs font-semibold text-slate-700">
                SKU / Artikelnummer *
              </label>
              <input
                type="text"
                required
                value={artForm.sku}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, sku: e.target.value }))
                }
                placeholder="t.ex. GIPS-STD-13"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Artikelnamn *
              </label>
              <input
                type="text"
                required
                value={artForm.name}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, name: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Kategori *
              </label>
              <input
                type="text"
                required
                value={artForm.category}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, category: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Enhet *
              </label>
              <input
                type="text"
                required
                value={artForm.unit}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, unit: e.target.value }))
                }
                placeholder="st, fpk, rulle, l"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Á-pris (kr) *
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
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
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
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {articleModalMode === 'create' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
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
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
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
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Dimension (valfritt)
              </label>
              <input
                type="text"
                value={artForm.dimensionMm}
                onChange={(e) =>
                  setArtForm((p) => ({ ...p, dimensionMm: e.target.value }))
                }
                placeholder="t.ex. 32mm eller 13mm"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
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
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              >
                <option value="Inomhus">Inomhus</option>
                <option value="Utomhus">Utomhus</option>
                <option value="Alla">Alla miljöer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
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
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              >
                {ECO_CERTIFICATIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={artForm.requiresSafetyDataSheet}
                  onChange={(e) =>
                    setArtForm((p) => ({
                      ...p,
                      requiresSafetyDataSheet: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-amber-600"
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
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                />
              )}
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={artForm.requiresPpe}
                  onChange={(e) =>
                    setArtForm((p) => ({ ...p, requiresPpe: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-amber-600"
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
                  placeholder="Rekommenderad PPE SKU t.ex. PPE-ANDNING-P3"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                />
              )}
            </div>
          </div>

          {articleModalMode === 'edit' && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Inventeringsjustering (+/- delta, valfritt)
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
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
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
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* Create AI Accessory Rule Modal */}
      <Modal
        open={showRuleModal}
        onClose={() => setShowRuleModal(false)}
        title="Skapa ny AI-tillbehörsregel"
        subtitle="Regeln utvärderas automatiskt av Hybrid AI-granskningsmotorn"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowRuleModal(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="create-rule-form"
              disabled={savingRule || !ruleDesc.trim()}
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {savingRule ? 'Sparar…' : 'Aktivera AI-regel'}
            </button>
          </>
        }
      >
        <form
          id="create-rule-form"
          onSubmit={(e) => void handleCreateRule(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                När denna källartikel finns på plocklistan *
              </label>
              <select
                value={ruleSourceId}
                onChange={(e) => setRuleSourceId(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              >
                {articles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.sku} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Kräv / kontrollera relaterad artikel *
              </label>
              <select
                value={ruleRequiredId}
                onChange={(e) => setRuleRequiredId(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              >
                {articles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.sku} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Regeltyp
              </label>
              <select
                value={ruleType}
                onChange={(e) =>
                  setRuleType(e.target.value as AccessoryRuleType)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              >
                {RULE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {ACCESSORY_RULE_TYPE_LABELS[rt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Kvot (t.ex. 0.05 = 1 per 20)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={ruleRatio}
                onChange={(e) => setRuleRatio(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Minsta antal
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={ruleMinQty}
                onChange={(e) => setRuleMinQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Regelförklaring (visas i AI-granskningen) *
            </label>
            <textarea
              rows={2}
              required
              value={ruleDesc}
              onChange={(e) => setRuleDesc(e.target.value)}
              placeholder="t.ex. 1 förpackning gipsskruv krävs per 20 gipsskivor för komplett montage."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
