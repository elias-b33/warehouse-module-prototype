import {
  CheckCircle2,
  FileText,
  PenTool,
  Plus,
  Printer,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Drawer } from '../components/ui/Drawer'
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
  formatSafetyDataSheetCode,
  formatWeight,
  getErrorMessage,
  pluralizeSv,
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

  const [statusFilter, setStatusFilter] = useState<TransportStatus | ''>('')
  const [projectFilter, setProjectFilter] = useState<number | ''>('')

  const [showBookDrawer, setShowBookDrawer] = useState(false)
  const [bookPicklistId, setBookPicklistId] = useState<number>(0)
  const [vehicleName, setVehicleName] = useState(VEHICLE_PRESETS[1].name)
  const [vehicleMaxWeight, setVehicleMaxWeight] = useState(
    String(VEHICLE_PRESETS[1].maxWeightKg),
  )
  const [driverName, setDriverName] = useState('Per Svensson')
  const [plannedDate, setPlannedDate] = useState(toDateInputValue())
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [bookingBusy, setBookingBusy] = useState(false)

  const [signTarget, setSignTarget] = useState<TransportOrderDto | null>(null)
  const [recipientSignature, setRecipientSignature] = useState('')
  const [deliveryNote, setDeliveryNote] = useState(
    'Lossat på arbetsplats utan anmärkning.',
  )
  const [updatingId, setUpdatingId] = useState<number | null>(null)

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

  useEffect(() => {
    if (initialBookPicklistId && picklists.length > 0) {
      setBookPicklistId(initialBookPicklistId)
      const match = picklists.find((p) => p.id === initialBookPicklistId)
      if (match) {
        const proj = projects.find((pr) => pr.id === match.projectId)
        if (proj) setDeliveryAddress(proj.siteAddress)
      }
      setShowBookDrawer(true)
      onConsumedBookTrigger?.()
    }
  }, [initialBookPicklistId, picklists, projects, onConsumedBookTrigger])

  const selectedBookPicklist = useMemo(
    () => picklists.find((p) => p.id === bookPicklistId) ?? null,
    [picklists, bookPicklistId],
  )

  const openBookDrawer = () => {
    const preferred =
      bookablePicklists.find((p) => p.status === 'Packad') ??
      bookablePicklists[0] ??
      picklists[0]
    if (preferred) {
      setBookPicklistId(preferred.id)
      const proj = projects.find((pr) => pr.id === preferred.projectId)
      setDeliveryAddress(proj?.siteAddress ?? '')
    }
    setShowBookDrawer(true)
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
        `${created.vehicleName} · ${formatWeight(created.totalWeightKg)} (${formatPercent(created.weightUtilizationPercent)}).`,
      )
      setShowBookDrawer(false)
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
        `${updated.transportNumber} → ${TRANSPORT_STATUS_LABELS[updated.status]}`,
        updated.vehicleName,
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

  const summary = useMemo(() => {
    const active = transports.filter((t) => t.status !== 'Levererad').length
    const delivered = transports.filter((t) => t.status === 'Levererad').length
    const totalKg = transports.reduce((s, t) => s + t.totalWeightKg, 0)
    return { active, delivered, totalKg }
  }, [transports])

  if (loading && transports.length === 0) {
    return <PageSkeleton />
  }

  const previewMaxWeight = Number(vehicleMaxWeight) || 1
  const previewWeight = selectedBookPicklist?.totalWeightKg ?? 0
  const previewPct = Math.round((previewWeight / previewMaxWeight) * 1000) / 10
  const previewOverweight = previewWeight > previewMaxWeight
  const isWaybillDelivered = waybillTransport?.status === 'Levererad'

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Transporter kunde inte hämtas"
          message={error}
          onRetry={() => void loadData()}
        />
      )}

      {/* Flush Filter & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as TransportStatus | '')
            }
            className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
          >
            <option value="">Alla statusar</option>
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
            className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
          >
            <option value="">Alla projekt</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          <span className="hidden text-xs text-[#6B7280] tabular-nums md:inline">
            {pluralizeSv(summary.active, 'aktiv', 'aktiva')} ·{' '}
            {pluralizeSv(summary.delivered, 'levererad', 'levererade')} ·{' '}
            {formatWeight(summary.totalKg)} totalt
          </span>
        </div>

        <button
          type="button"
          onClick={openBookDrawer}
          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C]"
        >
          <Plus className="h-3.5 w-3.5" />
          Boka transport
        </button>
      </div>

      {/* Dense Enterprise Logistics Table */}
      {transports.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-4 w-4" />}
          title="Inga transporter hittades"
          description="Boka en transport från en packad plocklista för att generera följesedel och leveranskvittens."
          action={
            <button
              type="button"
              onClick={openBookDrawer}
              className="rounded-[5px] bg-[#134E4A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C]"
            >
              + Boka transport
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                <tr>
                  <th className="px-3 py-2.5 whitespace-nowrap">Transport</th>
                  <th className="px-3 py-2.5">Plocklista &amp; Leverans</th>
                  <th className="px-3 py-2.5">Fordon &amp; Chaufför</th>
                  <th className="w-36 px-3 py-2.5 whitespace-nowrap">
                    Kapacitet
                  </th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">
                    Åtgärder
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBE8]">
                {transports.map((tr) => {
                  const clampedPct = Math.min(100, tr.weightUtilizationPercent)
                  const barColor = tr.isOverweight
                    ? 'bg-[#B91C1C]'
                    : tr.weightUtilizationPercent >= 85
                      ? 'bg-[#B45309]'
                      : 'bg-[#134E4A]'

                  return (
                    <tr
                      key={tr.id}
                      className="align-top transition-colors hover:bg-[#F7F8F7]"
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <CodeBadge>{tr.transportNumber}</CodeBadge>
                        <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                          {formatDate(tr.plannedDate)}
                        </p>
                        {tr.isOverweight && (
                          <p className="mt-0.5 text-[10.5px] font-semibold text-[#B91C1C]">
                            Överlast
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <CodeBadge>{tr.picklistNumber}</CodeBadge>
                          <span className="font-medium text-[#111827]">
                            {tr.picklistTitle}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#6B7280]">
                          {tr.projectCode} · {tr.projectName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#4B5563]">
                          {tr.deliveryAddress}
                        </p>
                      </td>

                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[#111827]">
                          {tr.vehicleName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6B7280]">
                          Chaufför: {tr.driverName}
                        </p>
                        {tr.recipientSignature && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#134E4A]">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            Kvitterad: {tr.recipientSignature} (
                            {formatDateTime(tr.deliveredAt)})
                          </p>
                        )}
                      </td>

                      <td className="w-36 px-3 py-2.5 tabular-nums">
                        <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              tr.isOverweight
                                ? 'text-[#B91C1C]'
                                : 'text-[#111827]'
                            }`}
                          >
                            {formatWeight(tr.totalWeightKg)}
                          </span>
                          <span className="font-mono text-[11px] text-[#6B7280]">
                            {formatPercent(tr.weightUtilizationPercent)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E5]">
                          <div
                            className={`h-full ${barColor}`}
                            style={{ width: `${Math.max(3, clampedPct)}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[10.5px] whitespace-nowrap text-[#6B7280]">
                          Max {formatWeight(tr.vehicleMaxWeightKg)}
                        </p>
                      </td>

                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <TransportStatusBadge status={tr.status} />
                      </td>

                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openWaybill(tr)}
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#CFD5D2] bg-white px-2 text-[11px] font-medium whitespace-nowrap text-[#374151] hover:bg-[#F3F4F2]"
                          >
                            <FileText className="h-3 w-3 text-[#6B7280]" />
                            Följesedel
                          </button>

                          {tr.status === 'Planerad' && (
                            <button
                              type="button"
                              disabled={updatingId === tr.id}
                              onClick={() =>
                                void handleQuickStatus(tr, 'Lastad')
                              }
                              className="inline-flex h-7 items-center rounded-[4px] border border-[#CFD5D2] bg-white px-2 text-[11px] font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
                            >
                              Lastad
                            </button>
                          )}

                          {tr.status === 'Lastad' && (
                            <button
                              type="button"
                              disabled={updatingId === tr.id}
                              onClick={() =>
                                void handleQuickStatus(tr, 'UnderTransport')
                              }
                              className="inline-flex h-7 items-center rounded-[4px] border border-[#CFD5D2] bg-white px-2 text-[11px] font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
                            >
                              Starta
                            </button>
                          )}

                          {tr.status !== 'Levererad' && (
                            <button
                              type="button"
                              disabled={updatingId === tr.id}
                              onClick={() => {
                                setSignTarget(tr)
                                setRecipientSignature(
                                  `${operatorName} (Platschef)`,
                                )
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-[#134E4A] px-2.5 text-[11px] font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                            >
                              <PenTool className="h-3 w-3" />
                              Kvittera
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Book Transport Drawer */}
      <Drawer
        open={showBookDrawer}
        onClose={() => setShowBookDrawer(false)}
        title="Boka transport"
        subtitle="Välj plocklista och fordon med automatisk maxlastkontroll"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowBookDrawer(false)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="book-transport-form"
              disabled={bookingBusy || !bookPicklistId}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              <Truck className="h-3.5 w-3.5" />
              {bookingBusy ? 'Bokar…' : 'Bekräfta bokning'}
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
            <label className="block text-xs font-medium text-[#374151]">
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
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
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

          <div>
            <p className="text-xs font-medium text-[#374151]">Snabbval fordon</p>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {VEHICLE_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setVehicleName(preset.name)
                    setVehicleMaxWeight(String(preset.maxWeightKg))
                  }}
                  className={`rounded-[5px] border px-3 py-2 text-left text-xs transition-colors ${
                    vehicleName === preset.name
                      ? 'border-[#134E4A] bg-[#134E4A]/[0.06] text-[#0F3F3C]'
                      : 'border-[#CFD5D2] bg-white text-[#374151] hover:bg-[#F7F8F7]'
                  }`}
                >
                  <p className="font-medium">{preset.name}</p>
                  <p className="text-[11px] text-[#6B7280] tabular-nums">
                    Maxlast {formatWeight(preset.maxWeightKg)}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Fordon / Reg.nr *
              </label>
              <input
                type="text"
                required
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Maxlast (kg) *
              </label>
              <input
                type="number"
                required
                min="100"
                step="any"
                value={vehicleMaxWeight}
                onChange={(e) => setVehicleMaxWeight(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs font-medium tabular-nums focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          {selectedBookPicklist && (
            <div
              className={`rounded-[5px] border p-3 ${
                previewOverweight
                  ? 'border-[#E5B8B8] bg-[#FEF2F2] text-[#7F1D1D]'
                  : 'border-[#D9DDD9] bg-[#F7F8F7] text-[#374151]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium tabular-nums">
                <span>Lastbeläggning</span>
                <span>
                  {formatWeight(previewWeight)} /{' '}
                  {formatWeight(previewMaxWeight)} ({formatPercent(previewPct)})
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E5]">
                <div
                  className={`h-full ${
                    previewOverweight
                      ? 'bg-[#B91C1C]'
                      : previewPct >= 85
                        ? 'bg-[#B45309]'
                        : 'bg-[#134E4A]'
                  }`}
                  style={{ width: `${Math.min(100, previewPct)}%` }}
                />
              </div>
              {previewOverweight && (
                <p className="mt-1.5 text-[11px] font-medium text-[#B91C1C]">
                  Godsvikten överskrider fordonets maxlast. Välj ett fordon med
                  högre lastkapacitet.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Chaufför *
              </label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Planerat leveransdatum *
              </label>
              <input
                type="date"
                required
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Leveransadress
            </label>
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Hämtas från projekt om tomt"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </form>
      </Drawer>

      {/* Delivery Signature Receipt Modal */}
      <Modal
        open={signTarget !== null}
        onClose={() => setSignTarget(null)}
        title="Kvittera leverans"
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
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="sign-delivery-form"
              disabled={!recipientSignature.trim() || updatingId !== null}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Godkänn &amp; kvittera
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
            <label className="block text-xs font-medium text-[#374151]">
              Mottagarens namn / signatur *
            </label>
            <input
              type="text"
              required
              value={recipientSignature}
              onChange={(e) => setRecipientSignature(e.target.value)}
              placeholder="t.ex. Johan Lindqvist (Platschef)"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs font-medium focus:border-[#134E4A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Leveransnotering / Skadekontroll
            </label>
            <textarea
              rows={2}
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </form>
      </Modal>

      {/* Printable Följesedel Modal */}
      <Modal
        open={waybillTransport !== null}
        onClose={() => {
          setWaybillTransport(null)
          setWaybillPicklist(null)
        }}
        title="Följesedel & KMA-leveransunderlag"
        subtitle={
          waybillTransport
            ? `${waybillTransport.transportNumber} · ${waybillTransport.picklistNumber}`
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
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Stäng
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C]"
            >
              <Printer className="h-3.5 w-3.5" />
              Skriv ut följesedel
            </button>
          </>
        }
      >
        {waybillTransport && (
          <div className="space-y-5 text-xs text-[#1F2937]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#111827] pb-4">
              <div>
                <p className="font-mono text-[10.5px] font-semibold tracking-widest text-[#6B7280] uppercase">
                  FÖLJESEDEL / MATERIALLEVERANS
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#111827]">
                  ByggKMA Centrallager AB
                </h2>
                <p className="text-[#6B7280]">
                  Logistikgatan 12, 171 54 Solna · KMA-certifierad
                  materialhantering
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-mono text-sm font-bold text-[#111827]">
                  {waybillTransport.transportNumber}
                </p>
                <p className="text-[#4B5563]">
                  Plocklista: <strong>{waybillTransport.picklistNumber}</strong>
                </p>
                <p className="text-[#4B5563]">
                  Planerad: {formatDate(waybillTransport.plannedDate)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[5px] border border-[#D9DDD9] p-3.5">
                <p className="text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
                  Mottagare &amp; Byggarbetsplats
                </p>
                <p className="mt-1 font-semibold text-[#111827]">
                  {waybillTransport.projectCode} —{' '}
                  {waybillTransport.projectName}
                </p>
                <p className="mt-0.5 text-[#4B5563]">
                  {waybillTransport.deliveryAddress}
                </p>
                {waybillPicklist?.notes && (
                  <p className="mt-2 border-t border-[#E8EBE8] pt-2 text-[11px] text-[#4B5563]">
                    <strong>Instruktion:</strong> {waybillPicklist.notes}
                  </p>
                )}
              </div>

              <div className="rounded-[5px] border border-[#D9DDD9] p-3.5">
                <p className="text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
                  Transport &amp; Vikt
                </p>
                <p className="mt-1 font-semibold text-[#111827]">
                  {waybillTransport.vehicleName}
                </p>
                <p className="mt-0.5 text-[#4B5563]">
                  Chaufför: {waybillTransport.driverName}
                </p>
                <p className="mt-0.5 text-[#4B5563] tabular-nums">
                  Bruttovikt:{' '}
                  <strong>{formatWeight(waybillTransport.totalWeightKg)}</strong>{' '}
                  (max {formatWeight(waybillTransport.vehicleMaxWeightKg)})
                </p>
              </div>
            </div>

            {loadingWaybill ? (
              <p className="py-6 text-center text-[#6B7280]">
                Laddar artikelrader och KMA-dokument…
              </p>
            ) : waybillPicklist ? (
              <>
                <div className="overflow-hidden rounded-[5px] border border-[#D9DDD9]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                      <tr>
                        <th className="px-3 py-2 whitespace-nowrap">Hylla</th>
                        <th className="px-3 py-2 whitespace-nowrap">SKU</th>
                        <th className="px-3 py-2">Artikelbenämning</th>
                        <th className="px-3 py-2">Miljö / SDB</th>
                        {isWaybillDelivered ? (
                          <th className="px-3 py-2 text-right whitespace-nowrap">
                            Levererat
                          </th>
                        ) : (
                          <>
                            <th className="px-3 py-2 text-right whitespace-nowrap">
                              Beställt
                            </th>
                            <th className="px-3 py-2 text-right whitespace-nowrap">
                              Plockat
                            </th>
                          </>
                        )}
                        <th className="px-3 py-2 text-right whitespace-nowrap">
                          Vikt
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EBE8]">
                      {waybillPicklist.items.map((item) => {
                        const deliveredQty =
                          item.pickedQuantity > 0
                            ? item.pickedQuantity
                            : item.requestedQuantity
                        return (
                          <tr key={item.id}>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <ShelfBadge
                                location={item.shelfLocationSnapshot}
                              />
                            </td>
                            <td className="px-3 py-2 font-mono font-medium whitespace-nowrap">
                              {item.articleSku}
                            </td>
                            <td className="px-3 py-2 font-medium text-[#111827]">
                              {item.articleName}
                            </td>
                            <td className="px-3 py-2 text-[11px] text-[#4B5563]">
                              {item.ecoCertification}
                              {item.safetyDataSheetCode
                                ? ` · ${formatSafetyDataSheetCode(item.safetyDataSheetCode)}`
                                : ''}
                            </td>
                            {isWaybillDelivered ? (
                              <td className="px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums">
                                {formatNumber(deliveredQty)} {item.unit}
                              </td>
                            ) : (
                              <>
                                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                                  {formatNumber(item.requestedQuantity)}{' '}
                                  {item.unit}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums">
                                  {formatNumber(item.pickedQuantity)}{' '}
                                  {item.unit}
                                </td>
                              </>
                            )}
                            <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                              {formatWeight(item.lineWeightKg)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="border-l-[3px] border-[#134E4A] bg-[#F7F8F7] py-2 pr-3 pl-3 text-[11px] text-[#374151]">
                  <strong className="text-[#111827]">
                    KMA- &amp; Säkerhetsdatablad medföljer digitalt.
                  </strong>{' '}
                  Projektkrav: {waybillPicklist.project.kmaRequirements}
                </div>

                <div className="grid grid-cols-2 gap-6 border-t border-[#D9DDD9] pt-4">
                  <div>
                    <p className="text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
                      Avsändare (Centrallager)
                    </p>
                    <p className="mt-3 border-b border-[#CFD5D2] pb-1 font-medium">
                      {waybillPicklist.createdBy}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
                      Mottagarens kvittens
                    </p>
                    <p className="mt-3 border-b border-[#CFD5D2] pb-1 font-semibold text-[#111827]">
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
