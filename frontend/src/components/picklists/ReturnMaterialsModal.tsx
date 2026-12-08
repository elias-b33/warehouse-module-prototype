import { Loader2, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/useToast'
import { api } from '../../lib/api'
import {
  formatNumber,
  formatSek,
  getErrorMessage,
  pluralizeSv,
} from '../../lib/format'
import type {
  PicklistDetailDto,
  ReturnMaterialsResponseDto,
} from '../../types/api'
import {
  btnPrimary,
  btnSecondary,
  focusRing,
  inputBase,
} from '../ui/controls'

interface ReturnMaterialsModalProps {
  /** Render the modal only while it is open — state is fresh for every opening. */
  onClose: () => void
  picklist: PicklistDetailDto
  operatorName: string
  onReturned: (response: ReturnMaterialsResponseDto) => void
}

export function ReturnMaterialsModal({
  onClose,
  picklist,
  operatorName,
  onReturned,
}: ReturnMaterialsModalProps) {
  const toast = useToast()
  const [returnQuantities, setReturnQuantities] = useState<Record<number, string>>({})
  const [itemNotes, setItemNotes] = useState<Record<number, string>>({})
  const [reason, setReason] = useState(
    'Överblivet oöppnat material från arbetsplatsen',
  )
  const [submitting, setSubmitting] = useState(false)

  const lines = useMemo(
    () =>
      picklist.items.map((item) => {
        // The picked quantity is what was sent; a row that was not picked cannot be returned.
        const delivered = item.pickedQuantity
        const maxReturnable = Math.max(0, delivered - item.returnedQuantity)
        const raw = returnQuantities[item.id] ?? ''
        const qty = raw.trim() === '' ? 0 : Number(raw)
        const invalid =
          raw.trim() !== '' && (!Number.isFinite(qty) || qty < 0 || qty > maxReturnable)
        return { item, delivered, maxReturnable, raw, qty, invalid }
      }),
    [picklist.items, returnQuantities],
  )

  const summary = useMemo(() => {
    let totalCredit = 0
    let activeLines = 0
    let invalidLines = 0
    for (const line of lines) {
      if (line.invalid) {
        invalidLines += 1
      } else if (line.qty > 0) {
        totalCredit += line.qty * line.item.unitPriceSnapshotSek
        activeLines += 1
      }
    }
    return { totalCredit, activeLines, invalidLines }
  }, [lines])

  const nothingReturnable = lines.every((l) => l.maxReturnable <= 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (summary.invalidLines > 0) {
      toast.warning(
        'Kontrollera antalen',
        'Ett eller flera antal är större än det som kan returneras.',
      )
      return
    }
    const items = lines
      .filter((l) => l.qty > 0)
      .map((l) => ({
        picklistItemId: l.item.id,
        returnQuantity: l.qty,
        note: itemNotes[l.item.id]?.trim() || null,
      }))

    if (items.length === 0) {
      toast.warning('Ange antal', 'Fyll i hur mycket som returneras på minst en rad.')
      return
    }

    setSubmitting(true)
    try {
      const result = await api.returnPicklistMaterials(picklist.id, {
        performedBy: operatorName,
        reason: reason.trim() || null,
        items,
      })
      toast.success(
        `Retur registrerad – ${formatSek(result.creditedAmountSek)} krediteras projektet`,
        `${pluralizeSv(items.length, 'rad', 'rader')} lades tillbaka i lagret. Krediteringen skickas till ${result.syncLog.systemName}.`,
      )
      onReturned(result)
      onClose()
    } catch (err) {
      toast.error('Returen kunde inte registreras', getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      title="Registrera retur från arbetsplatsen"
      subtitle={`${picklist.picklistNumber} · ${picklist.project.code} ${picklist.project.name}`}
      size="xl"
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
          <p className="text-xs text-ink-2 tabular-nums sm:mr-auto">
            Krediteras projektet:{' '}
            <strong className="text-ink">{formatSek(summary.totalCredit)}</strong>
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={btnSecondary}
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="return-materials-form"
              disabled={
                submitting || summary.activeLines === 0 || summary.invalidLines > 0
              }
              className={btnPrimary}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              {submitting
                ? 'Registrerar…'
                : summary.activeLines > 0
                  ? `Returnera ${pluralizeSv(summary.activeLines, 'rad', 'rader')} till lagret`
                  : 'Returnera till lagret'}
            </button>
          </div>
        </div>
      }
    >
      <form
        id="return-materials-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        <p className="text-xs leading-relaxed text-ink-3">
          Ange hur mycket oanvänt material som kommer tillbaka. Antalet läggs
          tillbaka i lagersaldot och värdet krediteras projektet.
        </p>

        <div>
          <label htmlFor="return-reason" className="block text-xs font-medium text-ink-2">
            Anledning
          </label>
          <input
            id="return-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`mt-1 h-9 w-full px-3 ${inputBase}`}
          />
        </div>

        {nothingReturnable ? (
          <p className="rounded-xs border border-line bg-paper-2 p-3 text-xs text-ink-2">
            Allt material på listan är redan returnerat.
          </p>
        ) : (
          <ul className="divide-y divide-line-soft rounded-xs border border-line">
            {lines.map(({ item, delivered, maxReturnable, raw, invalid }) => {
              const disabled = maxReturnable <= 0
              const qtyId = `return-qty-${item.id}`
              const errId = `return-err-${item.id}`
              return (
                <li
                  key={item.id}
                  className={`grid grid-cols-1 gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(140px,200px)] sm:items-start ${
                    disabled ? 'bg-paper-2' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink">{item.articleName}</p>
                    <p className="mt-0.5 text-xs text-ink-3 tabular-nums">
                      <span className="font-mono">{item.articleSku}</span> · Skickat{' '}
                      {formatNumber(delivered)} {item.unit}
                      {item.returnedQuantity > 0 &&
                        ` · redan returnerat ${formatNumber(item.returnedQuantity)} ${item.unit}`}{' '}
                      · {formatSek(item.unitPriceSnapshotSek)}/{item.unit}
                    </p>
                  </div>

                  <div>
                    <label htmlFor={qtyId} className="sr-only">
                      Antal att returnera för {item.articleName}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id={qtyId}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={maxReturnable}
                        step="any"
                        disabled={disabled}
                        value={raw}
                        aria-invalid={invalid}
                        aria-describedby={invalid ? errId : undefined}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className={`h-9 w-20 px-2 text-right font-medium tabular-nums disabled:bg-paper-3 ${inputBase} ${
                          invalid ? 'border-danger bg-danger-soft' : ''
                        }`}
                      />
                      <span className="w-8 text-xs text-ink-3">{item.unit}</span>
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() =>
                            setReturnQuantities((prev) => ({
                              ...prev,
                              [item.id]: String(maxReturnable),
                            }))
                          }
                          className={`h-8 rounded-xs px-2 text-xs font-medium whitespace-nowrap text-ink hover:bg-paper-3 ${focusRing}`}
                        >
                          Allt ({formatNumber(maxReturnable)})
                        </button>
                      )}
                    </div>
                    {invalid && (
                      <p id={errId} className="mt-1 text-xs font-medium text-danger">
                        Högst {formatNumber(maxReturnable)} {item.unit} kan returneras.
                      </p>
                    )}
                    {disabled && (
                      <p className="mt-1 text-xs text-ink-3">Allt är redan returnerat.</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor={`return-note-${item.id}`} className="sr-only">
                      Notering för {item.articleName}
                    </label>
                    <input
                      id={`return-note-${item.id}`}
                      type="text"
                      disabled={disabled}
                      value={itemNotes[item.id] ?? ''}
                      onChange={(e) =>
                        setItemNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Notering (valfritt)"
                      className={`h-9 w-full px-2.5 disabled:bg-paper-3 ${inputBase}`}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </form>
    </Modal>
  )
}
