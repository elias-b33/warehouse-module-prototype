import {
  Check,
  CheckCheck,
  Minus,
  PackageCheck,
  Plus,
  Save,
  Warehouse,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CodeBadge, ShelfBadge } from '../ui/StatusBadge'
import { formatNumber, formatWeight } from '../../lib/format'
import type { PicklistDetailDto } from '../../types/api'

interface WarehousePickModeProps {
  picklist: PicklistDetailDto
  saving: boolean
  onSaveProgress: (
    items: { picklistItemId: number; pickedQuantity: number; notes?: string }[],
  ) => Promise<void>
  onCompletePacked: () => Promise<void>
  onExitPickMode: () => void
}

export function WarehousePickMode({
  picklist,
  saving,
  onSaveProgress,
  onCompletePacked,
  onExitPickMode,
}: WarehousePickModeProps) {
  const [quantities, setQuantities] = useState<Record<number, number>>({})

  useEffect(() => {
    const initial: Record<number, number> = {}
    for (const item of picklist.items) {
      initial[item.id] = item.pickedQuantity
    }
    setQuantities(initial)
  }, [picklist])

  const sortedItems = useMemo(
    () =>
      [...picklist.items].sort((a, b) =>
        a.shelfLocationSnapshot.localeCompare(b.shelfLocationSnapshot, 'sv-SE', {
          numeric: true,
        }),
      ),
    [picklist.items],
  )

  const progress = useMemo(() => {
    const totalLines = sortedItems.length
    let doneLines = 0
    let requestedSum = 0
    let pickedSum = 0
    for (const item of sortedItems) {
      const picked = quantities[item.id] ?? item.pickedQuantity
      requestedSum += item.requestedQuantity
      pickedSum += Math.min(picked, item.requestedQuantity)
      if (picked >= item.requestedQuantity) doneLines += 1
    }
    const percent =
      requestedSum > 0 ? Math.min(100, Math.round((pickedSum / requestedSum) * 100)) : 0
    return { totalLines, doneLines, percent }
  }, [sortedItems, quantities])

  const hasUnsavedChanges = useMemo(
    () =>
      picklist.items.some(
        (item) => (quantities[item.id] ?? item.pickedQuantity) !== item.pickedQuantity,
      ),
    [picklist.items, quantities],
  )

  const updateQty = (itemId: number, next: number) => {
    const clamped = Math.max(0, Math.round(next * 100) / 100)
    setQuantities((prev) => ({ ...prev, [itemId]: clamped }))
  }

  const pickAllItems = () => {
    const all: Record<number, number> = {}
    for (const item of sortedItems) {
      all[item.id] = item.requestedQuantity
    }
    setQuantities(all)
  }

  const handleSave = async () => {
    const payload = sortedItems.map((item) => ({
      picklistItemId: item.id,
      pickedQuantity: quantities[item.id] ?? item.pickedQuantity,
      notes: `Plockad från hyllplats ${item.shelfLocationSnapshot}`,
    }))
    await onSaveProgress(payload)
  }

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-slate-900 bg-white shadow-md">
      {/* High-contrast Warehouse Floor Header */}
      <div className="bg-slate-900 px-5 py-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
              <Warehouse className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight">
                  Lager-plockläge (sorterat på hyllplats)
                </span>
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  {progress.doneLines} / {progress.totalLines} rader klara
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Gångordning A → D · Tryck ”Plocka allt” eller justera antal per
                hyllplats
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={pickAllItems}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-amber-300 ring-1 ring-slate-700 hover:bg-slate-700"
            >
              <CheckCheck className="h-4 w-4" />
              Plocka alla rader
            </button>
            <button
              type="button"
              onClick={onExitPickMode}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              Standardvy
            </button>
          </div>
        </div>

        {/* Big Progress Bar */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold tabular-nums">
            <span className="text-slate-300">Plockframsteg</span>
            <span className="text-amber-300">{progress.percent} %</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Touch-Friendly Pick Rows */}
      <div className="divide-y divide-slate-200">
        {sortedItems.map((item) => {
          const picked = quantities[item.id] ?? item.pickedQuantity
          const isComplete = picked >= item.requestedQuantity
          return (
            <div
              key={item.id}
              className={`flex flex-col gap-4 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                isComplete ? 'bg-emerald-50/50' : 'bg-white'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                    isComplete
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-400'
                  }`}
                >
                  <Check className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShelfBadge location={item.shelfLocationSnapshot} />
                    <CodeBadge>{item.articleSku}</CodeBadge>
                    {item.dimensionMm && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {item.dimensionMm}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {item.articleName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    Begärt:{' '}
                    <strong className="text-slate-900">
                      {formatNumber(item.requestedQuantity)} {item.unit}
                    </strong>{' '}
                    · Vikt: {formatWeight(item.lineWeightKg)} · Saldo på hylla:{' '}
                    {formatNumber(item.stockQuantity)} {item.unit}
                  </p>
                </div>
              </div>

              {/* Big Touch Stepper */}
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs">
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, picked - 1)}
                    aria-label="Minska plockat antal"
                    className="flex h-11 w-11 items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={picked}
                    onChange={(e) =>
                      updateQty(item.id, Number(e.target.value) || 0)
                    }
                    className="h-11 w-20 border-x border-slate-200 text-center text-base font-bold text-slate-900 tabular-nums focus:bg-amber-50 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, picked + 1)}
                    aria-label="Öka plockat antal"
                    className="flex h-11 w-11 items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => updateQty(item.id, item.requestedQuantity)}
                  className={`h-11 rounded-xl px-4 text-xs font-bold transition-colors ${
                    isComplete
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isComplete ? 'Plockat ✓' : 'Plocka allt'}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
        <p className="text-xs text-slate-600">
          {hasUnsavedChanges
            ? 'Du har osparade plockändringar — spara innan du lämnar plockläget.'
            : 'Plockstatus är sparad i systemet.'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 shadow-2xs hover:bg-slate-100 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Sparar…' : 'Spara plockstatus'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              if (hasUnsavedChanges) {
                await handleSave()
              }
              await onCompletePacked()
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
          >
            <PackageCheck className="h-4 w-4" />
            Slutför &amp; markera packad
          </button>
        </div>
      </div>
    </section>
  )
}
