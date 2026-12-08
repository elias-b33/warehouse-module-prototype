import { RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Modal } from '../ui/Modal'
import { CodeBadge } from '../ui/StatusBadge'
import { useToast } from '../ui/ToastProvider'
import { api } from '../../lib/api'
import { formatNumber, formatSek, getErrorMessage } from '../../lib/format'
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
        `Retur registrerad — ${formatSek(result.creditedAmountSek)} krediterat`,
        `Saldo återfört och kreditverifikation köad till ${result.syncLog.systemName}.`,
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
      title="Registrera retur från arbetsplats"
      subtitle={`${picklist.picklistNumber} · ${picklist.project.code} ${picklist.project.name}`}
      size="xl"
      footer={
        <>
          <div className="mr-auto text-xs font-medium text-[#374151] tabular-nums">
            Preliminär kreditering:{' '}
            <strong className="text-[#134E4A]">
              {formatSek(summary.totalCredit)}
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
          >
            Avbryt
          </button>
          <button
            type="submit"
            form="return-materials-form"
            disabled={submitting || summary.activeLines === 0}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {submitting
              ? 'Registrerar…'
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
          <label className="block text-xs font-medium text-[#374151]">
            Returorsak
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
          />
        </div>

        <div className="overflow-hidden rounded-[5px] border border-[#D9DDD9]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
              <tr>
                <th className="px-3 py-2">Artikel</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">
                  Levererat
                </th>
                <th className="px-3 py-2 text-right whitespace-nowrap">
                  Tidigare retur
                </th>
                <th className="px-3 py-2 text-right whitespace-nowrap">
                  Max retur
                </th>
                <th className="px-3 py-2 text-right whitespace-nowrap">
                  Returnera nu
                </th>
                <th className="min-w-[160px] px-3 py-2">Notering</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EBE8]">
              {eligibleItems.map(({ item, maxReturnable }) => {
                const raw = returnQuantities[item.id] ?? ''
                const numeric = Number(raw)
                const invalid =
                  raw !== '' && (numeric < 0 || numeric > maxReturnable)
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <CodeBadge>{item.articleSku}</CodeBadge>
                        <span className="font-medium text-[#111827]">
                          {item.articleName}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                        {formatSek(item.unitPriceSnapshotSek)} / {item.unit}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                      {formatNumber(
                        item.pickedQuantity > 0
                          ? item.pickedQuantity
                          : item.requestedQuantity,
                      )}{' '}
                      {item.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[#6B7280] tabular-nums">
                      {formatNumber(item.returnedQuantity)} {item.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap text-[#111827] tabular-nums">
                      {formatNumber(maxReturnable)} {item.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right">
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
                        className={`w-20 rounded-[5px] border px-2 py-1 text-right text-xs font-medium tabular-nums focus:outline-none disabled:bg-[#F3F4F2] ${
                          invalid
                            ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]'
                            : 'border-[#CFD5D2] bg-white text-[#111827] focus:border-[#134E4A]'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-2.5">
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
                        placeholder="t.ex. Obruten förp."
                        className="w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-1 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none disabled:bg-[#F3F4F2]"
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
