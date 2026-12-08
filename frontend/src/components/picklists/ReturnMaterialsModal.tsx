import { RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Modal } from '../ui/Modal'
import { CodeBadge } from '../ui/StatusBadge'
import { useToast } from '../ui/ToastProvider'
import { api } from '../../lib/api'
import {
  formatNumber,
  formatSek,
  getErrorMessage,
} from '../../lib/format'
import type {
  PicklistDetailDto,
  ReturnMaterialsResponseDto,
} from '../../types/api'

interface ReturnMaterialsModalProps {
  open: boolean
  onClose: () => void
  picklist: PicklistDetailDto
  operatorName: string
  onReturned: (response: ReturnMaterialsResponseDto) => void
}

export function ReturnMaterialsModal({
  open,
  onClose,
  picklist,
  operatorName,
  onReturned,
}: ReturnMaterialsModalProps) {
  const toast = useToast()
  const [returnQuantities, setReturnQuantities] = useState<
    Record<number, string>
  >({})
  const [itemNotes, setItemNotes] = useState<Record<number, string>>({})
  const [reason, setReason] = useState(
    'Överblivet oöppnat material returnerat från byggarbetsplats',
  )
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setReturnQuantities({})
      setItemNotes({})
    }
  }, [open, picklist.id])

  const eligibleItems = useMemo(
    () =>
      picklist.items.map((item) => {
        const deliveredBase =
          item.pickedQuantity > 0
            ? item.pickedQuantity
            : item.requestedQuantity
        const maxReturnable = Math.max(0, deliveredBase - item.returnedQuantity)
        return { item, maxReturnable }
      }),
    [picklist.items],
  )

  const summary = useMemo(() => {
    let totalCredit = 0
    let activeLines = 0
    for (const { item, maxReturnable } of eligibleItems) {
      const qty = Number(returnQuantities[item.id] ?? 0)
      if (Number.isFinite(qty) && qty > 0 && qty <= maxReturnable) {
        totalCredit += qty * item.unitPriceSnapshotSek
        activeLines += 1
      }
    }
    return { totalCredit, activeLines }
  }, [eligibleItems, returnQuantities])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const items = eligibleItems
      .map(({ item, maxReturnable }) => {
        const qty = Number(returnQuantities[item.id] ?? 0)
        return { item, qty, maxReturnable }
      })
      .filter(({ qty, maxReturnable }) => qty > 0 && qty <= maxReturnable)
      .map(({ item, qty }) => ({
        picklistItemId: item.id,
        returnQuantity: qty,
        note: itemNotes[item.id]?.trim() || null,
      }))

    if (items.length === 0) {
      toast.warning(
        'Ange returantal',
        'Fyll i antal att returnera för minst en artikelrad.',
      )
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
        `Retur registrerad — ${formatSek(result.creditedAmountSek)} krediterat till projektet`,
        `Lagersaldo återfört och kreditverifikation köad till ${result.syncLog.systemName}.`,
      )
      onReturned(result)
      onClose()
    } catch (err) {
      toast.error('Kunde inte registrera retur', getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrera retur från byggarbetsplats"
      subtitle={`${picklist.picklistNumber} · ${picklist.project.code} ${picklist.project.name}`}
      size="xl"
      footer={
        <>
          <div className="mr-auto text-xs font-semibold text-emerald-800 tabular-nums">
            Preliminär kreditering: {formatSek(summary.totalCredit)}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Avbryt
          </button>
          <button
            type="submit"
            form="return-materials-form"
            disabled={submitting || summary.activeLines === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            {submitting
              ? 'Registrerar retur…'
              : `Bekräfta retur (${formatSek(summary.totalCredit)})`}
          </button>
        </>
      }
    >
      <form
        id="return-materials-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Returorsak
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Artikel</th>
                <th className="px-3.5 py-2.5 text-right">Levererat</th>
                <th className="px-3.5 py-2.5 text-right">Tidigare retur</th>
                <th className="px-3.5 py-2.5 text-right">Max retur</th>
                <th className="px-3.5 py-2.5 text-right">Returnera nu</th>
                <th className="px-3.5 py-2.5">Skick / Notering</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {eligibleItems.map(({ item, maxReturnable }) => {
                const raw = returnQuantities[item.id] ?? ''
                const numeric = Number(raw)
                const invalid = raw !== '' && (numeric < 0 || numeric > maxReturnable)
                return (
                  <tr key={item.id}>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <CodeBadge>{item.articleSku}</CodeBadge>
                        <span className="font-medium text-slate-900">
                          {item.articleName}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {formatSek(item.unitPriceSnapshotSek)} / {item.unit}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">
                      {formatNumber(
                        item.pickedQuantity > 0
                          ? item.pickedQuantity
                          : item.requestedQuantity,
                      )}{' '}
                      {item.unit}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500">
                      {formatNumber(item.returnedQuantity)} {item.unit}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-slate-800">
                      {formatNumber(maxReturnable)} {item.unit}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <input
                        type="number"
                        min="0"
                        max={maxReturnable}
                        step="any"
                        disabled={maxReturnable <= 0}
                        value={raw}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className={`w-20 rounded-lg border px-2.5 py-1.5 text-right text-xs font-semibold tabular-nums focus:outline-none disabled:bg-slate-100 ${
                          invalid
                            ? 'border-red-500 bg-red-50 text-red-700'
                            : 'border-slate-300 bg-white text-slate-900 focus:border-emerald-500'
                        }`}
                      />
                    </td>
                    <td className="px-3.5 py-2.5">
                      <input
                        type="text"
                        disabled={maxReturnable <= 0}
                        value={itemNotes[item.id] ?? ''}
                        onChange={(e) =>
                          setItemNotes((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="t.ex. Obruten förpackning"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-amber-500 focus:outline-none disabled:bg-slate-100"
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </form>
    </Modal>
  )
}
