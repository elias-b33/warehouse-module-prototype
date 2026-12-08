import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import { formatWeight, getErrorMessage } from '../../lib/format'
import type { TransportOrderDto } from '../../types/api'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/ToastProvider'
import { Field } from '../common/Field'
import { buttonClass, describedBy, inputClass } from '../common/formStyles'

interface DeliveryReceiptModalProps {
  transport: TransportOrderDto
  operatorName: string
  onClose: () => void
  onDelivered: (updated: TransportOrderDto) => void
}

export function DeliveryReceiptModal({
  transport,
  operatorName,
  onClose,
  onDelivered,
}: DeliveryReceiptModalProps) {
  const toast = useToast()
  const [recipient, setRecipient] = useState('')
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const recipientError =
    submitted && !recipient.trim() ? 'Skriv namnet på personen som tar emot godset.' : null
  const confirmError =
    submitted && !confirmed ? 'Bekräfta att godset är mottaget och kontrollerat.' : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    if (!recipient.trim() || !confirmed) return
    setBusy(true)
    try {
      const updated = await api.updateTransportStatus(transport.id, {
        targetStatus: 'Levererad',
        performedBy: operatorName,
        recipientSignature: recipient.trim(),
        note: note.trim() || null,
      })
      toast.success(
        `Leveransen är kvitterad — ${updated.transportNumber}`,
        `Mottagen av ${updated.recipientSignature}. Plocklista ${updated.picklistNumber} är nu levererad och materialet är bokat på projektet.`,
      )
      onDelivered(updated)
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title="Kvittera leverans"
      subtitle={`${transport.transportNumber} · ${transport.picklistNumber} till ${transport.deliveryAddress}`}
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={buttonClass('secondary')}>
            Avbryt
          </button>
          <button type="submit" form="sign-delivery-form" disabled={busy} className={buttonClass('primary')}>
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
            {busy ? 'Kvitterar…' : 'Kvittera leverans'}
          </button>
        </>
      }
    >
      <form id="sign-delivery-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] px-3 py-2.5 text-xs text-[#374151]">
          <p className="font-medium text-[#111827]">
            {transport.picklistTitle} · {formatWeight(transport.totalWeightKg)}
          </p>
          <p className="mt-1 leading-relaxed">
            När du kvitterar blir transporten och plocklistan <strong>levererade</strong> och
            materialet räknas som uttaget till projekt {transport.projectCode}. Det går inte att
            ångra — returer registreras i stället som retur.
          </p>
        </div>

        <Field
          id="sign-recipient"
          label="Mottagarens namn"
          required
          hint="Personen på arbetsplatsen som tar emot godset, t.ex. platschefen."
          error={recipientError}
        >
          <input
            id="sign-recipient"
            type="text"
            autoComplete="name"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="t.ex. Johan Lindqvist"
            aria-invalid={Boolean(recipientError)}
            aria-describedby={describedBy('sign-recipient', true, recipientError)}
            className={inputClass(Boolean(recipientError))}
          />
        </Field>

        <Field
          id="sign-note"
          label="Anmärkning"
          hint="Valfritt. Skriv t.ex. om något saknas eller är skadat."
        >
          <textarea
            id="sign-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Lossat utan anmärkning."
            aria-describedby="sign-note-hint"
            className={inputClass(false, 'h-auto py-2')}
          />
        </Field>

        <div>
          <label className="flex items-start gap-2 text-xs text-[#111827]">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              aria-invalid={Boolean(confirmError)}
              aria-describedby={confirmError ? 'sign-confirm-error' : undefined}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#134E4A]"
            />
            <span>Godset är mottaget och kontrollerat mot följesedeln.</span>
          </label>
          {confirmError && (
            <p id="sign-confirm-error" role="alert" className="mt-1 text-[11.5px] font-medium text-[#B91C1C]">
              {confirmError}
            </p>
          )}
        </div>

        {serverError && (
          <p role="alert" className="rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
            Leveransen kvitterades inte: {serverError}
          </p>
        )}
      </form>
    </Modal>
  )
}
