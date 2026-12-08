import { CheckCircle2, Clock, FileText, PenTool, Truck } from 'lucide-react'
import {
  formatDate,
  formatDateTime,
  formatPercent,
  formatWeight,
} from '../../lib/format'
import type { PicklistStatus, TransportOrderDto } from '../../types/api'
import { TransportStatusBadge } from '../ui/StatusBadge'
import { buttonClass } from '../ui/controls'
import {
  TRANSPORT_STEPS,
  getTransportStep,
  type TransportAction,
} from './transportFlow'

interface TransportListProps {
  transports: TransportOrderDto[]
  picklistStatusById: Map<number, PicklistStatus>
  busyId: number | null
  onAction: (transport: TransportOrderDto, action: TransportAction) => void
  onWaybill: (transport: TransportOrderDto) => void
}

function StepDots({ transport }: { transport: TransportOrderDto }) {
  const current = TRANSPORT_STEPS.findIndex((s) => s.status === transport.status)
  return (
    <ol className="mt-1.5 flex items-center gap-1" aria-label="Transportens steg">
      {TRANSPORT_STEPS.map((step, idx) => (
        <li key={step.status} className="flex items-center gap-1">
          <span
            title={step.label}
            aria-label={`${step.label}${idx < current ? ' (klart)' : idx === current ? ' (nu)' : ''}`}
            className={`block h-1.5 w-6 rounded-full ${
              idx <= current ? 'bg-brand' : 'bg-line'
            }`}
          />
        </li>
      ))}
    </ol>
  )
}

function LoadBar({ transport }: { transport: TransportOrderDto }) {
  const pct = Math.min(100, transport.weightUtilizationPercent)
  const color = transport.isOverweight
    ? 'bg-danger'
    : transport.weightUtilizationPercent >= 85
      ? 'bg-warn'
      : 'bg-brand'
  return (
    <div className="tabular-nums">
      <p className="whitespace-nowrap">
        <span className={`font-medium ${transport.isOverweight ? 'text-danger' : 'text-ink'}`}>
          {formatWeight(transport.totalWeightKg)}
        </span>
        <span className="text-xs text-ink-3"> av {formatWeight(transport.vehicleMaxWeightKg)}</span>
      </p>
      <div className="mt-1 h-1.5 w-full max-w-[9rem] overflow-hidden rounded-full bg-paper-3" aria-hidden="true">
        <div className={`h-full ${color}`} style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <p className={`mt-0.5 text-xs ${transport.isOverweight ? 'font-semibold text-danger' : 'text-ink-3'}`}>
        {transport.isOverweight ? 'Överlast!' : `${formatPercent(transport.weightUtilizationPercent)} av maxlast`}
      </p>
    </div>
  )
}

function Actions({
  transport,
  picklistStatus,
  busy,
  onAction,
  onWaybill,
}: {
  transport: TransportOrderDto
  picklistStatus: PicklistStatus | undefined
  busy: boolean
  onAction: (action: TransportAction) => void
  onWaybill: () => void
}) {
  const step = getTransportStep(transport, picklistStatus)
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={onWaybill}
        aria-label={`Visa följesedel för ${transport.transportNumber}`}
        className={buttonClass('ghostNeutral', 'sm')}
      >
        <FileText aria-hidden="true" className="h-3.5 w-3.5" />
        Följesedel
      </button>
      {step.secondary && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAction(step.secondary!)}
          className={buttonClass('secondary', 'sm')}
        >
          {step.secondary.label}
        </button>
      )}
      {step.primary && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onAction(step.primary!)}
          className={buttonClass('primary', 'sm')}
        >
          {step.primary.kind === 'sign' ? (
            <PenTool aria-hidden="true" className="h-3.5 w-3.5" />
          ) : (
            <Truck aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          {busy ? 'Sparar…' : step.primary.label}
        </button>
      )}
    </div>
  )
}

function StatusCell({
  transport,
  picklistStatus,
}: {
  transport: TransportOrderDto
  picklistStatus: PicklistStatus | undefined
}) {
  const step = getTransportStep(transport, picklistStatus)
  return (
    <div className="min-w-0">
      <TransportStatusBadge status={transport.status} />
      <StepDots transport={transport} />
      <p
        className={`mt-1.5 flex gap-1 text-xs leading-snug ${
          step.blocked ? 'font-medium text-warn-strong' : 'text-ink-3'
        }`}
      >
        {transport.status === 'Levererad' ? (
          <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-ink" />
        ) : step.blocked ? (
          <Clock aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
        ) : null}
        <span>
          {step.hint}
          {transport.deliveredAt && ` (${formatDateTime(transport.deliveredAt)})`}
        </span>
      </p>
    </div>
  )
}

export function TransportList({
  transports,
  picklistStatusById,
  busyId,
  onAction,
  onWaybill,
}: TransportListProps) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xs border border-line bg-white lg:block">
        <div className="relative overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink bg-paper text-xs font-semibold text-ink-2">
              <tr>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Transport</th>
                <th scope="col" className="px-3 py-2.5">Plocklista &amp; mottagare</th>
                <th scope="col" className="px-3 py-2.5">Fordon &amp; last</th>
                <th scope="col" className="w-64 px-3 py-2.5">Status &amp; nästa steg</th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  <span className="sr-only">Åtgärder</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {transports.map((tr) => {
                const plStatus = picklistStatusById.get(tr.picklistId)
                return (
                  <tr key={tr.id} className="align-top hover:bg-paper-2">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-medium text-ink">{tr.transportNumber}</p>
                      <p className="mt-0.5 text-xs text-ink-3 tabular-nums">
                        Planerad {formatDate(tr.plannedDate)}
                      </p>
                    </td>
                    <td className="min-w-[14rem] px-3 py-3">
                      <p className="font-mono text-xs text-ink-3">{tr.picklistNumber}</p>
                      <p className="font-medium text-ink">{tr.picklistTitle}</p>
                      <p className="mt-0.5 text-xs text-ink-3">
                        {tr.projectCode} · {tr.projectName}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-2">{tr.deliveryAddress}</p>
                    </td>
                    <td className="min-w-[12rem] px-3 py-3">
                      <p className="font-medium text-ink">{tr.vehicleName}</p>
                      <p className="mt-0.5 mb-1.5 text-xs text-ink-3">Chaufför: {tr.driverName}</p>
                      <LoadBar transport={tr} />
                    </td>
                    <td className="w-64 px-3 py-3">
                      <StatusCell transport={tr} picklistStatus={plStatus} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Actions
                        transport={tr}
                        picklistStatus={plStatus}
                        busy={busyId === tr.id}
                        onAction={(a) => onAction(tr, a)}
                        onWaybill={() => onWaybill(tr)}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ul className="space-y-2.5 lg:hidden" aria-label="Transporter">
        {transports.map((tr) => {
          const plStatus = picklistStatusById.get(tr.picklistId)
          return (
            <li key={tr.id} className="rounded-xs border border-line bg-white p-3.5 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-medium text-ink">{tr.transportNumber}</p>
                  <p className="text-xs text-ink-3">Planerad {formatDate(tr.plannedDate)}</p>
                </div>
              </div>
              <div className="mt-2">
                <StatusCell transport={tr} picklistStatus={plStatus} />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-line-soft pt-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-ink-3">{tr.picklistNumber}</p>
                  <p className="font-medium text-ink">{tr.picklistTitle}</p>
                  <p className="mt-0.5 text-xs text-ink-3">{tr.projectCode} · {tr.deliveryAddress}</p>
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-ink">{tr.vehicleName}</p>
                  <p className="mt-0.5 mb-1.5 text-xs text-ink-3">Chaufför: {tr.driverName}</p>
                  <LoadBar transport={tr} />
                </div>
              </div>
              <div className="mt-3 border-t border-line-soft pt-2.5">
                <Actions
                  transport={tr}
                  picklistStatus={plStatus}
                  busy={busyId === tr.id}
                  onAction={(a) => onAction(tr, a)}
                  onWaybill={() => onWaybill(tr)}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
