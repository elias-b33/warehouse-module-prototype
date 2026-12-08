import { useId, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import { formatNumber, getErrorMessage } from '../../lib/format'
import { toDecimalInput, validateDecimal } from '../../lib/numberInput'
import type {
  ArticleDto,
  ArticleEnvironmentClass,
  EcoCertification,
} from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { useToast } from '../ui/ToastProvider'
import { Field } from '../common/Field'
import { buttonClass, describedBy, inputClass } from '../common/formStyles'
import {
  ECO_CERT_DESCRIPTIONS,
  PPE_EXPLANATION,
  SDB_EXPLANATION,
  STOCK_TERMS,
} from './inventoryTerms'

interface ArticleFormDrawerProps {
  mode: 'create' | 'edit'
  article: ArticleDto | null
  allArticles: ArticleDto[]
  operatorName: string
  onClose: () => void
  onSaved: (article: ArticleDto) => void
}

const ECO_CERTIFICATIONS: EcoCertification[] = [
  'BASTA',
  'SundaHus A',
  'SundaHus B',
  'Ej krav',
]

interface FormState {
  sku: string
  name: string
  category: string
  unit: string
  unitPriceSek: string
  weightKg: string
  stockQuantity: string
  minStockLevel: string
  shelfLocation: string
  environmentClass: ArticleEnvironmentClass
  dimensionMm: string
  ecoCertification: EcoCertification
  requiresSafetyDataSheet: boolean
  safetyDataSheetCode: string
  requiresPpe: boolean
  recommendedPpeSku: string
  isActive: boolean
  stockAdjustmentDelta: string
  adjustmentNote: string
}

function initialState(article: ArticleDto | null, defaultCategory: string): FormState {
  if (!article) {
    return {
      sku: '',
      name: '',
      category: defaultCategory,
      unit: 'st',
      unitPriceSek: '',
      weightKg: '',
      stockQuantity: '0',
      minStockLevel: '',
      shelfLocation: '',
      environmentClass: 'Alla',
      dimensionMm: '',
      ecoCertification: 'Ej krav',
      requiresSafetyDataSheet: false,
      safetyDataSheetCode: '',
      requiresPpe: false,
      recommendedPpeSku: '',
      isActive: true,
      stockAdjustmentDelta: '',
      adjustmentNote: '',
    }
  }
  return {
    sku: article.sku,
    name: article.name,
    category: article.category,
    unit: article.unit,
    unitPriceSek: toDecimalInput(article.unitPriceSek),
    weightKg: toDecimalInput(article.weightKg),
    stockQuantity: toDecimalInput(article.stockQuantity),
    minStockLevel: toDecimalInput(article.minStockLevel),
    shelfLocation: article.shelfLocation,
    environmentClass: article.environmentClass,
    dimensionMm: article.dimensionMm ?? '',
    ecoCertification: article.ecoCertification,
    requiresSafetyDataSheet: article.requiresSafetyDataSheet,
    safetyDataSheetCode: article.safetyDataSheetCode ?? '',
    requiresPpe: article.requiresPpe,
    recommendedPpeSku: article.recommendedPpeSku ?? '',
    isActive: article.isActive,
    stockAdjustmentDelta: '',
    adjustmentNote: '',
  }
}

type FieldKey = keyof FormState

export function ArticleFormDrawer({
  mode,
  article,
  allArticles,
  operatorName,
  onClose,
  onSaved,
}: ArticleFormDrawerProps) {
  const toast = useToast()
  const uid = useId()
  const categories = useMemo(
    () =>
      Array.from(new Set(allArticles.map((a) => a.category))).sort((a, b) =>
        a.localeCompare(b, 'sv-SE'),
      ),
    [allArticles],
  )
  const units = useMemo(
    () => Array.from(new Set(['st', 'fpk', 'rulle', 'm', 'kg', ...allArticles.map((a) => a.unit)])),
    [allArticles],
  )
  const [form, setForm] = useState<FormState>(() =>
    initialState(article, categories[0] ?? ''),
  )
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const set = <K extends FieldKey>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  // ---- Validation -------------------------------------------------------
  const price = validateDecimal(form.unitPriceSek, { label: 'À-pris', required: true, min: 0 })
  const weight = validateDecimal(form.weightKg, { label: 'Vikt', required: true, min: 0 })
  const minLevel = validateDecimal(form.minStockLevel, { label: 'Beställningspunkt', required: true, min: 0 })
  const openingStock = validateDecimal(form.stockQuantity, { label: 'Ingående saldo', required: mode === 'create', min: 0 })
  const delta = validateDecimal(form.stockAdjustmentDelta, { label: 'Saldoändring' })
  const deltaValue = delta.ok ? delta.value : null
  const newStock =
    article && deltaValue !== null ? article.stockQuantity + deltaValue : null

  const normalizedSku = form.sku.trim().toUpperCase()
  const skuTaken = allArticles.some(
    (a) => a.sku.toUpperCase() === normalizedSku && a.id !== article?.id,
  )

  const errors: Partial<Record<FieldKey, string>> = {}
  if (!normalizedSku) errors.sku = 'Ange ett artikelnummer (SKU).'
  else if (skuTaken) errors.sku = `Artikelnumret ${normalizedSku} används redan av en annan artikel.`
  if (!form.name.trim()) errors.name = 'Ange ett artikelnamn.'
  if (!form.category.trim()) errors.category = 'Ange en kategori.'
  if (!form.unit.trim()) errors.unit = 'Ange en enhet, t.ex. st eller fpk.'
  if (!form.shelfLocation.trim()) errors.shelfLocation = 'Ange hyllplats, t.ex. A-01-01.'
  if (!price.ok) errors.unitPriceSek = price.error
  if (!weight.ok) errors.weightKg = weight.error
  if (!minLevel.ok) errors.minStockLevel = minLevel.error
  if (mode === 'create' && !openingStock.ok) errors.stockQuantity = openingStock.error
  if (mode === 'edit' && article) {
    if (!delta.ok) errors.stockAdjustmentDelta = delta.error
    else if (newStock !== null && newStock < article.reservedQuantity) {
      errors.stockAdjustmentDelta = `Saldot kan inte bli lägre än det som är reserverat (${formatNumber(article.reservedQuantity)} ${article.unit}). Minsta tillåtna ändring är −${formatNumber(article.stockQuantity - article.reservedQuantity)}.`
    }
    if (deltaValue !== null && deltaValue !== 0 && !form.adjustmentNote.trim()) {
      errors.adjustmentNote = 'Skriv varför saldot ändras — det sparas i lagerhistoriken.'
    }
    if (article.isActive && !form.isActive && article.reservedQuantity > 0) {
      errors.isActive = `Artikeln har ${formatNumber(article.reservedQuantity)} ${article.unit} reserverat på plocklistor och kan inte inaktiveras just nu.`
    }
  }
  const visibleError = (key: FieldKey) => (submitted ? errors[key] ?? null : null)
  const hasErrors = Object.keys(errors).length > 0

  // ---- Submit ------------------------------------------------------------
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    if (hasErrors) {
      const firstKey = Object.keys(errors)[0]
      document.getElementById(`${uid}-${firstKey}`)?.focus()
      return
    }
    const common = {
      sku: normalizedSku,
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim(),
      unitPriceSek: (price.ok && price.value) || 0,
      weightKg: (weight.ok && weight.value) || 0,
      minStockLevel: (minLevel.ok && minLevel.value) || 0,
      shelfLocation: form.shelfLocation.trim().toUpperCase(),
      environmentClass: form.environmentClass,
      dimensionMm: form.dimensionMm.trim() || null,
      ecoCertification: form.ecoCertification,
      requiresSafetyDataSheet: form.requiresSafetyDataSheet,
      safetyDataSheetCode: form.requiresSafetyDataSheet
        ? form.safetyDataSheetCode.trim() || null
        : null,
      requiresPpe: form.requiresPpe,
      recommendedPpeSku: form.requiresPpe
        ? form.recommendedPpeSku.trim() || null
        : null,
    }
    setBusy(true)
    try {
      if (mode === 'create') {
        const created = await api.createArticle({
          ...common,
          stockQuantity: (openingStock.ok && openingStock.value) || 0,
          performedBy: operatorName,
        })
        toast.success(
          `Artikel ${created.sku} skapad`,
          `${created.name} finns nu på hylla ${created.shelfLocation}.`,
        )
        onSaved(created)
      } else if (article) {
        const adjust = deltaValue !== null && deltaValue !== 0 ? deltaValue : null
        const updated = await api.updateArticle(article.id, {
          ...common,
          isActive: form.isActive,
          stockAdjustmentDelta: adjust,
          performedBy: operatorName,
          adjustmentNote: adjust ? form.adjustmentNote.trim() : null,
        })
        toast.success(
          `Ändringarna för ${updated.sku} är sparade`,
          adjust
            ? `Saldot ändrades med ${adjust > 0 ? '+' : ''}${formatNumber(adjust)} ${updated.unit} och är nu ${formatNumber(updated.stockQuantity)} ${updated.unit}.`
            : undefined,
        )
        onSaved(updated)
      }
    } catch (err) {
      setServerError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const fid = (key: FieldKey) => `${uid}-${key}`
  const textInput = (
    key: FieldKey,
    opts: { hint?: string; extra?: string; placeholder?: string; list?: string; decimal?: boolean } = {},
  ) => (
    <input
      id={fid(key)}
      type="text"
      inputMode={opts.decimal ? 'decimal' : undefined}
      autoComplete="off"
      list={opts.list}
      value={form[key] as string}
      onChange={(e) => set(key, e.target.value as never)}
      placeholder={opts.placeholder}
      aria-invalid={Boolean(visibleError(key))}
      aria-describedby={describedBy(fid(key), opts.hint, visibleError(key))}
      className={inputClass(Boolean(visibleError(key)), opts.extra)}
    />
  )

  return (
    <Drawer
      open
      onClose={onClose}
      title={mode === 'create' ? 'Ny artikel' : `Redigera ${article?.sku ?? ''}`}
      subtitle={
        mode === 'create'
          ? 'Lägg upp en ny lagerartikel med hyllplats och miljö-/säkerhetskrav'
          : article?.name
      }
      size="xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Avbryt
          </button>
          <button
            type="submit"
            form="article-form"
            disabled={busy}
            className={buttonClass('primary')}
          >
            {busy ? 'Sparar…' : mode === 'create' ? 'Skapa artikel' : 'Spara ändringar'}
          </button>
        </>
      }
    >
      <form id="article-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {submitted && hasErrors && (
          <p role="alert" className="rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
            Kontrollera de markerade fälten ({Object.keys(errors).length}).
          </p>
        )}

        <fieldset className="space-y-3">
          <legend className="text-xs font-semibold text-[#111827]">Grunduppgifter</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field id={fid('sku')} label="Artikelnummer (SKU)" required error={visibleError('sku')}>
              {textInput('sku', { extra: 'font-mono uppercase', placeholder: 'GIPS-STD-13' })}
            </Field>
            <Field id={fid('name')} label="Artikelnamn" required error={visibleError('name')} className="sm:col-span-2">
              {textInput('name')}
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field id={fid('category')} label="Kategori" required error={visibleError('category')} className="col-span-2 sm:col-span-1">
              {textInput('category', { list: `${uid}-categories` })}
              <datalist id={`${uid}-categories`}>
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
            </Field>
            <Field id={fid('unit')} label="Enhet" required error={visibleError('unit')}>
              {textInput('unit', { list: `${uid}-units`, placeholder: 'st' })}
              <datalist id={`${uid}-units`}>
                {units.map((u) => <option key={u} value={u} />)}
              </datalist>
            </Field>
            <Field id={fid('unitPriceSek')} label="À-pris (kr)" required error={visibleError('unitPriceSek')}>
              {textInput('unitPriceSek', { decimal: true, extra: 'tabular-nums' })}
            </Field>
            <Field id={fid('weightKg')} label={`Vikt (kg per ${form.unit || 'enhet'})`} required error={visibleError('weightKg')}>
              {textInput('weightKg', { decimal: true, extra: 'tabular-nums' })}
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-3 border-t border-[#E5E8E5] pt-4">
          <legend className="text-xs font-semibold text-[#111827]">Lagerplats och saldo</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field id={fid('shelfLocation')} label="Hyllplats" required error={visibleError('shelfLocation')}>
              {textInput('shelfLocation', { extra: 'font-mono uppercase', placeholder: 'A-01-01' })}
            </Field>
            <Field id={fid('dimensionMm')} label="Dimension (valfritt)">
              {textInput('dimensionMm', { placeholder: 't.ex. 32mm' })}
            </Field>
            {mode === 'create' && (
              <Field id={fid('stockQuantity')} label="Ingående saldo" required error={visibleError('stockQuantity')}>
                {textInput('stockQuantity', { decimal: true, extra: 'tabular-nums' })}
              </Field>
            )}
            <Field
              id={fid('minStockLevel')}
              label="Beställningspunkt"
              required
              error={visibleError('minStockLevel')}
              hint="Beställ mer när ledigt saldo når hit."
              className="col-span-2 sm:col-span-1"
            >
              {textInput('minStockLevel', { decimal: true, extra: 'tabular-nums', hint: 'x' })}
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-3 border-t border-[#E5E8E5] pt-4">
          <legend className="text-xs font-semibold text-[#111827]">Miljö och säkerhet</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field id={fid('environmentClass')} label="Får användas" hint="Granskningen varnar om materialet inte passar projektets miljö.">
              <select
                id={fid('environmentClass')}
                value={form.environmentClass}
                onChange={(e) => set('environmentClass', e.target.value as ArticleEnvironmentClass)}
                aria-describedby={`${fid('environmentClass')}-hint`}
                className={inputClass()}
              >
                <option value="Alla">I alla miljöer</option>
                <option value="Inomhus">Endast inomhus</option>
                <option value="Utomhus">Utomhus</option>
              </select>
            </Field>
            <Field id={fid('ecoCertification')} label="Miljöbedömning" hint={ECO_CERT_DESCRIPTIONS[form.ecoCertification]}>
              <select
                id={fid('ecoCertification')}
                value={form.ecoCertification}
                onChange={(e) => set('ecoCertification', e.target.value as EcoCertification)}
                aria-describedby={`${fid('ecoCertification')}-hint`}
                className={inputClass()}
              >
                {ECO_CERTIFICATIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="flex min-h-8 items-center gap-2 text-xs font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={form.requiresSafetyDataSheet}
                  onChange={(e) => set('requiresSafetyDataSheet', e.target.checked)}
                  className="h-4 w-4 rounded border-[#CFD5D2] accent-[#134E4A]"
                />
                Kräver säkerhetsdatablad (SDB)
              </label>
              <p className="text-[11.5px] text-[#4B5563]">{SDB_EXPLANATION}</p>
              {form.requiresSafetyDataSheet && (
                <Field id={fid('safetyDataSheetCode')} label="Dokumentnamn för databladet">
                  {textInput('safetyDataSheetCode', { extra: 'font-mono', placeholder: 't.ex. SDB-FOG-01' })}
                </Field>
              )}
            </div>
            <div className="space-y-2">
              <label className="flex min-h-8 items-center gap-2 text-xs font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={form.requiresPpe}
                  onChange={(e) => set('requiresPpe', e.target.checked)}
                  className="h-4 w-4 rounded border-[#CFD5D2] accent-[#134E4A]"
                />
                Kräver skyddsutrustning (PPE)
              </label>
              <p className="text-[11.5px] text-[#4B5563]">{PPE_EXPLANATION}</p>
              {form.requiresPpe && (
                <Field id={fid('recommendedPpeSku')} label="Rekommenderad skyddsutrustning (SKU)">
                  {textInput('recommendedPpeSku', { extra: 'font-mono uppercase', placeholder: 't.ex. PPE-HAND-KEM', list: `${uid}-skus` })}
                  <datalist id={`${uid}-skus`}>
                    {allArticles
                      .filter((a) => a.isActive && a.id !== article?.id)
                      .map((a) => <option key={a.id} value={a.sku}>{a.name}</option>)}
                  </datalist>
                </Field>
              )}
            </div>
          </div>
        </fieldset>

        {mode === 'edit' && article && (
          <fieldset className="space-y-3 border-t border-[#E5E8E5] pt-4">
            <legend className="text-xs font-semibold text-[#111827]">Rätta saldo (inventering)</legend>
            <p className="text-[11.5px] text-[#4B5563]">
              Nu: {formatNumber(article.stockQuantity)} {article.unit} i lager, varav{' '}
              {formatNumber(article.reservedQuantity)} reserverat. Använd bara detta för att
              rätta saldot efter inventering — varor från leverantör registreras med ”Ta emot”.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                id={fid('stockAdjustmentDelta')}
                label="Ändra saldot med (+/−)"
                error={visibleError('stockAdjustmentDelta')}
                hint={
                  newStock !== null && deltaValue !== 0
                    ? `Nytt saldo blir ${formatNumber(newStock)} ${article.unit}.`
                    : 'T.ex. −2 om två saknas vid inventering.'
                }
              >
                {textInput('stockAdjustmentDelta', { decimal: true, extra: 'tabular-nums', placeholder: 't.ex. -2 eller 5', hint: 'x' })}
              </Field>
              <Field
                id={fid('adjustmentNote')}
                label="Orsak"
                required={deltaValue !== null && deltaValue !== 0}
                error={visibleError('adjustmentNote')}
              >
                {textInput('adjustmentNote', { placeholder: 't.ex. Inventering december' })}
              </Field>
            </div>
          </fieldset>
        )}

        {mode === 'edit' && (
          <fieldset className="space-y-2 border-t border-[#E5E8E5] pt-4">
            <legend className="text-xs font-semibold text-[#111827]">Sortiment</legend>
            <label className="flex min-h-8 items-center gap-2 text-xs font-medium text-[#111827]">
              <input
                id={fid('isActive')}
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => set('isActive', e.target.checked)}
                aria-describedby={`${fid('isActive')}-help`}
                className="h-4 w-4 rounded border-[#CFD5D2] accent-[#134E4A]"
              />
              Artikeln är aktiv (kan väljas på nya plocklistor)
            </label>
            <p
              id={`${fid('isActive')}-help`}
              role={visibleError('isActive') ? 'alert' : undefined}
              className={`text-[11.5px] ${visibleError('isActive') ? 'font-medium text-[#B91C1C]' : 'text-[#4B5563]'}`}
            >
              {visibleError('isActive') ??
                'Inaktiva artiklar finns kvar i historiken men kan inte tas emot eller beställas.'}
            </p>
          </fieldset>
        )}

        <p className="text-[11px] text-[#4B5563]">{STOCK_TERMS.unitPrice}</p>

        {serverError && (
          <p role="alert" className="rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
            Artikeln sparades inte: {serverError}
          </p>
        )}
      </form>
    </Drawer>
  )
}
