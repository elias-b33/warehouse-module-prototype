import { Truck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '../../lib/api'
import {
  PICKLIST_STATUS_LABELS,
  formatPercent,
  formatWeight,
  getErrorMessage,
  toDateInputValue,
} from '../../lib/format'
import { validateDecimal } from '../../lib/numberInput'
import type {
  PicklistSummaryDto,
  ProjectListItemDto,
  TransportOrderDto,
} from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { useToast } from '../ui/ToastProvider'
import { Field } from '../common/Field'
import { buttonClass, describedBy, inputClass } from '../common/formStyles'
import { BOOKABLE_PICKLIST_STATUSES } from './transportFlow'

const VEHICLE_PRESETS = [
  { name: 'Skåpbil VW Crafter (KMA 204)', maxWeightKg: 1200 },
  { name: 'Flakbil Mercedes Sprinter (XYZ 789)', maxWeightKg: 1800 },
  { name: 'Lastbil Scania med bakgavellyft (DEF 456)', maxWeightKg: 6500 },
  { name: 'Kranbil Volvo FH (ABC 123)', maxWeightKg: 12000 },
]

function localToday(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

interface BookTransportDrawerProps {
  picklists: PicklistSummaryDto[]
  projects: ProjectListItemDto[]
  transports: TransportOrderDto[]
  initialPicklistId?: number
  onClose: () => void
  onBooked: (created: TransportOrderDto) => void
}

export function BookTransportDrawer({
  picklists,
  projects,
  transports,
  initialPicklistId,
  onClose,
  onBooked,
}: BookTransportDrawerProps) {
  const toast = useToast()

  const activeBookingByPicklist = useMemo(() => {
    const map = new Map<number, string>()
    for (const t of transports) {
      if (t.status !== 'Levererad') map.set(t.picklistId, t.transportNumber)
    }
    return map
  }, [transports])

  const bookable = useMemo(
    () =>
      picklists.filter(
        (p) =>
          BOOKABLE_PICKLIST_STATUSES.includes(p.status) &&
          !activeBookingByPicklist.has(p.id),
      ),
    [picklists, activeBookingByPicklist],
  )

  const siteAddressFor = (picklistId: number) => {
    const pl = picklists.find((p) => p.id === picklistId)
    return projects.find((pr) => pr.id === pl?.projectId)?.siteAddress ?? ''
  }

  const initialId =
    (initialPicklistId && bookable.some((p) => p.id === initialPicklistId)
      ? initialPicklistId
      : (bookable.find((p) => p.status === 'Packad') ?? bookable[0])?.id) ?? 0

  const [picklistId, setPicklistId] = useState<number>(initialId)
  const [vehicleName, setVehicleName] = useState(VEHICLE_PRESETS[1].name)
  const [maxWeight, setMaxWeight] = useState(String(VEHICLE_PRESETS[1].maxWeightKg))
  const [driverName, setDriverName] = useState('Per Svensson')
  const [plannedDate, setPlannedDate] = useState(() => {
    const suggested = toDateInputValue()
    return suggested < localToday() ? localToday() : suggested
  })
  const [deliveryAddress, setDeliveryAddress] = useState(() => siteAddressFor(initialId))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  // Explain why a deep-linked picklist could not be preselected.
  const initialProblem = (() => {
    if (!initialPicklistId || initialPicklistId === initialId) return null
    const pl = picklists.find((p) => p.id === initialPicklistId)
    if (!pl) return null
    const booked = activeBookingByPicklist.get(pl.id)
    if (booked) return `${pl.picklistNumber} är redan bokad på ${booked}.`
    return `${pl.picklistNumber} kan inte bokas i status ”${PICKLIST_STATUS_LABELS[pl.status]}”. Plocklistan måste vara godkänd och inte levererad.`
  })()

  const selected = picklists.find((p) => p.id === picklistId) ?? null
  const weightResult = validateDecimal(maxWeight, {
    label: 'Maxlast',
    required: true,
    min: 0,
    minExclusive: true,
    max: 60000,
  })
  const maxKg = weightResult.ok && weightResult.value ? weightResult.value : null
  const loadKg = selected?.totalWeightKg ?? 0
  const loadPct = maxKg ? Math.round((loadKg / maxKg) * 1000) / 10 : 0
  const overweight = maxKg !== null && loadKg > maxKg
  const today = localToday()

  const errors: Record<string, string> = {}
  if (!picklistId) errors.picklist = 'Välj vilken plocklista som ska levereras.'
  if (!vehicleName.trim()) errors.vehicle = 'Ange fordon eller registreringsnummer.'
  if (!weightResult.ok) errors.weight = weightResult.error
  else if (overweight)
    errors.weight = `Godset väger ${formatWeight(loadKg)} — mer än fordonets maxlast. Välj ett större fordon.`
  if (!driverName.trim()) errors.driver = 'Ange chaufförens namn.'
  if (!plannedDate) errors.date = 'Välj leveransdatum.'
  else if (plannedDate < today) errors.date = 'Leveransdatumet kan inte ligga bakåt i tiden.'
  const err = (key: string) =>
    key === 'weight' && overweight ? errors.weight : submitted ? errors[key] ?? null : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    if (Object.keys(errors).length > 0 || maxKg === null) return
    setBusy(true)
    try {
      const created = await api.createTransport({
        picklistId,
        vehicleName: vehicleName.trim(),
        vehicleMaxWeightKg: maxKg,
        driverName: driverName.trim(),
        plannedDate: new Date(`${plannedDate}T07:00:00Z`).toISOString(),
        deliveryAddress: deliveryAddress.trim() || null,
      })
      toast.success(
        `Transport ${created.transportNumber} är bokad`,
        `${created.vehicleName}, ${formatWeight(created.totalWeightKg)} (${formatPercent(created.weightUtilizationPercent)} av maxlast). Bokningen skickas till transportören.`,
      )
      onBooked(created)
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Boka transport"
      subtitle="Välj plocklista och fordon — vikten kontrolleras mot fordonets maxlast"
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Avbryt
          </button>
          <button
            type="submit"
            form="book-transport-form"
            disabled={busy || bookable.length === 0}
            className={buttonClass('primary')}
          >
            <Truck aria-hidden="true" className="h-3.5 w-3.5" />
            {busy ? 'Bokar…' : 'Boka transport'}
          </button>
        </>
      }
    >
      <form id="book-transport-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {initialProblem && (
          <p role="status" className="rounded-[5px] border border-[#F2D9A6] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
            {initialProblem}
          </p>
        )}

        {bookable.length === 0 ? (
          <p className="rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] px-3 py-3 text-xs text-[#374151]">
            Det finns ingen plocklista att boka just nu. En plocklista kan bokas när den är
            godkänd och inte redan har en aktiv transport. Godkänn plocklistor under
            ”Plocklistor &amp; AI”.
          </p>
        ) : (
          <Field
            id="book-picklist"
            label="Plocklista"
            required
            error={err('picklist')}
            hint="Endast godkända plocklistor utan aktiv transport visas. Transporten kan lastas först när plocklistan är packad."
          >
            <select
              id="book-picklist"
              value={picklistId}
              onChange={(e) => {
                const id = Number(e.target.value)
                setPicklistId(id)
                setDeliveryAddress(siteAddressFor(id))
              }}
              aria-invalid={Boolean(err('picklist'))}
              aria-describedby={describedBy('book-picklist', true, err('picklist'))}
              className={inputClass(Boolean(err('picklist')))}
            >
              <option value={0}>Välj plocklista…</option>
              {bookable.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.picklistNumber} · {pl.title} · {pl.projectCode} — {PICKLIST_STATUS_LABELS[pl.status]}, {formatWeight(pl.totalWeightKg)}
                </option>
              ))}
            </select>
          </Field>
        )}

        <fieldset>
          <legend className="text-xs font-medium text-[#374151]">Välj fordon</legend>
          <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {VEHICLE_PRESETS.map((preset) => {
              const tooSmall = loadKg > preset.maxWeightKg
              const active = vehicleName === preset.name
              return (
                <button
                  key={preset.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setVehicleName(preset.name)
                    setMaxWeight(String(preset.maxWeightKg))
                  }}
                  className={`rounded-[5px] border px-3 py-2 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none ${
                    active ? 'border-[#134E4A] bg-[#134E4A]/[0.06] text-[#0F3F3C]' : 'border-[#CFD5D2] bg-white text-[#374151] hover:bg-[#F7F8F7]'
                  }`}
                >
                  <span className="block font-medium">{preset.name}</span>
                  <span className={`block text-[11px] tabular-nums ${tooSmall ? 'font-medium text-[#B91C1C]' : 'text-[#4B5563]'}`}>
                    Maxlast {formatWeight(preset.maxWeightKg)}
                    {tooSmall && selected ? ' — för liten för den här lasten' : ''}
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field id="book-vehicle" label="Fordon / reg.nr" required error={err('vehicle')}>
            <input
              id="book-vehicle"
              type="text"
              value={vehicleName}
              onChange={(e) => setVehicleName(e.target.value)}
              aria-invalid={Boolean(err('vehicle'))}
              aria-describedby={describedBy('book-vehicle', null, err('vehicle'))}
              className={inputClass(Boolean(err('vehicle')))}
            />
          </Field>
          <Field id="book-weight" label="Maxlast (kg)" required error={err('weight')}>
            <input
              id="book-weight"
              type="text"
              inputMode="decimal"
              value={maxWeight}
              onChange={(e) => setMaxWeight(e.target.value)}
              aria-invalid={Boolean(err('weight'))}
              aria-describedby={describedBy('book-weight', null, err('weight'))}
              className={inputClass(Boolean(err('weight')), 'tabular-nums')}
            />
          </Field>
        </div>

        {selected && maxKg !== null && (
          <div
            className={`rounded-[5px] border p-3 text-xs ${
              overweight ? 'border-[#E5B8B8] bg-[#FEF2F2] text-[#7F1D1D]' : 'border-[#D9DDD9] bg-[#F7F8F7] text-[#374151]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-medium tabular-nums">
              <span>Lastvikt</span>
              <span>
                {formatWeight(loadKg)} av {formatWeight(maxKg)} ({formatPercent(loadPct)})
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E5]" aria-hidden="true">
              <div
                className={`h-full ${overweight ? 'bg-[#B91C1C]' : loadPct >= 85 ? 'bg-[#B45309]' : 'bg-[#134E4A]'}`}
                style={{ width: `${Math.min(100, loadPct)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11.5px]">
              {overweight
                ? 'För tungt för fordonet — välj ett större fordon eller dela upp leveransen.'
                : loadPct >= 85
                  ? 'Nära maxlast — kontrollera att godset får plats.'
                  : 'Lasten ryms i fordonet.'}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field id="book-driver" label="Chaufför" required error={err('driver')}>
            <input
              id="book-driver"
              type="text"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              aria-invalid={Boolean(err('driver'))}
              aria-describedby={describedBy('book-driver', null, err('driver'))}
              className={inputClass(Boolean(err('driver')))}
            />
          </Field>
          <Field id="book-date" label="Leveransdatum" required error={err('date')}>
            <input
              id="book-date"
              type="date"
              min={today}
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              aria-invalid={Boolean(err('date'))}
              aria-describedby={describedBy('book-date', null, err('date'))}
              className={inputClass(Boolean(err('date')))}
            />
          </Field>
        </div>

        <Field id="book-address" label="Leveransadress" hint="Hämtas från projektet. Ändra om godset ska till en annan plats.">
          <input
            id="book-address"
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            aria-describedby="book-address-hint"
            className={inputClass()}
          />
        </Field>

        {serverError && (
          <p role="alert" className="rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
            Transporten bokades inte: {serverError}
          </p>
        )}
      </form>
    </Drawer>
  )
}
