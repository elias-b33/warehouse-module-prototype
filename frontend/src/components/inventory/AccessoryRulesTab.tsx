import { ArrowRight, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '../../lib/api'
import {
  ACCESSORY_RULE_TYPE_LABELS,
  formatNumber,
  getErrorMessage,
} from '../../lib/format'
import { validateDecimal } from '../../lib/numberInput'
import type {
  AccessoryRuleDto,
  AccessoryRuleType,
  ArticleDto,
} from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { EmptyState } from '../ui/StateBlocks'
import { AccessoryRuleTypeBadge } from '../ui/StatusBadge'
import { useToast } from '../ui/ToastProvider'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { Field } from '../common/Field'
import {
  buttonClass,
  describedBy,
  iconButtonClass,
  inputClass,
} from '../common/formStyles'
import {
  RULE_TYPE_DESCRIPTIONS,
  describeRatio,
  requiredAccessoryQuantity,
} from './inventoryTerms'

const RULE_TYPES: AccessoryRuleType[] = [
  'ObligatorisktTillbehör',
  'RekommenderatTillbehör',
  'Skyddsutrustning',
  'Inkompatibel',
]

function ruleQuantityText(rule: AccessoryRuleDto, sourceUnit?: string): string {
  if (rule.ruleType === 'Inkompatibel') return 'Får inte kombineras'
  const ratio = describeRatio(rule.quantityRatio, sourceUnit)
  const parts: string[] = []
  if (ratio) parts.push(ratio)
  if (rule.minQuantity > 0) parts.push(`minst ${formatNumber(rule.minQuantity)}`)
  return parts.join(', ') || '—'
}

interface AccessoryRulesTabProps {
  rules: AccessoryRuleDto[]
  articles: ArticleDto[]
  onChanged: () => void
}

export function AccessoryRulesTab({
  rules,
  articles,
  onChanged,
}: AccessoryRulesTabProps) {
  const toast = useToast()
  const [showCreate, setShowCreate] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AccessoryRuleDto | null>(null)
  const [deleting, setDeleting] = useState(false)

  const unitById = useMemo(
    () => new Map(articles.map((a) => [a.id, a.unit])),
    [articles],
  )

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.deleteAccessoryRule(deleteTarget.id)
      toast.success(
        'Regeln är borttagen',
        `${deleteTarget.sourceArticleSku} → ${deleteTarget.requiredArticleSku} kontrolleras inte längre i granskningen.`,
      )
      setDeleteTarget(null)
      onChanged()
    } catch (err) {
      toast.error('Kunde inte ta bort regeln', getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-xs leading-relaxed text-[#374151]">
          Tillbehörsregler talar om för granskningen av plocklistor vilka
          artiklar som hör ihop. När en plocklista innehåller artikeln till
          vänster kontrollerar granskningen att artikeln till höger finns med i
          rätt mängd — eller att den <em>inte</em> finns med, om de är
          inkompatibla. Ändringar gäller från nästa granskning.
        </p>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          disabled={articles.length < 2}
          className={buttonClass('primary')}
        >
          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
          Ny regel
        </button>
      </div>

      {rules.length === 0 ? (
        <EmptyState
          icon={<SlidersHorizontal className="h-4 w-4" />}
          title="Inga tillbehörsregler ännu"
          description="Skapa en regel, t.ex. ”gipsskruv krävs till gipsskivor”, så kontrolleras den automatiskt i nästa granskning."
        />
      ) : (
        <ul className="divide-y divide-[#E8EBE8] overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
          {rules.map((rule) => (
            <li
              key={rule.id}
              className="grid grid-cols-1 gap-3 px-4 py-3 text-xs lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,12rem)_auto] lg:items-center"
            >
              <div className="min-w-0">
                <p className="text-[11px] text-[#4B5563]">Om plocklistan innehåller</p>
                <p className="font-mono text-[11.5px] text-[#4B5563]">{rule.sourceArticleSku}</p>
                <p className="font-medium text-[#111827]">{rule.sourceArticleName}</p>
              </div>
              <div className="flex items-center gap-2">
                <ArrowRight aria-hidden="true" className="hidden h-3.5 w-3.5 text-[#6B7280] lg:block" />
                <AccessoryRuleTypeBadge ruleType={rule.ruleType} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#4B5563]">
                  {rule.ruleType === 'Inkompatibel' ? '…får den inte kombineras med' : '…ska den här följa med'}
                </p>
                <p className="font-mono text-[11.5px] text-[#4B5563]">{rule.requiredArticleSku}</p>
                <p className="font-medium text-[#111827]">{rule.requiredArticleName}</p>
              </div>
              <div className="min-w-0">
                <p className="font-medium text-[#111827] tabular-nums">
                  {ruleQuantityText(rule, unitById.get(rule.sourceArticleId))}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#4B5563]">{rule.description}</p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(rule)}
                  aria-label={`Ta bort regeln ${rule.sourceArticleSku} till ${rule.requiredArticleSku}`}
                  title="Ta bort regel"
                  className={iconButtonClass('dangerGhost')}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {showCreate && (
        <CreateRuleDrawer
          articles={articles}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false)
            onChanged()
          }}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Ta bort tillbehörsregel?"
        confirmLabel="Ta bort regeln"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      >
        {deleteTarget && (
          <>
            <p>
              Granskningen slutar kontrollera att{' '}
              <strong>{deleteTarget.requiredArticleName}</strong> följer med{' '}
              <strong>{deleteTarget.sourceArticleName}</strong>.
            </p>
            <p>Redan gjorda granskningar påverkas inte. Regeln kan inte återställas — du får skapa den igen.</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  )
}

function CreateRuleDrawer({
  articles,
  onClose,
  onCreated,
}: {
  articles: ArticleDto[]
  onClose: () => void
  onCreated: () => void
}) {
  const toast = useToast()
  const activeArticles = useMemo(
    () => articles.filter((a) => a.isActive),
    [articles],
  )
  const [sourceId, setSourceId] = useState(0)
  const [requiredId, setRequiredId] = useState(0)
  const [ruleType, setRuleType] = useState<AccessoryRuleType>('ObligatorisktTillbehör')
  const [ratio, setRatio] = useState('')
  const [minQty, setMinQty] = useState('1')
  const [description, setDescription] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const source = activeArticles.find((a) => a.id === sourceId) ?? null
  const required = activeArticles.find((a) => a.id === requiredId) ?? null
  const isIncompatible = ruleType === 'Inkompatibel'
  const ratioResult = validateDecimal(ratio, { label: 'Antal per styck', min: 0, max: 1000 })
  const minResult = validateDecimal(minQty, { label: 'Minsta antal', min: 0, max: 100000 })
  const ratioValue = (ratioResult.ok && ratioResult.value) || 0
  const minValue = (minResult.ok && minResult.value) || 0

  const errors: Record<string, string> = {}
  if (!sourceId) errors.source = 'Välj artikeln som regeln gäller.'
  if (!requiredId) errors.required = 'Välj artikeln som ska kontrolleras.'
  else if (requiredId === sourceId) errors.required = 'Välj en annan artikel än den regeln gäller.'
  if (!isIncompatible) {
    if (!ratioResult.ok) errors.ratio = ratioResult.error
    if (!minResult.ok) errors.min = minResult.error
    if (ratioResult.ok && minResult.ok && ratioValue === 0 && minValue === 0) {
      errors.ratio = 'Ange antal per styck eller ett minsta antal — annars föreslår regeln aldrig något.'
    }
  }
  const err = (key: string) => (submitted ? errors[key] ?? null : null)

  const exampleQty = source ? Math.max(10, Math.round(source.minStockLevel || 10)) : 10
  const exampleNeeded = requiredAccessoryQuantity(exampleQty, ratioValue, minValue)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    if (Object.keys(errors).length > 0) return
    setBusy(true)
    try {
      const created = await api.createAccessoryRule({
        sourceArticleId: sourceId,
        requiredArticleId: requiredId,
        ruleType,
        quantityRatio: isIncompatible ? 0 : ratioValue,
        minQuantity: isIncompatible ? 0 : minValue,
        description: description.trim(),
        isActive: true,
      })
      toast.success(
        'Regeln är sparad',
        `${created.sourceArticleSku} → ${created.requiredArticleSku} kontrolleras i nästa granskning.`,
      )
      onCreated()
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const articleOptions = (exclude?: number) =>
    activeArticles
      .filter((a) => a.id !== exclude)
      .map((a) => (
        <option key={a.id} value={a.id}>
          {a.sku} — {a.name}
        </option>
      ))

  return (
    <Drawer
      open
      onClose={onClose}
      title="Ny tillbehörsregel"
      subtitle="Används automatiskt när plocklistor granskas"
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Avbryt
          </button>
          <button type="submit" form="create-rule-form" disabled={busy} className={buttonClass('primary')}>
            {busy ? 'Sparar…' : 'Spara regel'}
          </button>
        </>
      }
    >
      <form id="create-rule-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Field id="rule-source" label="När plocklistan innehåller" required error={err('source')}>
          <select
            id="rule-source"
            value={sourceId}
            onChange={(e) => setSourceId(Number(e.target.value))}
            aria-invalid={Boolean(err('source'))}
            aria-describedby={describedBy('rule-source', null, err('source'))}
            className={inputClass(Boolean(err('source')))}
          >
            <option value={0}>Välj artikel…</option>
            {articleOptions()}
          </select>
        </Field>

        <fieldset>
          <legend className="text-xs font-medium text-[#374151]">Typ av regel</legend>
          <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {RULE_TYPES.map((rt) => (
              <label
                key={rt}
                className={`flex cursor-pointer gap-2 rounded-[5px] border p-2.5 text-xs focus-within:ring-2 focus-within:ring-[#134E4A]/40 ${
                  ruleType === rt ? 'border-[#134E4A] bg-[#134E4A]/[0.05]' : 'border-[#CFD5D2] bg-white hover:bg-[#F7F8F7]'
                }`}
              >
                <input
                  type="radio"
                  name="rule-type"
                  value={rt}
                  checked={ruleType === rt}
                  onChange={() => setRuleType(rt)}
                  className="mt-0.5 accent-[#134E4A]"
                />
                <span>
                  <span className="block font-semibold text-[#111827]">{ACCESSORY_RULE_TYPE_LABELS[rt]}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-[#4B5563]">{RULE_TYPE_DESCRIPTIONS[rt]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field
          id="rule-required"
          label={isIncompatible ? '…får inte kombineras med' : '…ska den här artikeln följa med'}
          required
          error={err('required')}
        >
          <select
            id="rule-required"
            value={requiredId}
            onChange={(e) => setRequiredId(Number(e.target.value))}
            aria-invalid={Boolean(err('required'))}
            aria-describedby={describedBy('rule-required', null, err('required'))}
            className={inputClass(Boolean(err('required')))}
          >
            <option value={0}>Välj artikel…</option>
            {articleOptions(sourceId || undefined)}
          </select>
        </Field>

        {!isIncompatible && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              id="rule-ratio"
              label={`Antal per ${source?.unit ?? 'styck'} av källartikeln`}
              error={err('ratio')}
              hint="T.ex. 0,05 = 1 tillbehör per 20 st. Avrundas uppåt."
            >
              <input
                id="rule-ratio"
                type="text"
                inputMode="decimal"
                value={ratio}
                onChange={(e) => setRatio(e.target.value)}
                placeholder="0,05"
                aria-invalid={Boolean(err('ratio'))}
                aria-describedby={describedBy('rule-ratio', true, err('ratio'))}
                className={inputClass(Boolean(err('ratio')), 'tabular-nums')}
              />
            </Field>
            <Field id="rule-min" label="Minsta antal" error={err('min')} hint="Gäller även för små beställningar.">
              <input
                id="rule-min"
                type="text"
                inputMode="decimal"
                value={minQty}
                onChange={(e) => setMinQty(e.target.value)}
                aria-invalid={Boolean(err('min'))}
                aria-describedby={describedBy('rule-min', true, err('min'))}
                className={inputClass(Boolean(err('min')), 'tabular-nums')}
              />
            </Field>
          </div>
        )}

        {source && required && sourceId !== requiredId && (
          <p className="rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] px-3 py-2 text-xs text-[#374151]">
            <strong>Exempel:</strong>{' '}
            {isIncompatible
              ? `Om en plocklista innehåller både ${source.name} och ${required.name} varnar granskningen.`
              : `${formatNumber(exampleQty)} ${source.unit} ${source.name} kräver ${formatNumber(exampleNeeded)} ${required.unit} ${required.name}.`}
          </p>
        )}

        <Field id="rule-desc" label="Förklaring som visas i granskningen (valfritt)" hint="Lämna tomt för en automatisk text.">
          <textarea
            id="rule-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="t.ex. 1 förpackning gipsskruv krävs per 20 gipsskivor."
            aria-describedby="rule-desc-hint"
            className={inputClass()}
          />
        </Field>

        {serverError && (
          <p role="alert" className="rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
            Regeln sparades inte: {serverError}
          </p>
        )}
      </form>
    </Drawer>
  )
}
