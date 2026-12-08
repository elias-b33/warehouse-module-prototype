import { Printer } from 'lucide-react'
import { createPortal } from 'react-dom'
import { api } from '../../lib/api'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatSafetyDataSheetCode,
  formatWeight,
} from '../../lib/format'
import { useAsyncData } from '../../lib/useAsyncData'
import type { PicklistDetailDto, TransportOrderDto } from '../../types/api'
import { Modal } from '../ui/Modal'
import { ErrorBanner } from '../ui/StateBlocks'
import { ShelfBadge } from '../ui/StatusBadge'
import { buttonClass } from '../common/formStyles'

/**
 * While the waybill is open, print only the waybill copy rendered outside #root.
 * The global print rules position `.printable-waybill` as `fixed`, which clips long
 * waybills to one page; the print copy below overrides that so rows flow over pages.
 */
const PRINT_ONLY_WAYBILL_CSS = '@media print { #root { display: none !important; } }'

function WaybillDocument({
  transport,
  picklist,
}: {
  transport: TransportOrderDto
  picklist: PicklistDetailDto | null
}) {
  const delivered = transport.status === 'Levererad'
  return (
    <div className="space-y-5 text-xs text-[#1F2937]">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#111827] pb-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold tracking-widest text-[#4B5563] uppercase">
            Följesedel / materialleverans
          </p>
          <p className="mt-1 text-lg font-semibold text-[#111827]">ByggKMA Centrallager AB</p>
          <p className="text-[#4B5563]">Logistikgatan 12, 171 54 Solna</p>
        </div>
        <div className="text-right tabular-nums">
          <p className="font-mono text-sm font-bold text-[#111827]">{transport.transportNumber}</p>
          <p className="text-[#374151]">
            Plocklista: <strong>{transport.picklistNumber}</strong>
          </p>
          <p className="text-[#374151]">Planerad: {formatDate(transport.plannedDate)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
        <div className="min-w-0 rounded-[5px] border border-[#D9DDD9] p-3.5">
          <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
            Mottagare &amp; arbetsplats
          </p>
          <p className="mt-1 font-semibold text-[#111827]">
            {transport.projectCode} — {transport.projectName}
          </p>
          <p className="mt-0.5 text-[#374151]">{transport.deliveryAddress}</p>
          {picklist?.notes && (
            <p className="mt-2 border-t border-[#E8EBE8] pt-2 text-[11.5px] text-[#374151]">
              <strong>Instruktion:</strong> {picklist.notes}
            </p>
          )}
        </div>
        <div className="min-w-0 rounded-[5px] border border-[#D9DDD9] p-3.5">
          <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
            Transport &amp; vikt
          </p>
          <p className="mt-1 font-semibold text-[#111827]">{transport.vehicleName}</p>
          <p className="mt-0.5 text-[#374151]">Chaufför: {transport.driverName}</p>
          <p className="mt-0.5 text-[#374151] tabular-nums">
            Bruttovikt: <strong>{formatWeight(transport.totalWeightKg)}</strong> (fordonets maxlast{' '}
            {formatWeight(transport.vehicleMaxWeightKg)})
          </p>
        </div>
      </div>

      {picklist && (
        <>
          <div className="relative overflow-x-auto rounded-[5px] border border-[#D9DDD9] print:overflow-visible">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Artiklar på följesedeln</caption>
              <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11.5px] font-semibold text-[#374151]">
                <tr>
                  <th scope="col" className="px-3 py-2 whitespace-nowrap">Hylla</th>
                  <th scope="col" className="px-3 py-2">Artikel</th>
                  <th scope="col" className="px-3 py-2">Miljö / säkerhetsdatablad</th>
                  {delivered ? (
                    <th scope="col" className="px-3 py-2 text-right whitespace-nowrap">Levererat</th>
                  ) : (
                    <>
                      <th scope="col" className="px-3 py-2 text-right whitespace-nowrap">Beställt</th>
                      <th scope="col" className="px-3 py-2 text-right whitespace-nowrap">Plockat</th>
                    </>
                  )}
                  <th scope="col" className="px-3 py-2 text-right whitespace-nowrap">Vikt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBE8]">
                {picklist.items.map((item) => (
                  <tr key={item.id} className="break-inside-avoid">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <ShelfBadge location={item.shelfLocationSnapshot} />
                    </td>
                    <td className="min-w-[12rem] px-3 py-2">
                      <p className="font-mono text-[11px] text-[#4B5563]">{item.articleSku}</p>
                      <p className="font-medium text-[#111827]">{item.articleName}</p>
                    </td>
                    <td className="px-3 py-2 text-[11.5px] text-[#374151]">
                      {item.ecoCertification}
                      {item.safetyDataSheetCode
                        ? ` · ${formatSafetyDataSheetCode(item.safetyDataSheetCode)}`
                        : ''}
                    </td>
                    {delivered ? (
                      <td className="px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums">
                        {formatNumber(item.pickedQuantity > 0 ? item.pickedQuantity : item.requestedQuantity)} {item.unit}
                      </td>
                    ) : (
                      <>
                        <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                          {formatNumber(item.requestedQuantity)} {item.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums">
                          {item.pickedQuantity > 0 ? `${formatNumber(item.pickedQuantity)} ${item.unit}` : '—'}
                        </td>
                      </>
                    )}
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {formatWeight(item.lineWeightKg)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="break-inside-avoid border-l-[3px] border-[#134E4A] bg-[#F7F8F7] py-2 pr-3 pl-3 text-[11.5px] text-[#374151]">
            <strong className="text-[#111827]">Säkerhetsdatablad och KMA-underlag finns digitalt i ByggKMA.</strong>{' '}
            Projektets krav: {picklist.project.kmaRequirements}
          </div>

          <div className="grid break-inside-avoid grid-cols-2 gap-6 border-t border-[#D9DDD9] pt-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
                Avsändare (centrallager)
              </p>
              <p className="mt-3 border-b border-[#CFD5D2] pb-1 font-medium">{picklist.createdBy}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">
                Mottagarens kvittens
              </p>
              <p className="mt-3 border-b border-[#CFD5D2] pb-1 font-semibold text-[#111827]">
                {transport.recipientSignature
                  ? `${transport.recipientSignature} (${formatDateTime(transport.deliveredAt)})`
                  : ' '}
              </p>
              {!transport.recipientSignature && (
                <p className="mt-1 text-[11px] text-[#4B5563]">Namnförtydligande och datum</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

interface WaybillModalProps {
  transport: TransportOrderDto
  onClose: () => void
}

export function WaybillModal({ transport, onClose }: WaybillModalProps) {
  const { data: picklist, error, loading, reload } = useAsyncData(
    () => api.getPicklist(transport.picklistId),
    String(transport.picklistId),
  )

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title="Följesedel"
        subtitle={`${transport.transportNumber} · ${transport.picklistNumber} — följer med godset och skrivs under av mottagaren`}
        size="xl"
        footer={
          <>
            <button type="button" onClick={onClose} className={buttonClass('secondary')}>
              Stäng
            </button>
            <button
              type="button"
              disabled={!picklist}
              onClick={() => window.print()}
              className={buttonClass('primary')}
            >
              <Printer aria-hidden="true" className="h-3.5 w-3.5" />
              Skriv ut
            </button>
          </>
        }
      >
        {error ? (
          <ErrorBanner title="Artikelraderna kunde inte hämtas" message={error} onRetry={reload} />
        ) : loading && !picklist ? (
          <p className="py-6 text-center text-xs text-[#4B5563]" role="status">
            Hämtar artiklar…
          </p>
        ) : null}
        <WaybillDocument transport={transport} picklist={picklist} />
      </Modal>

      {picklist &&
        createPortal(
          <div className="printable-waybill hidden print:static! print:block">
            <style>{PRINT_ONLY_WAYBILL_CSS}</style>
            <WaybillDocument transport={transport} picklist={picklist} />
          </div>,
          document.body,
        )}
    </>
  )
}
