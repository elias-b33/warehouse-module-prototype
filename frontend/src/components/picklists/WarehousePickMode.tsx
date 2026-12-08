import {
  Barcode,
  Check,
  CheckCheck,
  Loader2,
  Minus,
  Moon,
  PackageCheck,
  Plus,
  Save,
  Sun,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useToast } from '../ui/useToast'
import { formatNumber, formatWeight } from '../../lib/format'
import type { PicklistDetailDto } from '../../types/api'
import { ConfirmDialog } from '../ui/ConfirmDialog'

interface WarehousePickModeProps {
  picklist: PicklistDetailDto
  saving: boolean
  packing: boolean
  /** Returns true when the progress was saved */
  onSaveProgress: (
    items: { picklistItemId: number; pickedQuantity: number; notes?: string }[],
  ) => Promise<boolean>
  onCompletePacked: () => Promise<void>
  onExitPickMode: () => void
}

const focusRing =
  'focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent focus-visible:outline-none'

/**
 * Warehouse floor mode: sorted by shelf, glove-friendly (48px targets), high contrast.
 * Local edits are kept as overrides on top of the server values until saved.
 */
export function WarehousePickMode({
  picklist,
  saving,
  packing,
  onSaveProgress,
  onCompletePacked,
  onExitPickMode,
}: WarehousePickModeProps) {
  const toast = useToast()
  const [darkFloor, setDarkFloor] = useState(true)
  const [scanInput, setScanInput] = useState('')
  const [lastScannedItemId, setLastScannedItemId] = useState<number | null>(null)
  const [edits, setEdits] = useState<Record<number, number>>({})
  const [confirmPackOpen, setConfirmPackOpen] = useState(false)

  const sortedItems = useMemo(
    () =>
      [...picklist.items].sort((a, b) =>
        a.shelfLocationSnapshot.localeCompare(b.shelfLocationSnapshot, 'sv-SE', {
          numeric: true,
        }),
      ),
    [picklist.items],
  )

  const pickedFor = (itemId: number, serverValue: number) =>
    edits[itemId] ?? serverValue

  const progress = useMemo(() => {
    let doneLines = 0
    let requestedSum = 0
    let pickedSum = 0
    for (const item of sortedItems) {
      const picked = edits[item.id] ?? item.pickedQuantity
      requestedSum += item.requestedQuantity
      pickedSum += Math.min(picked, item.requestedQuantity)
      if (picked >= item.requestedQuantity) doneLines += 1
    }
    const percent =
      requestedSum > 0 ? Math.min(100, Math.round((pickedSum / requestedSum) * 100)) : 0
    return { totalLines: sortedItems.length, doneLines, percent }
  }, [sortedItems, edits])

  const hasUnsavedChanges = picklist.items.some(
    (item) => (edits[item.id] ?? item.pickedQuantity) !== item.pickedQuantity,
  )

  const incompleteItems = sortedItems.filter(
    (item) => (edits[item.id] ?? item.pickedQuantity) < item.requestedQuantity,
  )
  const unpickedCount = incompleteItems.filter(
    (item) => (edits[item.id] ?? item.pickedQuantity) <= 0,
  ).length
  const partialCount = incompleteItems.length - unpickedCount
  const nothingPicked = unpickedCount === sortedItems.length

  const updateQty = (itemId: number, next: number, max: number) => {
    const clamped = Math.min(max, Math.max(0, Math.round(next * 100) / 100))
    setEdits((prev) => ({ ...prev, [itemId]: clamped }))
  }

  const pickAllItems = () => {
    const all: Record<number, number> = {}
    for (const item of sortedItems) all[item.id] = item.requestedQuantity
    setEdits(all)
  }

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const token = scanInput.trim().toLowerCase()
    if (!token) return
    // Exact SKU / shelf matches win over partial matches.
    const match =
      sortedItems.find(
        (item) =>
          item.articleSku.toLowerCase() === token ||
          item.shelfLocationSnapshot.toLowerCase() === token,
      ) ?? sortedItems.find((item) => item.articleSku.toLowerCase().includes(token))
    if (!match) {
      toast.warning(
        'Finns inte på den här listan',
        `Ingen rad matchar ”${scanInput.trim()}”. Kontrollera artikelnumret.`,
      )
      return
    }
    const current = pickedFor(match.id, match.pickedQuantity)
    const nextQty =
      current >= match.requestedQuantity
        ? match.requestedQuantity
        : match.requestedQuantity <= 5
          ? current + 1
          : match.requestedQuantity
    updateQty(match.id, nextQty, match.requestedQuantity)
    setLastScannedItemId(match.id)
    setScanInput('')
    toast.success(
      `Skannad: ${match.articleName}`,
      `Hylla ${match.shelfLocationSnapshot} — ${formatNumber(Math.min(nextQty, match.requestedQuantity))} av ${formatNumber(match.requestedQuantity)} ${match.unit} plockade (ej sparat).`,
    )
  }

  const saveProgress = async (): Promise<boolean> => {
    // Notes are intentionally not sent: the row notes written by the site manager are kept.
    const payload = sortedItems.map((item) => ({
      picklistItemId: item.id,
      pickedQuantity: pickedFor(item.id, item.pickedQuantity),
    }))
    const ok = await onSaveProgress(payload)
    if (ok) setEdits({})
    return ok
  }

  const finishPacking = async () => {
    if (hasUnsavedChanges) {
      const ok = await saveProgress()
      if (!ok) return
    }
    setConfirmPackOpen(false)
    await onCompletePacked()
  }

  const handlePackClick = () => {
    if (incompleteItems.length > 0) {
      setConfirmPackOpen(true)
      return
    }
    void finishPacking()
  }

  const shellClass = darkFloor
    ? 'border-night-line bg-night text-zinc-100'
    : 'border-line-strong bg-white text-ink'
  const dividerClass = darkFloor ? 'divide-zinc-800' : 'divide-zinc-200'
  const mutedText = darkFloor ? 'text-zinc-300' : 'text-zinc-600'
  const secondaryBtn = darkFloor
    ? 'border-zinc-600 bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
    : 'border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100'
  const busy = saving || packing

  return (
    <section
      aria-label="Plockläge för lagret"
      className={`overflow-hidden rounded-xs border ${shellClass}`}
    >
      {/* Header */}
      <div
        className={`border-b px-4 py-4 sm:px-5 ${
          darkFloor ? 'border-zinc-800 bg-night-2' : 'border-zinc-200 bg-paper-2'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex flex-wrap items-center gap-2.5 text-sm font-bold">
              <span className={darkFloor ? 'text-amber-400' : 'text-ink'}>
                Plockläge
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {progress.doneLines} av {progress.totalLines} rader klara
              </span>
            </h3>
            <p className={`mt-0.5 text-xs ${mutedText}`}>
              Raderna är sorterade i gångordning efter hylla. Skanna artikeln
              eller använd + / – och ”Plocka allt”.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkFloor((d) => !d)}
              aria-pressed={!darkFloor}
              className={`inline-flex h-12 items-center gap-1.5 rounded-xs border px-3 text-xs font-medium ${secondaryBtn} ${focusRing}`}
            >
              {darkFloor ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  Ljust läge
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  Mörkt läge
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onExitPickMode}
              className={`inline-flex h-12 items-center gap-1.5 rounded-xs border px-3 text-xs font-medium ${secondaryBtn} ${focusRing}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Stäng plockläget
            </button>
          </div>
        </div>

        {/* Scan */}
        <form onSubmit={handleScanSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="pick-scan" className="sr-only">
              Skanna eller skriv artikelnummer
            </label>
            <Barcode
              className={`pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 ${
                darkFloor ? 'text-amber-400' : 'text-zinc-600'
              }`}
              aria-hidden="true"
            />
            <input
              id="pick-scan"
              type="text"
              autoComplete="off"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Skanna eller skriv artikelnr / hylla + Enter"
              className={`h-12 w-full rounded-xs border pr-4 pl-11 font-mono text-sm focus:outline-none ${
                darkFloor
                  ? 'border-zinc-600 bg-night text-white placeholder:text-zinc-400 focus:border-amber-400'
                  : 'border-zinc-400 bg-white text-zinc-950 placeholder:text-zinc-500 focus:border-zinc-900'
              }`}
            />
          </div>
          <button
            type="submit"
            className={`h-12 rounded-xs px-5 text-sm font-semibold whitespace-nowrap ${focusRing} ${
              darkFloor
                ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                : 'bg-brand text-white hover:bg-brand-hover'
            }`}
          >
            Registrera
          </button>
        </form>

        {/* Progress */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium tabular-nums">
            <span className={mutedText}>Plockat hittills</span>
            <span className="font-mono font-bold">{progress.percent} %</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            aria-label="Plockat hittills"
            className={`h-2.5 w-full overflow-hidden rounded-full ${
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

      {/* Rows */}
      <ul className={`divide-y ${dividerClass}`}>
        {sortedItems.map((item) => {
          const picked = pickedFor(item.id, item.pickedQuantity)
          const isComplete = picked >= item.requestedQuantity
          const wasJustScanned = lastScannedItemId === item.id
          const isEdited = edits[item.id] !== undefined && edits[item.id] !== item.pickedQuantity

          return (
            <li
              key={item.id}
              className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                wasJustScanned
                  ? darkFloor
                    ? 'bg-amber-500/10'
                    : 'bg-amber-50'
                  : isComplete
                    ? darkFloor
                      ? 'bg-emerald-950/30'
                      : 'bg-emerald-50/60'
                    : ''
              }`}
            >
              <div className="flex items-start gap-3 sm:gap-4">
                <div
                  className={`flex min-w-[92px] shrink-0 flex-col items-center justify-center rounded-xs border px-2 py-2 text-center font-mono sm:min-w-[108px] ${
                    darkFloor
                      ? 'border-amber-500/50 bg-zinc-900 text-amber-300'
                      : 'border-zinc-900 bg-zinc-900 text-amber-300'
                  }`}
                >
                  <span className="text-xs font-semibold text-zinc-300">
                    Hylla
                  </span>
                  <span className="text-base font-bold tracking-tight tabular-nums">
                    {item.shelfLocationSnapshot}
                  </span>
                </div>

                <div className="min-w-0">
                  <p className="text-base leading-snug font-semibold">{item.articleName}</p>
                  <p className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${mutedText}`}>
                    <span className="font-mono">{item.articleSku}</span>
                    {item.dimensionMm && <span className="font-mono">{item.dimensionMm}</span>}
                    <span className="whitespace-nowrap">· {formatWeight(item.lineWeightKg)}</span>
                    {item.requiresPpe && (
                      <span className="font-semibold text-amber-500">· Skyddsutrustning krävs</span>
                    )}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">
                    Plocka{' '}
                    <strong className="text-lg">
                      {formatNumber(item.requestedQuantity)} {item.unit}
                    </strong>
                    {isComplete && (
                      <span className="ml-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-500">
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Klar
                      </span>
                    )}
                    {isEdited && (
                      <span className={`ml-2 text-xs ${mutedText}`}>(ej sparat)</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-nowrap items-center gap-2 sm:justify-end">
                <div
                  className={`flex items-center overflow-hidden rounded-xs border ${
                    darkFloor ? 'border-zinc-600 bg-night' : 'border-zinc-400 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, picked - 1, item.requestedQuantity)}
                    disabled={picked <= 0}
                    aria-label={`Minska plockat antal för ${item.articleName}`}
                    className={`flex h-12 w-12 items-center justify-center disabled:opacity-40 ${focusRing} ${
                      darkFloor ? 'hover:bg-zinc-800 active:bg-zinc-700' : 'hover:bg-zinc-100 active:bg-zinc-200'
                    }`}
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max={item.requestedQuantity}
                    step="any"
                    value={picked}
                    aria-label={`Plockat antal ${item.articleName} (${item.unit}), högst ${formatNumber(item.requestedQuantity)}`}
                    onChange={(e) =>
                      updateQty(item.id, Number(e.target.value) || 0, item.requestedQuantity)
                    }
                    className={`h-12 w-16 border-x text-center font-mono text-lg font-bold tabular-nums focus:outline-none sm:w-20 ${
                      darkFloor
                        ? 'border-zinc-600 bg-transparent text-white focus:bg-zinc-900'
                        : 'border-zinc-300 bg-white text-zinc-950 focus:bg-zinc-50'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, picked + 1, item.requestedQuantity)}
                    disabled={picked >= item.requestedQuantity}
                    aria-label={`Öka plockat antal för ${item.articleName}`}
                    className={`flex h-12 w-12 items-center justify-center disabled:opacity-40 ${focusRing} ${
                      darkFloor ? 'hover:bg-zinc-800 active:bg-zinc-700' : 'hover:bg-zinc-100 active:bg-zinc-200'
                    }`}
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => updateQty(item.id, item.requestedQuantity, item.requestedQuantity)}
                  aria-pressed={isComplete}
                  className={`h-12 min-w-[112px] flex-1 rounded-xs px-3 text-sm font-bold whitespace-nowrap sm:flex-none ${focusRing} ${
                    isComplete
                      ? 'bg-emerald-600 text-white'
                      : darkFloor
                        ? 'bg-zinc-100 text-zinc-950 hover:bg-white'
                        : 'bg-brand text-white hover:bg-brand-hover'
                  }`}
                >
                  {isComplete ? '✓ Plockat' : 'Plocka allt'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {/* Footer */}
      <div
        className={`flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
          darkFloor ? 'border-zinc-800 bg-night-2' : 'border-zinc-200 bg-paper-2'
        }`}
      >
        <p className={`text-xs ${mutedText}`} role="status">
          {hasUnsavedChanges
            ? 'Du har osparade ändringar. Spara eller markera som packad.'
            : 'Allt plockat är sparat.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={pickAllItems}
            disabled={busy}
            className={`inline-flex h-12 items-center gap-2 rounded-xs border px-4 text-sm font-semibold disabled:opacity-50 ${secondaryBtn} ${focusRing}`}
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Plocka alla rader
          </button>
          <button
            type="button"
            disabled={busy || !hasUnsavedChanges}
            onClick={() => void saveProgress()}
            className={`inline-flex h-12 items-center gap-2 rounded-xs border px-4 text-sm font-semibold disabled:opacity-50 ${secondaryBtn} ${focusRing}`}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {saving ? 'Sparar…' : 'Spara'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handlePackClick}
            className={`inline-flex h-12 items-center gap-2 rounded-xs bg-brand px-5 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-50 ${focusRing}`}
          >
            {packing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
            )}
            Markera som packad
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmPackOpen}
        title="Alla rader är inte plockade"
        subtitle={`${picklist.picklistNumber} · ${incompleteItems.length} av ${sortedItems.length} rader`}
        confirmLabel="Packa ändå"
        cancelLabel="Fortsätt plocka"
        busy={busy}
        confirmDisabled={nothingPicked}
        onCancel={() => setConfirmPackOpen(false)}
        onConfirm={() => void finishPacking()}
      >
        <ul className="space-y-1 rounded-xs border border-line-soft bg-paper-2 p-2.5 tabular-nums">
          {incompleteItems.map((item) => (
            <li key={item.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="font-mono">{item.shelfLocationSnapshot}</span>{' '}
                {item.articleName}
              </span>
              <span className="shrink-0 font-medium">
                {formatNumber(pickedFor(item.id, item.pickedQuantity))} /{' '}
                {formatNumber(item.requestedQuantity)} {item.unit}
              </span>
            </li>
          ))}
        </ul>
        {nothingPicked ? (
          <p>
            <strong>Inget är plockat än.</strong> Registrera vad som plockats innan
            listan packas.
          </p>
        ) : (
          unpickedCount > 0 && (
            <p>
              <strong>
                {unpickedCount === 1
                  ? '1 rad där inget har plockats'
                  : `${unpickedCount} rader där inget har plockats`}
              </strong>{' '}
              skickas inte. Bokningen i lagret släpps när listan skickas.
            </p>
          )
        )}
        {partialCount > 0 && (
          <p>
            <strong>
              {partialCount === 1 ? '1 delvis plockad rad' : `${partialCount} delvis plockade rader`}
            </strong>{' '}
            skickas med det antal som har plockats.
          </p>
        )}
        <p className="text-ink-3">
          Saknas något i lagret? Välj ”Fortsätt plocka” och kontakta
          arbetsledningen innan listan packas.
        </p>
      </ConfirmDialog>
    </section>
  )
}
