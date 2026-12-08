import { Plus, Truck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BookTransportDrawer } from '../components/transports/BookTransportDrawer'
import { DeliveryReceiptModal } from '../components/transports/DeliveryReceiptModal'
import { TransportList } from '../components/transports/TransportList'
import { WaybillModal } from '../components/transports/WaybillModal'
import {
  BOOKABLE_PICKLIST_STATUSES,
  LOADABLE_PICKLIST_STATUSES,
  type TransportAction,
} from '../components/transports/transportFlow'
import { ConfirmDialog } from '../components/common/ConfirmDialog'
import { buttonClass, selectFilterClass } from '../components/common/formStyles'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import { getErrorMessage } from '../lib/format'
import { useAsyncData } from '../lib/useAsyncData'
import type {
  PicklistStatus,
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

interface TransportData {
  transports: TransportOrderDto[]
  projects: ProjectListItemDto[]
  picklists: PicklistSummaryDto[]
}

type StatusFilter = 'active' | 'all' | TransportStatus

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'active', label: 'Pågående' },
  { value: 'Planerad', label: 'Planerade' },
  { value: 'Lastad', label: 'Lastade' },
  { value: 'UnderTransport', label: 'På väg' },
  { value: 'Levererad', label: 'Levererade' },
  { value: 'all', label: 'Alla' },
]

const STATUS_DONE_TEXT: Record<TransportStatus, string> = {
  Planerad: 'planerad',
  Lastad: 'markerad som lastad',
  UnderTransport: 'på väg',
  Levererad: 'levererad',
}

const STATUS_ORDER: Record<TransportStatus, number> = {
  Planerad: 0,
  Lastad: 1,
  UnderTransport: 2,
  Levererad: 3,
}

export function TransportsView({
  initialBookPicklistId,
  onConsumedBookTrigger,
  operatorName,
  refreshSignal,
  onDataMutated,
}: TransportsViewProps) {
  const toast = useToast()

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [projectFilter, setProjectFilter] = useState<number | ''>('')

  const [booking, setBooking] = useState<{ initialPicklistId?: number } | null>(null)
  const [pendingStep, setPendingStep] = useState<{
    transport: TransportOrderDto
    action: Extract<TransportAction, { kind: 'status' }>
  } | null>(null)
  const [signTarget, setSignTarget] = useState<TransportOrderDto | null>(null)
  const [waybillTarget, setWaybillTarget] = useState<TransportOrderDto | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  // Load everything once and filter locally: the booking form needs all transports
  // to know which picklists already have an active transport.
  const { data, error, loading, reload, setData } = useAsyncData<TransportData>(
    async () => {
      const [transports, projects, picklists] = await Promise.all([
        api.getTransports(),
        api.getProjects(),
        api.getPicklists(),
      ])
      return { transports, projects, picklists }
    },
    'transports',
    refreshSignal,
  )
  const transports = useMemo(() => data?.transports ?? [], [data])
  const projects = data?.projects ?? []
  const picklists = useMemo(() => data?.picklists ?? [], [data])

  // "Boka transport" deep link from the picklist page: open the booking form once
  // data has loaded (state adjusted during render, the parent is told in an effect).
  const [handledTrigger, setHandledTrigger] = useState<number | null>(null)
  if (!initialBookPicklistId && handledTrigger !== null) {
    setHandledTrigger(null)
  } else if (initialBookPicklistId && data && handledTrigger !== initialBookPicklistId) {
    setHandledTrigger(initialBookPicklistId)
    setBooking({ initialPicklistId: initialBookPicklistId })
  }
  useEffect(() => {
    if (initialBookPicklistId && handledTrigger === initialBookPicklistId) {
      onConsumedBookTrigger?.()
    }
  }, [initialBookPicklistId, handledTrigger, onConsumedBookTrigger])

  const picklistStatusById = useMemo(
    () => new Map<number, PicklistStatus>(picklists.map((p) => [p.id, p.status])),
    [picklists],
  )

  const counts = useMemo(() => {
    const scoped = transports.filter((t) => projectFilter === '' || t.projectId === projectFilter)
    const c: Record<StatusFilter, number> = {
      active: 0,
      all: scoped.length,
      Planerad: 0,
      Lastad: 0,
      UnderTransport: 0,
      Levererad: 0,
    }
    for (const t of scoped) {
      c[t.status] += 1
      if (t.status !== 'Levererad') c.active += 1
    }
    return c
  }, [transports, projectFilter])

  const waitingForPacking = transports.filter((t) => {
    const s = picklistStatusById.get(t.picklistId)
    return t.status === 'Planerad' && s !== undefined && !LOADABLE_PICKLIST_STATUSES.includes(s)
  }).length

  const bookableCount = useMemo(() => {
    const booked = new Set(transports.filter((t) => t.status !== 'Levererad').map((t) => t.picklistId))
    return picklists.filter((p) => BOOKABLE_PICKLIST_STATUSES.includes(p.status) && !booked.has(p.id)).length
  }, [transports, picklists])

  const visible = useMemo(
    () =>
      transports
        .filter((t) => projectFilter === '' || t.projectId === projectFilter)
        .filter((t) =>
          statusFilter === 'all'
            ? true
            : statusFilter === 'active'
              ? t.status !== 'Levererad'
              : t.status === statusFilter,
        )
        .sort((a, b) => {
          const byStatus =
            (a.status === 'Levererad' ? 1 : 0) - (b.status === 'Levererad' ? 1 : 0)
          if (byStatus !== 0) return byStatus
          if (a.status === 'Levererad') {
            return (b.deliveredAt ?? '').localeCompare(a.deliveredAt ?? '')
          }
          return (
            a.plannedDate.localeCompare(b.plannedDate) ||
            STATUS_ORDER[b.status] - STATUS_ORDER[a.status]
          )
        }),
    [transports, statusFilter, projectFilter],
  )

  const replaceTransport = (updated: TransportOrderDto) =>
    setData((prev) =>
      prev
        ? {
            ...prev,
            transports: prev.transports.some((t) => t.id === updated.id)
              ? prev.transports.map((t) => (t.id === updated.id ? updated : t))
              : [updated, ...prev.transports],
          }
        : prev,
    )

  const afterMutation = (updated: TransportOrderDto) => {
    replaceTransport(updated)
    reload()
    onDataMutated()
  }

  const handleAction = (transport: TransportOrderDto, action: TransportAction) => {
    if (action.kind === 'sign') setSignTarget(transport)
    else setPendingStep({ transport, action })
  }

  const runStatusStep = async () => {
    if (!pendingStep) return
    const { transport, action } = pendingStep
    setBusyId(transport.id)
    try {
      const updated = await api.updateTransportStatus(transport.id, {
        targetStatus: action.target,
        performedBy: operatorName,
      })
      toast.success(`${updated.transportNumber} är ${STATUS_DONE_TEXT[updated.status]}`, updated.vehicleName)
      setPendingStep(null)
      afterMutation(updated)
    } catch (err) {
      toast.error(`${transport.transportNumber} kunde inte uppdateras`, getErrorMessage(err))
      setPendingStep(null)
      reload()
    } finally {
      setBusyId(null)
    }
  }

  if (!data && loading) return <PageSkeleton />
  if (!data && error) {
    return <ErrorBanner title="Transporterna kunde inte hämtas" message={error} onRetry={reload} />
  }

  const filtersActive = statusFilter !== 'active' || projectFilter !== ''

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner title="Transporterna kunde inte uppdateras" message={error} onRetry={reload} />
      )}

      <section aria-label="Transporter i siffror" className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="grid grid-cols-2 gap-px bg-[#E5E7E5] lg:grid-cols-4">
          {(
            [
              { key: 'Planerad', title: 'Att lasta', note: waitingForPacking > 0 ? `${waitingForPacking} väntar på packning` : 'Planerade, inte lastade' },
              { key: 'Lastad', title: 'Lastade', note: 'Klara att köra' },
              { key: 'UnderTransport', title: 'På väg', note: 'Väntar på kvittens' },
              { key: 'Levererad', title: 'Levererade', note: 'Kvitterade av mottagaren' },
            ] as const
          ).map((tile) => (
            <button
              key={tile.key}
              type="button"
              aria-pressed={statusFilter === tile.key}
              onClick={() => setStatusFilter(statusFilter === tile.key ? 'active' : tile.key)}
              className={`min-w-0 px-4 py-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none focus-visible:ring-inset sm:px-5 ${
                statusFilter === tile.key ? 'bg-[#134E4A]/[0.06]' : 'bg-white hover:bg-[#F7F8F7]'
              }`}
            >
              <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">{tile.title}</p>
              <p className="mt-1.5 text-[22px] leading-tight font-bold text-[#111827] tabular-nums">{counts[tile.key]}</p>
              <p className={`mt-1 text-xs ${tile.key === 'Planerad' && waitingForPacking > 0 ? 'font-medium text-[#92400E]' : 'text-[#4B5563]'}`}>
                {tile.note}
              </p>
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D9DDD9] pb-3.5">
        <div className="flex min-w-0 flex-wrap items-end gap-2.5">
          <div className="w-[calc(50%-5px)] min-w-0 sm:w-auto">
            <label htmlFor="tr-status" className="block text-[11px] font-medium text-[#4B5563]">Visa</label>
            <select
              id="tr-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className={`${selectFilterClass} mt-1 w-full sm:w-auto`}
            >
              {STATUS_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label} ({counts[f.value]})
                </option>
              ))}
            </select>
          </div>
          <div className="w-[calc(50%-5px)] min-w-0 sm:w-auto">
            <label htmlFor="tr-project" className="block text-[11px] font-medium text-[#4B5563]">Projekt</label>
            <select
              id="tr-project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value ? Number(e.target.value) : '')}
              className={`${selectFilterClass} mt-1 w-full sm:max-w-[18rem]`}
            >
              <option value="">Alla projekt</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('active')
                setProjectFilter('')
              }}
              className={buttonClass('ghost')}
            >
              Visa alla pågående
            </button>
          )}
        </div>

        <div className="flex w-full flex-col items-stretch gap-1 sm:w-auto sm:items-end">
          <button
            type="button"
            onClick={() => setBooking({})}
            className={`${buttonClass('primary')} w-full sm:w-auto`}
          >
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            Boka transport
          </button>
          <p className="text-[11.5px] text-[#4B5563] sm:text-right">
            {bookableCount === 0
              ? 'Ingen godkänd plocklista väntar på transport'
              : `${bookableCount} godkänd${bookableCount === 1 ? '' : 'a'} plocklist${bookableCount === 1 ? 'a' : 'or'} utan transport`}
          </p>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-4 w-4" />}
          title={transports.length === 0 ? 'Inga transporter ännu' : 'Inga transporter matchar urvalet'}
          description={
            transports.length === 0
              ? 'Boka en transport för en godkänd plocklista. Då skapas en följesedel som mottagaren kvitterar vid leverans.'
              : 'Välj ”Alla” under Visa eller ett annat projekt.'
          }
          action={
            transports.length === 0 ? (
              <button type="button" onClick={() => setBooking({})} className={buttonClass('primary')}>
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                Boka transport
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setProjectFilter('')
                }}
                className={buttonClass('secondary')}
              >
                Visa alla transporter
              </button>
            )
          }
        />
      ) : (
        <div className={loading ? 'opacity-70 transition-opacity' : undefined}>
          <TransportList
            transports={visible}
            picklistStatusById={picklistStatusById}
            busyId={busyId}
            onAction={handleAction}
            onWaybill={setWaybillTarget}
          />
        </div>
      )}

      {booking && (
        <BookTransportDrawer
          picklists={picklists}
          projects={projects}
          transports={transports}
          initialPicklistId={booking.initialPicklistId}
          onClose={() => setBooking(null)}
          onBooked={(created) => {
            setBooking(null)
            setStatusFilter('active')
            afterMutation(created)
          }}
        />
      )}

      <ConfirmDialog
        open={pendingStep !== null}
        title={pendingStep ? `${pendingStep.action.label}?` : ''}
        confirmLabel={pendingStep?.action.label ?? ''}
        busy={busyId !== null}
        onConfirm={() => void runStatusStep()}
        onCancel={() => setPendingStep(null)}
      >
        {pendingStep && (
          <>
            <p className="font-medium text-[#111827]">
              {pendingStep.transport.transportNumber} · {pendingStep.transport.picklistTitle}
            </p>
            <p>{pendingStep.action.confirm}</p>
            <p className="text-[#4B5563]">Steget kan inte backas.</p>
          </>
        )}
      </ConfirmDialog>

      {signTarget && (
        <DeliveryReceiptModal
          transport={signTarget}
          operatorName={operatorName}
          onClose={() => setSignTarget(null)}
          onDelivered={(updated) => {
            setSignTarget(null)
            afterMutation(updated)
          }}
        />
      )}

      {waybillTarget && (
        <WaybillModal transport={waybillTarget} onClose={() => setWaybillTarget(null)} />
      )}
    </div>
  )
}
