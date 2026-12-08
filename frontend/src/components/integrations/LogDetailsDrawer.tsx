import { Check, Copy, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { formatDateTime, formatJsonPretty } from '../../lib/format'
import type { IntegrationSyncLogDto } from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { IntegrationSyncStatusBadge } from '../ui/StatusBadge'
import { useToast } from '../ui/useToast'
import { buttonClass } from '../ui/controls'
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
            <span className="rounded-xs bg-paper-3 px-1.5 py-0.5 text-xs font-semibold text-ink-2">
              Testhändelse (simulerat fel)
            </span>
          )}
        </div>

        {why ? (
          <div className="rounded-xs border border-danger-line bg-danger-soft p-3 text-danger-ink">
            <p className="font-semibold">{why.summary}</p>
            <p className="mt-0.5">{why.action}</p>
            {system && <p className="mt-1.5 text-xs">{system.ifFailing}</p>}
          </div>
        ) : log.status === 'Köad' ? (
          <p className="rounded-xs border border-line bg-paper-2 p-3 text-ink-2">
            Överföringen väntar på att skickas. Du kan skicka den direkt med ”Försök igen”.
          </p>
        ) : (
          <p className="rounded-xs border border-ok-line bg-ok-soft/60 p-3 text-ok-strong">
            Mottaget av {system?.title ?? log.systemName}. {log.responseMessage}
          </p>
        )}

        <dl className="grid grid-cols-2 gap-3 rounded-xs border border-line bg-paper-2 p-3.5">
          <div>
            <dt className="text-xs font-medium text-ink-3">Skapad</dt>
            <dd className="mt-0.5 text-ink tabular-nums">{formatDateTime(log.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-3">Senaste försök</dt>
            <dd className="mt-0.5 text-ink tabular-nums">{formatDateTime(log.lastAttemptAt)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-3">Antal försök</dt>
            <dd className="mt-0.5 text-ink tabular-nums">{log.attempts}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-3">Referens</dt>
            <dd className="mt-0.5 font-mono text-ink">{log.referenceId}</dd>
          </div>
        </dl>

        <details className="rounded-xs border border-line bg-white px-3.5 py-2">
          <summary className="min-h-8 cursor-pointer py-1.5 font-medium text-ink">
            Teknisk information (för administratörer)
          </summary>
          <dl className="mt-2 space-y-2">
            <div>
              <dt className="text-xs font-medium text-ink-3">Händelsetyp</dt>
              <dd className="font-mono text-ink">{log.eventType}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-3">Svar från systemet</dt>
              <dd className="break-words text-ink">{log.responseMessage ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-3">Kö-id</dt>
              <dd className="font-mono text-ink">#{log.id}</dd>
            </div>
          </dl>
          <div className="mt-3 mb-1.5 flex items-center justify-between gap-2">
            <span className="font-semibold text-ink">Skickad data (JSON)</span>
            <button type="button" onClick={() => void copy()} className={buttonClass('secondary', 'sm')}>
              {copied ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-ink" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              {copied ? 'Kopierad' : 'Kopiera'}
            </button>
          </div>
          <pre className="mb-2 max-h-[360px] overflow-auto rounded-xs border border-night-line bg-night-2 p-3.5 font-mono text-xs leading-relaxed text-ok-line">
            {formatJsonPretty(log.payloadJson)}
          </pre>
        </details>
      </div>
    </Drawer>
  )
}
