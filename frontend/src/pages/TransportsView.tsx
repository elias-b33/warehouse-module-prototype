import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FileText,
  MapPin,
  PenTool,
  Plus,
  Printer,
  Scale,
  Truck,
  User,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import {
  CodeBadge,
  ShelfBadge,
  TransportStatusBadge,
} from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  PICKLIST_STATUS_LABELS,
  TRANSPORT_STATUS_LABELS,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatWeight,
  getErrorMessage,
  toDateInputValue,
} from '../lib/format'
import type {
  PicklistDetailDto,
  PicklistSummaryDto,
  ProjectListItemDto,
  TransportOrderDto,
  TransportStatus,
} from '../types/api'

interface TransportsViewProps {
  initialBookPicklistId?: number
  onConsumedBookTrigger?: () => void
  operatorName: string
  refreshSignal: number
  onDataMutated: () => void
}

const VEHICLE_PRESETS = [
  { name: 'Skåpbil VW Crafter (KMA 204)', maxWeightKg: 1200 },
  { name: 'Flakbil Mercedes Sprinter (XYZ 789)', maxWeightKg: 1800 },
  { name: 'Lastbil Scania med bakgavellyft (DEF 456)', maxWeightKg: 6500 },
  { name: 'Kranbil Volvo FH (ABC 123)', maxWeightKg: 12000 },
]

export function TransportsView({
  initialBookPicklistId,
  onConsumedBookTrigger,
  operatorName,
  refreshSignal,
  onDataMutated,
}: TransportsViewProps) {
  const toast = useToast()

  const [transports, setTransports] = useState<TransportOrderDto[]>([])
  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [picklists, setPicklists] = useState<PicklistSummaryDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [statusFilter, setStatusFilter] = useState<TransportStatus | ''>('')
  const [projectFilter, setProjectFilter] = useState<number | ''>('')

  // Book Transport Modal
  const [showBookModal, setShowBookModal] = useState(false)
  const [bookPicklistId, setBookPicklistId] = useState<number>(0)
  const [vehicleName, setVehicleName] = useState(VEHICLE_PRESETS[1].name)
  const [vehicleMaxWeight, setVehicleMaxWeight] = useState(
    String(VEHICLE_PRESETS[1].maxWeightKg),
  )
  const [driverName, setDriverName] = useState('Per Svensson')
  const [plannedDate, setPlannedDate] = useState(toDateInputValue())
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [bookingBusy, setBookingBusy] = useState(false)

  // Delivery Receipt Modal
  const [signTarget, setSignTarget] = useState<TransportOrderDto | null>(null)
  const [recipientSignature, setRecipientSignature] = useState('')
  const [deliveryNote, setDeliveryNote] = useState(
    'Lossat på arbetsplats utan anmärkning.',
  )
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  // Printable Följesedel Modal
  const [waybillTransport, setWaybillTransport] =
    useState<TransportOrderDto | null>(null)
  const [waybillPicklist, setWaybillPicklist] =
    useState<PicklistDetailDto | null>(null)
  const [loadingWaybill, setLoadingWaybill] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [trList, projList, plList] = await Promise.all([
        api.getTransports({
          status: statusFilter || undefined,
          projectId: projectFilter === '' ? undefined : projectFilter,
        }),
        api.getProjects(),
        api.getPicklists(),
      ])
      setTransports(trList)
      setProjects(projList)
      setPicklists(plList)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, projectFilter])

  useEffect(() => {
    void loadData()
  }, [loadData, refreshSignal])

  const bookablePicklists = useMemo(
    () =>
      picklists.filter(
        (p) =>
          p.status === 'Packad' ||
          p.status === 'UnderPlock' ||
          p.status === 'Godkänd' ||
          p.status === 'Skickad',
      ),
    [picklists],
  )

  // Auto-open book modal if navigated from a packed picklist
  useEffect(() => {
    if (initialBookPicklistId && picklists.length > 0) {
      setBookPicklistId(initialBookPicklistId)
      const match = picklists.find((p) => p.id === initialBookPicklistId)
      if (match) {
        const proj = projects.find((pr) => pr.id === match.projectId)
        if (proj) setDeliveryAddress(proj.siteAddress)
      }
      setShowBookModal(true)
      onConsumedBookTrigger?.()
    }
  }, [initialBookPicklistId, picklists, projects, onConsumedBookTrigger])

  const selectedBookPicklist = useMemo(
    () => picklists.find((p) => p.id === bookPicklistId) ?? null,
    [picklists, bookPicklistId],
  )

  const openBookModal = () => {
    const preferred =
      bookablePicklists.find((p) => p.status === 'Packad') ??
      bookablePicklists[0] ??
      picklists[0]
    if (preferred) {
      setBookPicklistId(preferred.id)
      const proj = projects.find((pr) => pr.id === preferred.projectId)
      setDeliveryAddress(proj?.siteAddress ?? '')
    }
    setShowBookModal(true)
  }

  const handleBookTransport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bookPicklistId || !vehicleName.trim() || !driverName.trim()) return
    setBookingBusy(true)
    try {
      const created = await api.createTransport({
        picklistId: bookPicklistId,
        vehicleName: vehicleName.trim(),
        vehicleMaxWeightKg: Number(vehicleMaxWeight) || 1500,
        driverName: driverName.trim(),
        plannedDate: new Date(`${plannedDate}T07:00:00Z`).toISOString(),
        deliveryAddress: deliveryAddress.trim() || null,
      })
      toast.success(
        `Transport ${created.transportNumber} bokad`,
        `${created.vehicleName} · Lastvikt ${formatWeight(created.totalWeightKg)} (${formatPercent(created.weightUtilizationPercent)}).`,
      )
      setShowBookModal(false)
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Transportbokning misslyckades', getErrorMessage(err))
    } finally {
      setBookingBusy(false)
    }
  }

  const handleQuickStatus = async (
    tr: TransportOrderDto,
    targetStatus: TransportStatus,
  ) => {
    setUpdatingId(tr.id)
    try {
      const updated = await api.updateTransportStatus(tr.id, {
        targetStatus,
        performedBy: operatorName,
      })
      toast.success(
        `Transport ${updated.transportNumber} → ${TRANSPORT_STATUS_LABELS[updated.status]}`,
        `${updated.vehicleName} uppdaterad.`,
      )
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Kunde inte uppdatera transport', getErrorMessage(err))
    } finally {
      setUpdatingId(null)
    }
  }

  const handleConfirmDelivery = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!signTarget || !recipientSignature.trim()) return
    setUpdatingId(signTarget.id)
    try {
      const updated = await api.updateTransportStatus(signTarget.id, {
        targetStatus: 'Levererad',
        performedBy: operatorName,
        recipientSignature: recipientSignature.trim(),
        note: deliveryNote.trim() || null,
      })
      toast.success(
        `Leverans kvitterad — ${updated.transportNumber}`,
        `Mottagen av ${updated.recipientSignature}. Plocklista ${updated.picklistNumber} markerad levererad.`,
      )
      setSignTarget(null)
      setRecipientSignature('')
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Kunde inte kvittera leverans', getErrorMessage(err))
    } finally {
      setUpdatingId(null)
    }
  }

  const openWaybill = async (tr: TransportOrderDto) => {
    setWaybillTransport(tr)
    setWaybillPicklist(null)
    setLoadingWaybill(true)
    try {
      const pl = await api.getPicklist(tr.picklistId)
      setWaybillPicklist(pl)
    } catch (err) {
      toast.error('Kunde inte hämta följesedel', getErrorMessage(err))
    } finally {
      setLoadingWaybill(false)
    }
  }

  if (loading && transports.length === 0) {
    return <PageSkeleton />
  }

  const previewMaxWeight = Number(vehicleMaxWeight) || 1
  const previewWeight = selectedBookPicklist?.totalWeightKg ?? 0
  const previewPct = Math.round((previewWeight / previewMaxWeight) * 1000) / 10
  const previewOverweight = previewWeight > previewMaxWeight

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Transporter kunde inte hämtas"
          message={error}
          onRetry={() => void loadData()}
        />
      )}

      {/* Filter & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as TransportStatus | '')
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
          >
            <option value="">Alla transportstatusar</option>
            <option value="Planerad">Planerad</option>
            <option value="Lastad">Lastad</option>
            <option value="UnderTransport">Under transport</option>
            <option value="Levererad">Levererad</option>
          </select>

          <select
            value={projectFilter}
            onChange={(e) =>
              setProjectFilter(e.target.value ? Number(e.target.value) : '')
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
          >
            <option value="">Alla projekt</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openBookModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Boka transport
        </button>
      </div>

      {/* Transport Cards */}
      {transports.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-5 w-5" />}
          title="Inga transporter hittades"
          description="Boka en ny transport från en packad plocklista för att skapa följesedel och leveranskvittens."
          action={
            <button
              type="button"
              onClick={openBookModal}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              + Boka transport
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {transports.map((tr) => {
            const clampedPct = Math.min(100, tr.weightUtilizationPercent)
            const barColor = tr.isOverweight
              ? 'bg-red-600'
              : tr.weightUtilizationPercent >= 80
                ? 'bg-amber-500'
                : 'bg-blue-600'

            return (
              <article
                key={tr.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CodeBadge className="text-sm">
                        {tr.transportNumber}
                      </CodeBadge>
                      <TransportStatusBadge status={tr.status} />
                      {tr.isOverweight && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                          <AlertTriangle className="h-3 w-3" />
                          Överlast!
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(tr.plannedDate)}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CodeBadge>{tr.picklistNumber}</CodeBadge>
                      <h3 className="text-sm font-bold text-slate-900">
                        {tr.picklistTitle}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-600">
                      {tr.projectCode} · {tr.projectName}
                    </p>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 ring-1 ring-slate-200/80 sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 shrink-0 text-blue-600" />
                      <span className="truncate font-semibold text-slate-900">
                        {tr.vehicleName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>Chaufför: {tr.driverName}</span>
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{tr.deliveryAddress}</span>
                    </div>
                  </div>

                  {/* Vehicle Weight Capacity Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                        <Scale className="h-3.5 w-3.5 text-slate-500" />
                        Fordonskapacitet (lastvikt)
                      </span>
                      <span
                        className={`font-bold ${
                          tr.isOverweight ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {formatWeight(tr.totalWeightKg)} /{' '}
                        {formatWeight(tr.vehicleMaxWeightKg)} (
                        {formatPercent(tr.weightUtilizationPercent)})
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${clampedPct}%` }}
                      />
                    </div>
                  </div>

                  {tr.recipientSignature && (
                    <div className="mt-3.5 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Kvitterad av: {tr.recipientSignature}
                      </span>
                      <span className="text-[11px] text-emerald-800">
                        {formatDateTime(tr.deliveredAt)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => void openWaybill(tr)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    Följesedel
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {tr.status === 'Planerad' && (
                      <button
                        type="button"
                        disabled={updatingId === tr.id}
                        onClick={() => void handleQuickStatus(tr, 'Lastad')}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        Markera lastad
                      </button>
                    )}
                    {tr.status === 'Lastad' && (
                      <button
                        type="button"
                        disabled={updatingId === tr.id}
                        onClick={() =>
                          void handleQuickStatus(tr, 'UnderTransport')
                        }
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        Starta transport
                      </button>
                    )}
                    {tr.status !== 'Levererad' && (
                      <button
                        type="button"
                        disabled={updatingId === tr.id}
                        onClick={() => {
                          setSignTarget(tr)
                          setRecipientSignature(`${operatorName} (Platschef)`)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        Kvittera leverans
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Book Transport Modal */}
      <Modal
        open={showBookModal}
        onClose={() => setShowBookModal(false)}
        title="Boka ny transport"
        subtitle="Välj packad plocklista och fordon med automatisk maxlastkontroll"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowBookModal(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="book-transport-form"
              disabled={bookingBusy || !bookPicklistId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Truck className="h-4 w-4" />
              {bookingBusy ? 'Bokar transport…' : 'Bekräfta bokning'}
            </button>
          </>
        }
      >
        <form
          id="book-transport-form"
          onSubmit={(e) => void handleBookTransport(e)}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Plocklista *
            </label>
            <select
              required
              value={bookPicklistId}
              onChange={(e) => {
                const nextId = Number(e.target.value)
                setBookPicklistId(nextId)
                const pl = picklists.find((p) => p.id === nextId)
                if (pl) {
                  const proj = projects.find((pr) => pr.id === pl.projectId)
                  if (proj) setDeliveryAddress(proj.siteAddress)
                }
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value={0}>Välj plocklista…</option>
              {picklists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  [{pl.picklistNumber}] {pl.title} — {pl.projectCode} ·{' '}
                  {PICKLIST_STATUS_LABELS[pl.status]} ·{' '}
                  {formatWeight(pl.totalWeightKg)}
                </option>
              ))}
            </select>
          </div>

          {/* Preset Vehicles */}
          <div>
            <p className="text-xs font-semibold text-slate-700">
              Snabbval fordon
            </p>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {VEHICLE_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setVehicleName(preset.name)
                    setVehicleMaxWeight(String(preset.maxWeightKg))
                  }}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    vehicleName === preset.name
                      ? 'border-blue-500 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-semibold">{preset.name}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Maxlast: {formatWeight(preset.maxWeightKg)}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Fordon / Reg.nr *
              </label>
              <input
                type="text"
                required
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Maxlast (kg) *
              </label>
              <input
                type="number"
                required
                min="100"
                step="any"
                value={vehicleMaxWeight}
                onChange={(e) => setVehicleMaxWeight(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold tabular-nums focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Live Weight Capacity Preview */}
          {selectedBookPicklist && (
            <div
              className={`rounded-xl border p-3.5 ${
                previewOverweight
                  ? 'border-red-300 bg-red-50 text-red-950'
                  : 'border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                <span>Beräknad lastbeläggning</span>
                <span>
                  {formatWeight(previewWeight)} /{' '}
                  {formatWeight(previewMaxWeight)} ({formatPercent(previewPct)})
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-200">
                <div
                  className={`h-full rounded-full ${
                    previewOverweight
                      ? 'bg-red-600'
                      : previewPct >= 80
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.min(100, previewPct)}%` }}
                />
              </div>
              {previewOverweight && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-700">
                  Varning: Godsvikten överskrider fordonets maxlast. Välj ett
                  större fordon (t.ex. Kranbil eller Scania).
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Chaufför *
              </label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Planerat leveransdatum *
              </label>
              <input
                type="date"
                required
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Leveransadress
            </label>
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Hämtas från projekt om tomt"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
        </form>
      </Modal>

      {/* Delivery Signature Receipt Modal */}
      <Modal
        open={signTarget !== null}
        onClose={() => setSignTarget(null)}
        title="Kvittera leverans på arbetsplats"
        subtitle={
          signTarget
            ? `${signTarget.transportNumber} · ${signTarget.picklistNumber} → ${signTarget.deliveryAddress}`
            : undefined
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSignTarget(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="sign-delivery-form"
              disabled={!recipientSignature.trim() || updatingId !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Godkänn &amp; kvittera leverans
            </button>
          </>
        }
      >
        <form
          id="sign-delivery-form"
          onSubmit={(e) => void handleConfirmDelivery(e)}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Mottagarens namn / signatur *
            </label>
            <input
              type="text"
              required
              value={recipientSignature}
              onChange={(e) => setRecipientSignature(e.target.value)}
              placeholder="t.ex. Johan Lindqvist (Platschef)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Leveransnotering / Skadekontroll
            </label>
            <textarea
              rows={2}
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </form>
      </Modal>

      {/* Printable Följesedel (Waybill) Modal */}
      <Modal
        open={waybillTransport !== null}
        onClose={() => {
          setWaybillTransport(null)
          setWaybillPicklist(null)
        }}
        title="Följesedel & KMA-leveransunderlag"
        subtitle={
          waybillTransport
            ? `${waybillTransport.transportNumber} · Plocklista ${waybillTransport.picklistNumber}`
            : undefined
        }
        size="xl"
        printableClassName="printable-waybill"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setWaybillTransport(null)
                setWaybillPicklist(null)
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Stäng
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              Skriv ut följesedel
            </button>
          </>
        }
      >
        {waybillTransport && (
          <div className="space-y-5 text-xs text-slate-800">
            {/* Document Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
              <div>
                <p className="text-[11px] font-bold tracking-widest text-amber-700 uppercase">
                  FÖLJESEDEL / MATERIALLEVERANS
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950">
                  ByggKMA Centrallager AB
                </h2>
                <p className="text-slate-500">
                  Logistikgatan 12, 171 54 Solna · KMA-certifierad materialhantering
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-mono text-base font-bold text-slate-950">
                  {waybillTransport.transportNumber}
                </p>
                <p className="text-slate-600">
                  Plocklista: <strong>{waybillTransport.picklistNumber}</strong>
                </p>
                <p className="text-slate-600">
                  Planerad leverans: {formatDate(waybillTransport.plannedDate)}
                </p>
              </div>
            </div>

            {/* Parties & Vehicle */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3.5">
                <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Mottagare &amp; Byggarbetsplats
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {waybillTransport.projectCode} — {waybillTransport.projectName}
                </p>
                <p className="mt-0.5 text-slate-600">
                  {waybillTransport.deliveryAddress}
                </p>
                {waybillPicklist?.notes && (
                  <p className="mt-2 rounded bg-slate-50 p-2 text-[11px] text-slate-700">
                    <strong>Leveransinstruktion:</strong> {waybillPicklist.notes}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Transport &amp; Vikt
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {waybillTransport.vehicleName}
                </p>
                <p className="mt-0.5 text-slate-600">
                  Chaufför: {waybillTransport.driverName}
                </p>
                <p className="mt-0.5 text-slate-600 tabular-nums">
                  Bruttovikt: <strong>{formatWeight(waybillTransport.totalWeightKg)}</strong>{' '}
                  (max {formatWeight(waybillTransport.vehicleMaxWeightKg)})
                </p>
              </div>
            </div>

            {/* Itemized Delivery Lines */}
            {loadingWaybill ? (
              <p className="py-6 text-center text-slate-500">
                Laddar artikelrader och KMA-dokument…
              </p>
            ) : waybillPicklist ? (
              <>
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold text-slate-700">
                      <tr>
                        <th className="px-3 py-2">Hylla</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2">Artikelbenämning</th>
                        <th className="px-3 py-2">Miljö / SDB</th>
                        <th className="px-3 py-2 text-right">Levererat</th>
                        <th className="px-3 py-2 text-right">Vikt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {waybillPicklist.items.map((item) => {
                        const qty =
                          item.pickedQuantity > 0
                            ? item.pickedQuantity
                            : item.requestedQuantity
                        return (
                          <tr key={item.id}>
                            <td className="px-3 py-2">
                              <ShelfBadge location={item.shelfLocationSnapshot} />
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold">
                              {item.articleSku}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {item.articleName}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-600">
                              {item.ecoCertification}
                              {item.safetyDataSheetCode
                                ? ` · SDB: ${item.safetyDataSheetCode}`
                                : ''}
                            </td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums">
                              {formatNumber(qty)} {item.unit}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {formatWeight(item.lineWeightKg)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* SDB / KMA Compliance Box */}
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-[11px] text-emerald-950">
                  <p className="font-bold">
                    KMA- &amp; Säkerhetsdatablad medföljer digitalt
                  </p>
                  <p className="mt-0.5">
                    Projektkrav: {waybillPicklist.project.kmaRequirements}
                  </p>
                </div>

                {/* Signature Area */}
                <div className="grid grid-cols-2 gap-6 border-t border-slate-200 pt-4">
                  <div>
                    <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Avsändare (Centrallager)
                    </p>
                    <p className="mt-3 border-b border-slate-300 pb-1 font-medium">
                      {waybillPicklist.createdBy}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Mottagarens kvittens
                    </p>
                    <p className="mt-3 border-b border-slate-300 pb-1 font-semibold text-slate-900">
                      {waybillTransport.recipientSignature
                        ? `${waybillTransport.recipientSignature} (${formatDateTime(waybillTransport.deliveredAt)})`
                        : 'Ej kvitterad ännu'}
                    </p>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}
      </Modal>
    </div>
  )
}
