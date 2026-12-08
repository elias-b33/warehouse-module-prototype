import { Plug, RotateCw } from 'lucide-react'
import { formatShortDateTime } from '../../lib/format'
import type {
  IntegrationSyncLogDto,
  IntegrationSyncStatus,
  IntegrationSystemName,
} from '../../types/api'
import { EmptyState } from '../ui/StateBlocks'
import { IntegrationSyncStatusBadge } from '../ui/StatusBadge'
import { buttonClass, selectFilterClass } from '../ui/controls'
import {
  ALL_SYSTEMS,
  SYSTEM_INFO,
  canRetry,
  eventText,
  explainError,
  isSimulated,
} from './integrationTerms'

const STATUS_TEXT: Record<IntegrationSyncStatus, string> = {
  Synkad: 'Skickade',
  Köad: 'I kö',
  Misslyckad: 'Misslyckade',
}

function Outcome({ log }: { log: IntegrationSyncLogDto }) {
  if (log.status === 'Misslyckad') {
    const why = explainError(log.responseMessage)
    return (
      <p className="text-xs leading-snug text-danger-ink">
        <span className="font-medium">{why.summary}</span> {why.action}
      </p>
    )
  }
  if (log.status === 'Köad') {
    return <p className="text-xs text-ink-3">Väntar på att skickas.</p>
  }
  return <p className="line-clamp-2 text-xs leading-snug text-ink-3">{log.responseMessage ?? 'Mottaget.'}</p>
}

function EventCell({ log }: { log: IntegrationSyncLogDto }) {
  return (
    <div className="min-w-0">
      <p className="font-medium text-ink">
        {eventText(log.eventType)}
        {isSimulated(log) && (
          <span className="ml-1.5 rounded-xs bg-paper-3 px-1 py-px align-middle text-xs font-semibold text-ink-2">
            Test
          </span>
        )}
      </p>
      <p className="text-xs text-ink-3">
        {SYSTEM_INFO[log.systemName]?.title ?? log.systemName} · <span className="font-mono">{log.referenceId}</span>
      </p>
    </div>
  )
}

interface IntegrationLogProps {
  logs: IntegrationSyncLogDto[]
  loading: boolean
  systemFilter: IntegrationSystemName | ''
  statusFilter: IntegrationSyncStatus | ''
  onSystemFilter: (v: IntegrationSystemName | '') => void
  onStatusFilter: (v: IntegrationSyncStatus | '') => void
  retryingId: number | null
  onRetry: (log: IntegrationSyncLogDto) => void
  onDetails: (log: IntegrationSyncLogDto) => void
  take: number
}

export function IntegrationLog({
  logs,
  loading,
  systemFilter,
  statusFilter,
  onSystemFilter,
  onStatusFilter,
  retryingId,
  onRetry,
  onDetails,
  take,
}: IntegrationLogProps) {
  const filtersActive = systemFilter !== '' || statusFilter !== ''

  const actions = (log: IntegrationSyncLogDto) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => onDetails(log)}
        aria-label={`Detaljer för ${eventText(log.eventType)} ${log.referenceId}`}
        className={buttonClass('ghostNeutral', 'sm')}
      >
        Detaljer
      </button>
      {canRetry(log) && (
        <button
          type="button"
          disabled={retryingId !== null}
          onClick={() => onRetry(log)}
          aria-label={`Försök igen: ${eventText(log.eventType)} ${log.referenceId}`}
          className={buttonClass('secondary', 'sm')}
        >
          <RotateCw aria-hidden="true" className={`h-3.5 w-3.5 ${retryingId === log.id ? 'animate-spin' : ''}`} />
          {retryingId === log.id ? 'Skickar…' : 'Försök igen'}
        </button>
      )}
    </div>
  )

  return (
    <section id="integration-log" aria-labelledby="log-heading" className="scroll-mt-4 overflow-hidden rounded-xs border border-line bg-white">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 id="log-heading" className="text-[13px] font-semibold text-ink">
            Överföringar
          </h2>
          <p className="text-xs text-ink-3">
            Allt ByggKMA skickar till andra system. Misslyckade överföringar kan skickas igen.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
          <div className="w-[calc(50%-4px)] min-w-0 sm:w-auto">
            <label htmlFor="log-system" className="block text-xs font-medium text-ink-3">System</label>
            <select
              id="log-system"
              value={systemFilter}
              onChange={(e) => onSystemFilter(e.target.value as IntegrationSystemName | '')}
              className={`${selectFilterClass} mt-1 w-full`}
            >
              <option value="">Alla system</option>
              {ALL_SYSTEMS.map((s) => (
                <option key={s} value={s}>{SYSTEM_INFO[s].title}</option>
              ))}
            </select>
          </div>
          <div className="w-[calc(50%-4px)] min-w-0 sm:w-auto">
            <label htmlFor="log-status" className="block text-xs font-medium text-ink-3">Status</label>
            <select
              id="log-status"
              value={statusFilter}
              onChange={(e) => onStatusFilter(e.target.value as IntegrationSyncStatus | '')}
              className={`${selectFilterClass} mt-1 w-full`}
            >
              <option value="">Alla</option>
              {(Object.keys(STATUS_TEXT) as IntegrationSyncStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_TEXT[s]}</option>
              ))}
            </select>
          </div>
          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                onSystemFilter('')
                onStatusFilter('')
              }}
              className={buttonClass('ghost')}
            >
              Rensa filter
            </button>
          )}
        </div>
        <p className="w-full text-xs text-ink-3" aria-live="polite">
          {loading ? 'Hämtar…' : logs.length >= take ? `Visar de ${take} senaste` : `${logs.length} överföringar`}
        </p>
      </div>

      {!loading && logs.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Plug className="h-4 w-4" />}
            title={filtersActive ? 'Inga överföringar matchar filtret' : 'Inga överföringar än'}
            description={
              filtersActive
                ? 'Välj ett annat system eller en annan status.'
                : 'Överföringar skapas när plocklistor skickas, transporter bokas eller ekonomi skickas till Fortnox.'
            }
          />
        </div>
      ) : (
        <div className={loading ? 'opacity-60' : undefined}>
          <div className="relative hidden overflow-x-auto lg:block">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Överföringar till andra system</caption>
              <thead className="border-b border-ink bg-paper text-xs font-semibold text-ink-2">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Händelse</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Status</th>
                  <th scope="col" className="px-3 py-2.5">Resultat</th>
                  <th scope="col" className="px-3 py-2.5 whitespace-nowrap">Tidpunkt</th>
                  <th scope="col" className="px-4 py-2.5 text-right"><span className="sr-only">Åtgärder</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {logs.map((log) => (
                  <tr key={log.id} className={`align-top ${log.status === 'Misslyckad' ? 'bg-danger-soft' : 'hover:bg-paper-2'}`}>
                    <td className="min-w-[14rem] px-4 py-2.5"><EventCell log={log} /></td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <IntegrationSyncStatusBadge status={log.status} />
                      {log.attempts > 1 && (
                        <p className="mt-0.5 text-xs text-ink-3 tabular-nums">{log.attempts} försök</p>
                      )}
                    </td>
                    <td className="max-w-[28rem] min-w-[14rem] px-3 py-2.5"><Outcome log={log} /></td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-3 tabular-nums">
                      {formatShortDateTime(log.lastAttemptAt ?? log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">{actions(log)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line-soft lg:hidden" aria-label="Överföringar">
            {logs.map((log) => (
              <li key={log.id} className={`px-4 py-3 text-xs ${log.status === 'Misslyckad' ? 'bg-danger-soft' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <EventCell log={log} />
                  <IntegrationSyncStatusBadge status={log.status} />
                </div>
                <div className="mt-1.5"><Outcome log={log} /></div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-ink-3 tabular-nums">
                    {formatShortDateTime(log.lastAttemptAt ?? log.createdAt)}
                    {log.attempts > 1 ? ` · ${log.attempts} försök` : ''}
                  </span>
                  {actions(log)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
