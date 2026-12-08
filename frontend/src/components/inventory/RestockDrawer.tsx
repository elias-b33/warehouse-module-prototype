import { ArrowDownToLine } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import { formatNumber, formatSek, getErrorMessage } from '../../lib/format'
import { validateDecimal } from '../../lib/numberInput'
import type { ArticleDto, RestockResponseDto } from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { useToast } from '../ui/useToast'
import { Field } from '../ui/Field'
import { buttonClass, describedBy, inputClass } from '../ui/controls'
import { suggestedRestockQuantity } from './inventoryTerms'

interface RestockDrawerProps {
  article: ArticleDto
  operatorName: string
  onClose: () => void
  onRestocked: (result: RestockResponseDto) => void
}

/** Registers goods received into the central warehouse ("inleverans"). */
export function RestockDrawer({
  article,
  operatorName,
  onClose,
  onRestocked,
}: RestockDrawerProps) {
  const toast = useToast()
  const suggestion = suggestedRestockQuantity(article)
  const [qty, setQty] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const qtyResult = validateDecimal(qty, {
    label: 'Antal',
    required: true,
    min: 0,
    minExclusive: true,
    max: 1_000_000,
  })
  const costResult = validateDecimal(unitCost, {
    label: 'Inköpspris',
    min: 0,
    max: 10_000_000,
  })
  const qtyError = submitted && !qtyResult.ok ? qtyResult.error : null
  const costError = !costResult.ok && unitCost.trim() ? costResult.error : null
  const qtyValue = qtyResult.ok ? qtyResult.value : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    if (!qtyResult.ok || !costResult.ok || qtyResult.value === null) {
      document.getElementById('restock-qty')?.focus()
      return
    }
    setBusy(true)
    try {
      const res = await api.restockArticle(article.id, {
        quantity: qtyResult.value,
        unitCostSek: costResult.value,
        performedBy: operatorName,
        note: note.trim() || null,
      })
      toast.success(
        `Inleverans registrerad: +${formatNumber(qtyResult.value)} ${res.article.unit}`,
        `${res.article.name} har nu ${formatNumber(res.article.stockQuantity)} ${res.article.unit} i lager (${formatNumber(res.article.availableQuantity)} lediga).`,
      )
      onRestocked(res)
    } catch (err) {
      setServerError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Ta emot leverans"
      subtitle={`${article.sku} — ${article.name}`}
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Avbryt
          </button>
          <button
            type="submit"
            form="restock-form"
            disabled={busy}
            className={buttonClass('primary')}
          >
            <ArrowDownToLine aria-hidden="true" className="h-3.5 w-3.5" />
            {busy ? 'Registrerar…' : 'Registrera inleverans'}
          </button>
        </>
      }
    >
      <form
        id="restock-form"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        <p className="text-xs text-ink-3">
          Registrera varor som kommit in till centrallagret. Saldot ökar direkt
          och inleveransen syns i lagertransaktionerna.
        </p>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-line bg-line text-xs tabular-nums sm:grid-cols-4">
          {[
            ['I lager', article.stockQuantity],
            ['Reserverat', article.reservedQuantity],
            ['Ledigt', article.availableQuantity],
            ['Beställ vid', article.minStockLevel],
          ].map(([label, value]) => (
            <div key={label as string} className="min-w-0 bg-paper-2 px-3 py-2">
              <dt className="text-xs text-ink-3">{label}</dt>
              <dd className="font-semibold text-ink">
                {formatNumber(value as number)} {article.unit}
              </dd>
            </div>
          ))}
        </dl>

        <Field
          id="restock-qty"
          label={`Antal mottagna (${article.unit})`}
          required
          error={qtyError}
          hint="Decimaler skrivs med komma, t.ex. 2,5."
        >
          <input
            id="restock-qty"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            autoFocus
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            aria-invalid={Boolean(qtyError)}
            aria-describedby={describedBy('restock-qty', true, qtyError)}
            className={inputClass(Boolean(qtyError), 'font-semibold tabular-nums')}
          />
        </Field>
        {suggestion !== null && (
          <button
            type="button"
            onClick={() => setQty(String(suggestion))}
            className={buttonClass('secondary', 'sm')}
          >
            Fyll på till 2× beställningspunkten: +{formatNumber(suggestion)}{' '}
            {article.unit}
          </button>
        )}

        <Field
          id="restock-cost"
          label={`Inköpspris per ${article.unit} (valfritt)`}
          error={costError}
          hint={`Lämna tomt för att använda artikelns à-pris (${formatSek(article.unitPriceSek)}).`}
        >
          <input
            id="restock-cost"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            placeholder={String(article.unitPriceSek).replace('.', ',')}
            aria-invalid={Boolean(costError)}
            aria-describedby={describedBy('restock-cost', true, costError)}
            className={inputClass(Boolean(costError), 'tabular-nums')}
          />
        </Field>

        <Field id="restock-note" label="Leverantör / följesedel (valfritt)">
          <input
            id="restock-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="t.ex. Beijer Byggmaterial, följesedel #88412"
            className={inputClass()}
          />
        </Field>

        {qtyValue !== null && (
          <p className="rounded-xs border border-ok-line bg-ok-soft/60 px-3 py-2 text-xs text-ok-strong tabular-nums">
            Efter inleveransen: <strong>{formatNumber(article.stockQuantity + qtyValue)}</strong>{' '}
            {article.unit} i lager, varav{' '}
            <strong>{formatNumber(article.availableQuantity + qtyValue)}</strong>{' '}
            lediga.
          </p>
        )}

        {serverError && (
          <p
            role="alert"
            className="rounded-xs border border-danger-line bg-danger-soft px-3 py-2 text-xs font-medium text-danger-strong"
          >
            Inleveransen sparades inte: {serverError}
          </p>
        )}
      </form>
    </Drawer>
  )
}
