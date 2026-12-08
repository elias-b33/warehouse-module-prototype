import {
  Barcode,
  Check,
  CheckCheck,
  Minus,
  Moon,
  PackageCheck,
  Plus,
  Save,
  Sun,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../ui/ToastProvider'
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
  const toast = useToast()
  const [darkFloor, setDarkFloor] = useState(true)
  const [scanInput, setScanInput] = useState('')
  const [lastScannedItemId, setLastScannedItemId] = useState<number | null>(
    null,
  )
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
        a.shelfLocationSnapshot.localeCompare(
          b.shelfLocationSnapshot,
          'sv-SE',
          { numeric: true },
        ),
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
      requestedSum > 0
        ? Math.min(100, Math.round((pickedSum / requestedSum) * 100))
        : 0
    return { totalLines, doneLines, percent }
  }, [sortedItems, quantities])

  const hasUnsavedChanges = useMemo(
    () =>
      picklist.items.some(
        (item) =>
          (quantities[item.id] ?? item.pickedQuantity) !== item.pickedQuantity,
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

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const token = scanInput.trim().toLowerCase()
    if (!token) return
    const match = sortedItems.find(
      (item) =>
        item.articleSku.toLowerCase() === token ||
        item.shelfLocationSnapshot.toLowerCase() === token ||
        item.articleSku.toLowerCase().includes(token),
    )
    if (!match) {
      toast.warning(
        'Artikel hittades inte på plocklistan',
        `Ingen rad matchar ”${scanInput.trim()}”.`,
      )
      return
    }
    const current = quantities[match.id] ?? match.pickedQuantity
    const nextQty =
      current >= match.requestedQuantity
        ? match.requestedQuantity
        : match.requestedQuantity <= 5
          ? current + 1
          : match.requestedQuantity
    updateQty(match.id, nextQty)
    setLastScannedItemId(match.id)
    setScanInput('')
    toast.success(
      `Skannad: ${match.articleSku}`,
      `Hylla ${match.shelfLocationSnapshot} — plockat ${formatNumber(nextQty)} / ${formatNumber(match.requestedQuantity)} ${match.unit}.`,
    )
  }

  const handleSave = async () => {
    const payload = sortedItems.map((item) => ({
      picklistItemId: item.id,
      pickedQuantity: quantities[item.id] ?? item.pickedQuantity,
      notes: `Plockad från hyllplats ${item.shelfLocationSnapshot}`,
    }))
    await onSaveProgress(payload)
  }

  const shellClass = darkFloor
    ? 'border-[#2B3236] bg-[#121618] text-zinc-100'
    : 'border-[#CFD5D2] bg-white text-[#111827]'

  const dividerClass = darkFloor ? 'divide-zinc-800' : 'divide-zinc-200'
  const mutedText = darkFloor ? 'text-zinc-400' : 'text-zinc-500'

  return (
    <section
      className={`overflow-hidden rounded-[6px] border ${shellClass}`}
    >
      {/* Top Industrial Floor Header */}
      <div
        className={`border-b px-5 py-4 ${
          darkFloor
            ? 'border-zinc-800 bg-[#16191F]'
            : 'border-zinc-200 bg-[#FAFAFA]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-bold tracking-wider text-amber-500 uppercase">
                LAGER-PLOCKLÄGE
              </span>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  darkFloor ? 'text-zinc-200' : 'text-zinc-800'
                }`}
              >
                {progress.doneLines} / {progress.totalLines} rader klara
              </span>
            </div>
            <p className={`mt-0.5 text-xs ${mutedText}`}>
              Gångordning hylla A → D · Handskvänliga knappar (48 px) &amp;
              snabbscanning
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkFloor((d) => !d)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                darkFloor
                  ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                  : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
              }`}
            >
              {darkFloor ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  Ljust läge
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  Mörkt lagerläge
                </>
              )}
            </button>

            <button
              type="button"
              onClick={pickAllItems}
              className={`inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                darkFloor
                  ? 'border-zinc-700 bg-zinc-800 text-amber-300 hover:bg-zinc-700'
                  : 'border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <CheckCheck className="h-4 w-4" />
              Plocka alla rader
            </button>

            <button
              type="button"
              onClick={onExitPickMode}
              className={`h-10 rounded-md border px-3 text-xs font-medium transition-colors ${
                darkFloor
                  ? 'border-zinc-800 bg-transparent text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              Standardvy
            </button>
          </div>
        </div>

        {/* Snabbscan / SKU input bar */}
        <form
          onSubmit={handleScanSubmit}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative min-w-[260px] flex-1">
            <Barcode
              className={`pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 ${
                darkFloor ? 'text-amber-400' : 'text-zinc-500'
              }`}
            />
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Skanna eller skriv SKU (t.ex. GIPS-UTE-13) + Enter"
              className={`h-12 w-full rounded-md border pr-4 pl-11 font-mono text-sm focus:outline-none ${
                darkFloor
                  ? 'border-zinc-700 bg-[#0D0F12] text-white placeholder:text-zinc-500 focus:border-amber-500'
                  : 'border-zinc-300 bg-white text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900'
              }`}
            />
          </div>
          <button
            type="submit"
            className={`h-12 rounded-[5px] px-5 text-xs font-semibold whitespace-nowrap ${
              darkFloor
                ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                : 'bg-[#134E4A] text-white hover:bg-[#0F3F3C]'
            }`}
          >
            Registrera scan
          </button>
        </form>

        {/* Progress Bar */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium tabular-nums">
            <span className={mutedText}>Plockframsteg</span>
            <span
              className={`font-mono font-bold ${
                darkFloor ? 'text-amber-400' : 'text-zinc-950'
              }`}
            >
              {progress.percent} %
            </span>
          </div>
          <div
            className={`h-2 w-full overflow-hidden rounded-full ${
              darkFloor ? 'bg-zinc-800' : 'bg-zinc-200'
            }`}
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Glove-Friendly Rows */}
      <div className={`divide-y ${dividerClass}`}>
        {sortedItems.map((item) => {
          const picked = quantities[item.id] ?? item.pickedQuantity
          const isComplete = picked >= item.requestedQuantity
          const wasJustScanned = lastScannedItemId === item.id

          return (
            <div
              key={item.id}
              className={`flex flex-col gap-4 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                wasJustScanned
                  ? darkFloor
                    ? 'bg-amber-500/10'
                    : 'bg-amber-50/70'
                  : isComplete
                    ? darkFloor
                      ? 'bg-emerald-950/25'
                      : 'bg-emerald-50/40'
                    : ''
              }`}
            >
              <div className="flex items-start gap-4">
                {/* Giant High-Contrast Shelf Plate */}
                <div
                  className={`flex min-w-[108px] shrink-0 flex-col items-center justify-center rounded-md border px-3 py-2 text-center font-mono ${
                    darkFloor
                      ? 'border-amber-500/40 bg-zinc-900 text-amber-400'
                      : 'border-zinc-900 bg-zinc-900 text-amber-300'
                  }`}
                >
                  <span className="text-[9px] font-semibold tracking-widest text-zinc-400 uppercase">
                    HYLLA
                  </span>
                  <span className="text-base font-bold tracking-tight tabular-nums">
                    {item.shelfLocationSnapshot}
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-xs font-semibold ${
                        darkFloor
                          ? 'border-zinc-700 bg-zinc-800 text-zinc-200'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-800'
                      }`}
                    >
                      {item.articleSku}
                    </span>
                    {item.dimensionMm && (
                      <span
                        className={`font-mono text-xs ${mutedText}`}
                      >
                        {item.dimensionMm}
                      </span>
                    )}
                    {isComplete && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-500">
                        <Check className="h-3.5 w-3.5" />
                        KLAR
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-base font-semibold">
                    {item.articleName}
                  </p>
                  <p className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums ${mutedText}`}>
                    <span className="whitespace-nowrap">
                      Begärt:{' '}
                      <strong
                        className={darkFloor ? 'text-white' : 'text-zinc-950'}
                      >
                        {formatNumber(item.requestedQuantity)} {item.unit}
                      </strong>
                    </span>
                    <span className="whitespace-nowrap">
                      · Vikt: {formatWeight(item.lineWeightKg)}
                    </span>
                    <span className="whitespace-nowrap">
                      · Saldo på hylla: {formatNumber(item.stockQuantity)}{' '}
                      {item.unit}
                    </span>
                  </p>
                </div>
              </div>

              {/* 48-52px Glove-Friendly Controls */}
              <div className="flex shrink-0 flex-nowrap items-center gap-2.5 sm:justify-end">
                <div
                  className={`flex items-center overflow-hidden rounded-md border ${
                    darkFloor
                      ? 'border-zinc-700 bg-[#0D0F12]'
                      : 'border-zinc-300 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, picked - 1)}
                    aria-label="Minska antal"
                    className={`flex h-12 w-12 items-center justify-center transition-colors ${
                      darkFloor
                        ? 'text-zinc-200 hover:bg-zinc-800 active:bg-zinc-700'
                        : 'text-zinc-800 hover:bg-zinc-100 active:bg-zinc-200'
                    }`}
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={picked}
                    onChange={(e) =>
                      updateQty(item.id, Number(e.target.value) || 0)
                    }
                    className={`h-12 w-20 border-x text-center font-mono text-lg font-bold tabular-nums focus:outline-none ${
                      darkFloor
                        ? 'border-zinc-700 bg-transparent text-white focus:bg-zinc-900'
                        : 'border-zinc-200 bg-white text-zinc-950 focus:bg-zinc-50'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, picked + 1)}
                    aria-label="Öka antal"
                    className={`flex h-12 w-12 items-center justify-center transition-colors ${
                      darkFloor
                        ? 'text-zinc-200 hover:bg-zinc-800 active:bg-zinc-700'
                        : 'text-zinc-800 hover:bg-zinc-100 active:bg-zinc-200'
                    }`}
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => updateQty(item.id, item.requestedQuantity)}
                  className={`h-12 min-w-[120px] rounded-[5px] px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                    isComplete
                      ? 'bg-[#134E4A] text-white'
                      : darkFloor
                        ? 'bg-zinc-100 text-zinc-950 hover:bg-white'
                        : 'bg-[#134E4A] text-white hover:bg-[#0F3F3C]'
                  }`}
                >
                  {isComplete ? 'Plockat ✓' : 'Plocka allt'}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 ${
          darkFloor
            ? 'border-zinc-800 bg-[#16191F]'
            : 'border-zinc-200 bg-[#FAFAFA]'
        }`}
      >
        <p className={`text-xs ${mutedText}`}>
          {hasUnsavedChanges
            ? 'Osparade plockändringar — spara före avslut.'
            : 'Plockstatus synkad med lagret.'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className={`inline-flex h-12 items-center gap-2 rounded-md border px-4 text-xs font-semibold transition-colors disabled:opacity-50 ${
              darkFloor
                ? 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
                : 'border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100'
            }`}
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
            className="inline-flex h-12 items-center gap-2 rounded-[5px] bg-[#134E4A] px-5 text-xs font-bold text-white hover:bg-[#0F3F3C] disabled:opacity-50"
          >
            <PackageCheck className="h-4 w-4" />
            Slutför &amp; markera packad
          </button>
        </div>
      </div>
    </section>
  )
}
