import { Check, Copy, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { formatDateTime, formatJsonPretty } from '../../lib/format'
import type { IntegrationSyncLogDto } from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { IntegrationSyncStatusBadge } from '../ui/StatusBadge'
import { useToast } from '../ui/ToastProvider'
import { buttonClass } from '../common/formStyles'
import { SYSTEM_INFO, canRetry, eventText, explainError, isSimulated } from './integrationTerms'

interface LogDetailsDrawerProps {
  log: IntegrationSyncLogDto
  retrying: boolean
  onRetry: () => void
  onClose: () => void
}

export function LogDetailsDrawer({ log, retrying, onRetry, onClose }: LogDetailsDrawerProps) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const system = SYSTEM_INFO[log.systemName]
  const why = log.status === 'Misslyckad' ? explainError(log.responseMessage) : null

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatJsonPretty(log.payloadJson))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.info('Kunde inte kopiera automatiskt', 'Markera texten och kopiera den manuellt.')
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={eventText(log.eventType)}
      subtitle={`${system?.title ?? log.systemName} · ${log.referenceId}`}
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Stäng
          </button>
          {canRetry(log) && (
            <button type="button" disabled={retrying} onClick={onRetry} className={buttonClass('primary')}>
              <RotateCw aria-hidden="true" className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Skickar…' : 'Försök igen'}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <IntegrationSyncStatusBadge status={log.status} />
          {isSimulated(log) && (
            <span className="rounded-[3px] bg-[#ECEEEB] px-1.5 py-0.5 text-[11px] font-semibold text-[#374151]">
              Testhändelse (simulerat fel)
            </span>
          )}
        </div>

        {why ? (
          <div className="rounded-[5px] border border-[#E5B8B8] bg-[#FEF2F2] p-3 text-[#7F1D1D]">
            <p className="font-semibold">{why.summary}</p>
            <p className="mt-0.5">{why.action}</p>
            {system && <p className="mt-1.5 text-[11.5px]">{system.ifFailing}</p>}
          </div>
        ) : log.status === 'Köad' ? (
          <p className="rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] p-3 text-[#374151]">
            Överföringen väntar på att skickas. Du kan skicka den direkt med ”Försök igen”.
          </p>
        ) : (
          <p className="rounded-[5px] border border-[#B6D9CE] bg-[#E6F4EE]/60 p-3 text-[#0F3F3C]">
            Mottaget av {system?.title ?? log.systemName}. {log.responseMessage}
          </p>
        )}

        <dl className="grid grid-cols-2 gap-3 rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] p-3.5">
          <div>
            <dt className="text-[11px] font-medium text-[#4B5563]">Skapad</dt>
            <dd className="mt-0.5 text-[#111827] tabular-nums">{formatDateTime(log.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-[#4B5563]">Senaste försök</dt>
            <dd className="mt-0.5 text-[#111827] tabular-nums">{formatDateTime(log.lastAttemptAt)}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-[#4B5563]">Antal försök</dt>
            <dd className="mt-0.5 text-[#111827] tabular-nums">{log.attempts}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-[#4B5563]">Referens</dt>
            <dd className="mt-0.5 font-mono text-[#111827]">{log.referenceId}</dd>
          </div>
        </dl>

        <details className="rounded-[5px] border border-[#D9DDD9] bg-white px-3.5 py-2">
          <summary className="min-h-8 cursor-pointer py-1.5 font-medium text-[#134E4A]">
            Teknisk information (för administratörer)
          </summary>
          <dl className="mt-2 space-y-2">
            <div>
              <dt className="text-[11px] font-medium text-[#4B5563]">Händelsetyp</dt>
              <dd className="font-mono text-[#111827]">{log.eventType}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#4B5563]">Svar från systemet</dt>
              <dd className="break-words text-[#111827]">{log.responseMessage ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#4B5563]">Kö-id</dt>
              <dd className="font-mono text-[#111827]">#{log.id}</dd>
            </div>
          </dl>
          <div className="mt-3 mb-1.5 flex items-center justify-between gap-2">
            <span className="font-semibold text-[#111827]">Skickad data (JSON)</span>
            <button type="button" onClick={() => void copy()} className={buttonClass('secondary', 'sm')}>
              {copied ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#134E4A]" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              {copied ? 'Kopierad' : 'Kopiera'}
            </button>
          </div>
          <pre className="mb-2 max-h-[360px] overflow-auto rounded-[5px] border border-[#2C3338] bg-[#161B1D] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#A7F3D0]">
            {formatJsonPretty(log.payloadJson)}
          </pre>
        </details>
      </div>
    </Drawer>
  )
}
