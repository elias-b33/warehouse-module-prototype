import {
  AlertTriangle,
  HelpCircle,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CodeBadge } from '../ui/StatusBadge'
import {
  ARTICLE_ENV_CLASS_LABELS,
  formatNumber,
  formatSafetyDataSheetCode,
  formatSek,
  formatWeight,
} from '../../lib/format'
import type {
  ArticleDto,
  PicklistDetailDto,
  PicklistItemDto,
} from '../../types/api'
import {
  ECO_CERT_EXPLANATIONS,
  ENV_CLASS_EXPLANATIONS,
  PPE_EXPLANATION,
  SDB_EXPLANATION,
} from './picklistWorkflow'
import {
  btnSmallPrimary,
  btnSmallSecondary,
  focusRing,
  inputBase,
} from './picklistStyles'

interface PicklistItemsSectionProps {
  picklist: PicklistDetailDto
  articles: ArticleDto[]
  canEditLines: boolean
  onAddItem: (
    articleId: number,
    quantity: number,
    notes?: string | null,
  ) => Promise<boolean>
  onUpdateQuantity: (item: PicklistItemDto, quantity: number) => Promise<boolean>
  onDeleteItem: (item: PicklistItemDto) => Promise<boolean>
}

interface RemovedLine {
  articleId: number
  articleName: string
  quantity: number
  unit: string
  notes: string | null
}

type ColumnKey =
  | 'requested'
  | 'available'
  | 'picked'
  | 'delivered'
  | 'returned'
  | 'weight'
  | 'sum'

const COLUMN_INFO: Record<ColumnKey, { label: string; help: string }> = {
  requested: {
    label: 'Antal',
    help: 'Antal som beställs till arbetsplatsen.',
  },
  available: {
    label: 'Ledigt i lager',
    help: 'Antal i lagret som inte redan är reserverat för andra plocklistor.',
  },
  picked: {
    label: 'Plockat',
    help: 'Antal som lagret har plockat hittills.',
  },
  delivered: {
    label: 'Skickat',
    help: 'Antal som skickades till arbetsplatsen och drogs från lagret.',
  },
  returned: {
    label: 'Returnerat',
    help: 'Antal som har lämnats tillbaka till lagret från arbetsplatsen.',
  },
  weight: { label: 'Vikt', help: 'Vikt för beställt antal.' },
  sum: { label: 'Summa', help: 'Materialvärde för beställt antal.' },
}

function ArticleTags({ item }: { item: PicklistItemDto }) {
  const tag =
    'inline-flex cursor-help items-center rounded-[3px] border border-[#E5E8E5] bg-[#F7F8F7] px-1.5 py-px text-[11px] text-[#374151]'
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {item.dimensionMm && (
        <span className={tag} title={`Dimension: ${item.dimensionMm}`}>
          {item.dimensionMm}
        </span>
      )}
      <span className={tag} title={ENV_CLASS_EXPLANATIONS[item.environmentClass]}>
        {ARTICLE_ENV_CLASS_LABELS[item.environmentClass]}
      </span>
      {item.ecoCertification !== 'Ej krav' && (
        <span className={tag} title={ECO_CERT_EXPLANATIONS[item.ecoCertification]}>
          {item.ecoCertification}
        </span>
      )}
      {item.requiresSafetyDataSheet && (
        <span
          className={`${tag} border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]`}
          title={`${SDB_EXPLANATION}${item.safetyDataSheetCode ? ` Dokument: ${item.safetyDataSheetCode}.` : ''}`}
        >
          {formatSafetyDataSheetCode(item.safetyDataSheetCode)}
        </span>
      )}
      {item.requiresPpe && (
        <span
          className={`${tag} border-[#F3D9A4] bg-[#FFFBEB] font-medium text-[#7C2D12]`}
          title={`${PPE_EXPLANATION}${item.recommendedPpeSku ? ` Rekommenderad: ${item.recommendedPpeSku}.` : ''}`}
        >
          Skyddsutrustning krävs
        </span>
      )}
    </div>
  )
}

export function PicklistItemsSection({
  picklist,
  articles,
  canEditLines,
  onAddItem,
  onUpdateQuantity,
  onDeleteItem,
}: PicklistItemsSectionProps) {
  // --- Add article combobox ---
  const [articleSearch, setArticleSearch] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [highlightIdx, setHighlightIdx] = useState(0)
  const [chosenArticle, setChosenArticle] = useState<ArticleDto | null>(null)
  const [addQty, setAddQty] = useState('1')
  const [adding, setAdding] = useState(false)
  const pickerRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // --- Inline quantity editing ---
  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [editingQty, setEditingQty] = useState('')
  const [savingItemId, setSavingItemId] = useState<number | null>(null)

  // --- Delete with undo ---
  const [deletingItemId, setDeletingItemId] = useState<number | null>(null)
  const [removedLine, setRemovedLine] = useState<RemovedLine | null>(null)
  const [restoring, setRestoring] = useState(false)
  const undoTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    },
    [],
  )

  useEffect(() => {
    if (!dropdownOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [dropdownOpen])

  const activeArticles = useMemo(
    () => articles.filter((a) => a.isActive),
    [articles],
  )

  const matchingArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase()
    if (!q) return activeArticles.slice(0, 12)
    return activeArticles
      .filter(
        (a) =>
          a.sku.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.shelfLocation.toLowerCase().includes(q) ||
          (a.dimensionMm?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 12)
  }, [activeArticles, articleSearch])

  const existingLine = chosenArticle
    ? picklist.items.find((i) => i.articleId === chosenArticle.id)
    : undefined
  const addQtyNumber = Number(addQty)
  const addQtyValid = Number.isFinite(addQtyNumber) && addQtyNumber > 0
  const addExceedsStock =
    chosenArticle !== null &&
    addQtyValid &&
    addQtyNumber + (existingLine?.requestedQuantity ?? 0) >
      chosenArticle.availableQuantity

  const chooseArticle = (art: ArticleDto) => {
    setChosenArticle(art)
    setDropdownOpen(false)
    setArticleSearch('')
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chosenArticle || !addQtyValid) return
    setAdding(true)
    const ok = await onAddItem(chosenArticle.id, addQtyNumber)
    setAdding(false)
    if (ok) {
      setChosenArticle(null)
      setAddQty('1')
      searchInputRef.current?.focus()
    }
  }

  const startEditing = (item: PicklistItemDto) => {
    setEditingItemId(item.id)
    setEditingQty(String(item.requestedQuantity))
  }

  const saveEditing = async (item: PicklistItemDto) => {
    const qty = Number(editingQty)
    if (!Number.isFinite(qty) || qty <= 0) return
    if (qty === item.requestedQuantity) {
      setEditingItemId(null)
      return
    }
    setSavingItemId(item.id)
    const ok = await onUpdateQuantity(item, qty)
    setSavingItemId(null)
    if (ok) setEditingItemId(null)
  }

  const handleDelete = async (item: PicklistItemDto) => {
    setDeletingItemId(item.id)
    const ok = await onDeleteItem(item)
    setDeletingItemId(null)
    if (!ok) return
    setRemovedLine({
      articleId: item.articleId,
      articleName: item.articleName,
      quantity: item.requestedQuantity,
      unit: item.unit,
      notes: item.notes,
    })
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    undoTimerRef.current = window.setTimeout(() => setRemovedLine(null), 12000)
  }

  const handleUndo = async () => {
    if (!removedLine) return
    setRestoring(true)
    const ok = await onAddItem(
      removedLine.articleId,
      removedLine.quantity,
      removedLine.notes,
    )
    setRestoring(false)
    if (ok) {
      setRemovedLine(null)
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    }
  }

  const isShipped =
    picklist.status === 'Skickad' || picklist.status === 'Levererad'
  const columns: ColumnKey[] = canEditLines
    ? ['requested', 'available', 'weight', 'sum']
    : isShipped
      ? ['requested', 'delivered', 'returned', 'sum']
      : ['requested', 'picked', 'weight', 'sum']

  const renderQuantityCell = (item: PicklistItemDto) => {
    const isEditing = editingItemId === item.id
    if (isEditing) {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void saveEditing(item)
          }}
          className="inline-flex items-center gap-1"
        >
          <input
            type="number"
            min="0.01"
            step="any"
            autoFocus
            value={editingQty}
            aria-label={`Nytt antal för ${item.articleName} (${item.unit})`}
            onChange={(e) => setEditingQty(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                setEditingItemId(null)
              }
            }}
            className={`h-8 w-20 px-2 text-right font-medium tabular-nums ${inputBase}`}
          />
          <button
            type="submit"
            disabled={savingItemId === item.id}
            className={btnSmallPrimary}
          >
            {savingItemId === item.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              'Spara'
            )}
          </button>
          <button
            type="button"
            onClick={() => setEditingItemId(null)}
            className={btnSmallSecondary}
          >
            Avbryt
          </button>
        </form>
      )
    }
    if (!canEditLines) {
      return (
        <span className="font-medium text-[#111827]">
          {formatNumber(item.requestedQuantity)} {item.unit}
        </span>
      )
    }
    return (
      <button
        type="button"
        onClick={() => startEditing(item)}
        aria-label={`Ändra antal för ${item.articleName}, nu ${formatNumber(item.requestedQuantity)} ${item.unit}`}
        title="Ändra antal"
        className={`group inline-flex min-h-8 items-center gap-1.5 rounded-[4px] px-1.5 font-medium text-[#111827] hover:bg-[#ECEEEB] ${focusRing}`}
      >
        {formatNumber(item.requestedQuantity)} {item.unit}
        <Pencil
          className="h-3 w-3 text-[#6B7280] group-hover:text-[#134E4A]"
          aria-hidden="true"
        />
      </button>
    )
  }

  const renderValue = (item: PicklistItemDto, col: ColumnKey) => {
    switch (col) {
      case 'requested':
        return renderQuantityCell(item)
      case 'available': {
        const shortage = item.requestedQuantity > item.availableQuantity
        return shortage ? (
          <span
            className="inline-flex items-center gap-1 font-medium text-[#B91C1C]"
            title={`Det saknas ${formatNumber(item.requestedQuantity - item.availableQuantity)} ${item.unit} i lagret.`}
          >
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {formatNumber(item.availableQuantity)} {item.unit}
            <span className="sr-only">(för lite i lager)</span>
          </span>
        ) : (
          <span className="text-[#374151]">
            {formatNumber(item.availableQuantity)} {item.unit}
          </span>
        )
      }
      case 'picked': {
        const done = item.pickedQuantity >= item.requestedQuantity
        return (
          <span className={done ? 'font-medium text-[#134E4A]' : 'text-[#374151]'}>
            {formatNumber(item.pickedQuantity)} / {formatNumber(item.requestedQuantity)}{' '}
            {item.unit}
          </span>
        )
      }
      case 'delivered':
        return (
          <span className="text-[#374151]">
            {formatNumber(item.pickedQuantity)} {item.unit}
          </span>
        )
      case 'returned':
        return item.returnedQuantity > 0 ? (
          <span className="font-medium text-[#134E4A]">
            {formatNumber(item.returnedQuantity)} {item.unit}
          </span>
        ) : (
          <span className="text-[#6B7280]">–</span>
        )
      case 'weight':
        return (
          <span className="text-[#4B5563]">{formatWeight(item.lineWeightKg)}</span>
        )
      case 'sum':
        return (
          <span className="font-medium text-[#111827]">
            {formatSek(item.lineCostSek)}
          </span>
        )
    }
  }

  const deleteButton = (item: PicklistItemDto) => (
    <button
      type="button"
      disabled={deletingItemId !== null}
      onClick={() => void handleDelete(item)}
      aria-label={`Ta bort ${item.articleName} från listan`}
      title="Ta bort raden (kan ångras)"
      className={`inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#6B7280] hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-40 ${focusRing}`}
    >
      {deletingItemId === item.id ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Trash2 className="h-3.5 w-3.5" />
      )}
    </button>
  )

  return (
    <section
      aria-labelledby="picklist-rows-title"
      className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9DDD9] px-4 py-3">
        <h3
          id="picklist-rows-title"
          className="text-[13px] font-semibold text-[#111827]"
        >
          Material på listan ({picklist.items.length})
        </h3>
        <span className="text-xs whitespace-nowrap text-[#4B5563] tabular-nums">
          {formatWeight(picklist.totalWeightKg)} ·{' '}
          <strong className="font-semibold text-[#111827]">
            {formatSek(picklist.totalCostSek)}
          </strong>
        </span>
      </div>

      {canEditLines && (
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="flex flex-col gap-2 border-b border-[#D9DDD9] bg-[#F7F8F7] px-4 py-3 sm:flex-row sm:items-start"
        >
          <div ref={pickerRef} className="relative min-w-0 flex-1">
            <label htmlFor="add-article-search" className="sr-only">
              Sök artikel att lägga till
            </label>
            <Search
              className="pointer-events-none absolute top-[11px] left-2.5 h-3.5 w-3.5 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              id="add-article-search"
              ref={searchInputRef}
              type="text"
              role="combobox"
              aria-expanded={dropdownOpen && !chosenArticle}
              aria-controls="add-article-listbox"
              aria-autocomplete="list"
              autoComplete="off"
              value={
                chosenArticle
                  ? `${chosenArticle.sku} — ${chosenArticle.name}`
                  : articleSearch
              }
              onFocus={() => {
                if (!chosenArticle) setDropdownOpen(true)
              }}
              onChange={(e) => {
                setChosenArticle(null)
                setArticleSearch(e.target.value)
                setHighlightIdx(0)
                setDropdownOpen(true)
              }}
              onKeyDown={(e) => {
                if (chosenArticle) return
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setDropdownOpen(true)
                  setHighlightIdx((i) =>
                    Math.min(i + 1, Math.max(0, matchingArticles.length - 1)),
                  )
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setHighlightIdx((i) => Math.max(0, i - 1))
                } else if (e.key === 'Enter' && dropdownOpen) {
                  e.preventDefault()
                  const art = matchingArticles[highlightIdx]
                  if (art) chooseArticle(art)
                } else if (e.key === 'Escape') {
                  e.stopPropagation()
                  setDropdownOpen(false)
                }
              }}
              placeholder="Lägg till material – sök artikelnummer, namn, dimension eller hylla…"
              className={`h-9 w-full pr-3 pl-8 ${inputBase}`}
            />

            {dropdownOpen && !chosenArticle && (
              <ul
                id="add-article-listbox"
                role="listbox"
                className="absolute right-0 left-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-[5px] border border-[#CFD5D2] bg-white shadow-lg"
              >
                {matchingArticles.length === 0 ? (
                  <li className="px-3.5 py-3 text-xs text-[#4B5563]">
                    Inga artiklar matchar ”{articleSearch}”. Prova artikelnummer
                    eller en del av namnet.
                  </li>
                ) : (
                  matchingArticles.map((art, idx) => (
                    <li
                      key={art.id}
                      role="option"
                      aria-selected={idx === highlightIdx}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => chooseArticle(art)}
                      className={`flex cursor-pointer items-center justify-between gap-3 border-b border-[#E8EBE8] px-3.5 py-2 last:border-b-0 ${
                        idx === highlightIdx ? 'bg-[#134E4A]/[0.07]' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <CodeBadge>{art.sku}</CodeBadge>
                          <span className="truncate text-xs font-medium text-[#111827]">
                            {art.name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#4B5563]">
                          Hylla {art.shelfLocation} ·{' '}
                          {ARTICLE_ENV_CLASS_LABELS[art.environmentClass]}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-[11px] tabular-nums">
                        <p
                          className={`font-medium whitespace-nowrap ${
                            art.availableQuantity <= 0
                              ? 'text-[#B91C1C]'
                              : 'text-[#134E4A]'
                          }`}
                        >
                          {formatNumber(art.availableQuantity)} {art.unit} ledigt
                        </p>
                        <p className="whitespace-nowrap text-[#4B5563]">
                          {formatSek(art.unitPriceSek)}/{art.unit}
                        </p>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            )}

            {chosenArticle && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#4B5563]">
                <span>Hylla {chosenArticle.shelfLocation}</span>
                <span className="tabular-nums">
                  {formatNumber(chosenArticle.availableQuantity)}{' '}
                  {chosenArticle.unit} ledigt i lager
                </span>
                <span>
                  {formatSek(chosenArticle.unitPriceSek)}/{chosenArticle.unit}
                </span>
                {existingLine && (
                  <span className="text-[#374151]">
                    Finns redan på listan ({formatNumber(existingLine.requestedQuantity)}{' '}
                    {existingLine.unit}) – antalet läggs till.
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setChosenArticle(null)
                    setArticleSearch('')
                    setDropdownOpen(true)
                    searchInputRef.current?.focus()
                  }}
                  className={`rounded px-1 font-medium text-[#134E4A] hover:underline ${focusRing}`}
                >
                  Välj annan artikel
                </button>
              </div>
            )}
            {addExceedsStock && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#B45309]">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                Mer än det som finns ledigt i lager – listan kan inte godkännas
                förrän lagret fyllts på.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="add-article-qty" className="sr-only">
              Antal
            </label>
            <input
              id="add-article-qty"
              type="number"
              min="0.01"
              step="any"
              value={addQty}
              onChange={(e) => setAddQty(e.target.value)}
              className={`h-9 w-20 px-2.5 text-right font-medium tabular-nums ${inputBase}`}
            />
            <span className="w-8 text-xs text-[#4B5563]">
              {chosenArticle?.unit ?? 'st'}
            </span>
            <button
              type="submit"
              disabled={!chosenArticle || !addQtyValid || adding}
              className={`${btnSmallPrimary} h-9`}
            >
              {adding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Lägg till
            </button>
          </div>
        </form>
      )}

      {removedLine && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9DDD9] bg-[#FFFBEB] px-4 py-2 text-xs text-[#7C2D12]"
        >
          <span>
            <strong className="font-semibold">{removedLine.articleName}</strong>{' '}
            ({formatNumber(removedLine.quantity)} {removedLine.unit}) togs bort
            från listan.
          </span>
          <button
            type="button"
            disabled={restoring}
            onClick={() => void handleUndo()}
            className={btnSmallSecondary}
          >
            {restoring ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Undo2 className="h-3.5 w-3.5" />
            )}
            Ångra
          </button>
        </div>
      )}

      {picklist.items.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#4B5563]">
          <p className="font-medium text-[#111827]">Listan är tom</p>
          <p className="mt-1">
            {canEditLines
              ? 'Sök efter en artikel ovan och lägg till antal för att komma igång.'
              : 'Inga artikelrader finns på den här listan.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#374151]">
                <tr>
                  <th scope="col" className="px-4 py-2 whitespace-nowrap">
                    <abbr
                      title="Lagerplats där artikeln plockas"
                      className="cursor-help no-underline"
                    >
                      Hylla
                    </abbr>
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Artikel
                  </th>
                  {columns.map((col) => (
                    <th
                      key={col}
                      scope="col"
                      className="px-3 py-2 text-right whitespace-nowrap"
                    >
                      <abbr
                        title={COLUMN_INFO[col].help}
                        className="cursor-help no-underline"
                      >
                        {COLUMN_INFO[col].label}
                      </abbr>
                    </th>
                  ))}
                  {canEditLines && (
                    <th scope="col" className="w-10 px-2 py-2">
                      <span className="sr-only">Åtgärder</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBE8]">
                {picklist.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F8F7]">
                    <td className="px-4 py-2.5 align-top font-mono text-[11.5px] whitespace-nowrap text-[#374151]">
                      {item.shelfLocationSnapshot}
                    </td>
                    <td className="px-4 py-2.5 align-top">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="font-medium text-[#111827]">
                          {item.articleName}
                        </span>
                        <CodeBadge className="text-[11px] text-[#4B5563]">
                          {item.articleSku}
                        </CodeBadge>
                      </div>
                      <ArticleTags item={item} />
                    </td>
                    {columns.map((col) => (
                      <td
                        key={col}
                        className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums"
                      >
                        {renderValue(item, col)}
                      </td>
                    ))}
                    {canEditLines && (
                      <td className="px-2 py-2 text-right align-top">
                        {deleteButton(item)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="divide-y divide-[#E8EBE8] md:hidden">
            {picklist.items.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#111827]">
                      {item.articleName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#4B5563]">
                      <span className="font-mono">{item.articleSku}</span> ·
                      Hylla <span className="font-mono">{item.shelfLocationSnapshot}</span>
                    </p>
                  </div>
                  {canEditLines && deleteButton(item)}
                </div>
                <ArticleTags item={item} />
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs tabular-nums">
                  {columns.map((col) => (
                    <div
                      key={col}
                      className={col === 'requested' && editingItemId === item.id ? 'col-span-2' : ''}
                    >
                      <dt className="text-[11px] text-[#4B5563]">
                        {COLUMN_INFO[col].label}
                      </dt>
                      <dd>{renderValue(item, col)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>

          <details className="border-t border-[#E8EBE8] bg-[#FAFBFA] px-4 py-2.5 text-xs text-[#4B5563]">
            <summary
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded font-medium text-[#374151] select-none hover:text-[#111827] ${focusRing}`}
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Vad betyder märkningarna?
            </summary>
            <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-[auto_1fr]">
              <dt className="font-medium text-[#111827]">13mm, 32mm …</dt>
              <dd>Dimension. Rör, kopplingar och skruv måste ha samma dimension.</dd>
              <dt className="font-medium text-[#111827]">Inomhus / Utomhus / Alla miljöer</dt>
              <dd>Miljöklass – var materialet får användas.</dd>
              <dt className="font-medium text-[#111827]">BASTA, SundaHus A/B</dt>
              <dd>Miljöklassning av byggprodukter (kemiskt innehåll).</dd>
              <dt className="font-medium text-[#111827]">SDB …</dt>
              <dd>{SDB_EXPLANATION}</dd>
              <dt className="font-medium text-[#111827]">Skyddsutrustning krävs</dt>
              <dd>{PPE_EXPLANATION}</dd>
            </dl>
          </details>
        </>
      )}
    </section>
  )
}
