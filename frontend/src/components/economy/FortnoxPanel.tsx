import { AlertTriangle, CheckCircle2, RotateCw } from 'lucide-react'
import { formatShortDateTime } from '../../lib/format'
import type { IntegrationSyncLogDto } from '../../types/api'
import { buttonClass } from '../ui/controls'
import { eventText, explainError } from '../integrations/integrationTerms'

interface FortnoxPanelProps {
  unsyncedCount: number
  projectCount: number
  failedLogs: IntegrationSyncLogDto[]
  retryingId: number | null
  onRetry: (log: IntegrationSyncLogDto) => void
}

export function FortnoxPanel({
  unsyncedCount,
  projectCount,
  failedLogs,
  retryingId,
  onRetry,
}: FortnoxPanelProps) {
  return (
    <section
      aria-labelledby="fortnox-heading"
      className="overflow-hidden rounded-xs border border-line bg-white"
    >
      <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h2 id="fortnox-heading" className="text-[13px] font-semibold text-ink">
            Så hänger det ihop med Fortnox
          </h2>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-2">
            <li>
              <strong className="font-semibold text-ink">Automatiskt:</strong> varje
              utleverans och retur bokförs direkt i Fortnox som en verifikation. Du behöver inte
              göra något.
            </li>
            <li>
              <strong className="font-semibold text-ink">När du väljer:</strong> projektets
              kostnadssammanställning (budget, förbrukat, returer, reserverat) skickas till
              Fortnox projektuppföljning med knappen ”Skicka till Fortnox”, t.ex. vid månadsskifte.
            </li>
          </ul>
        </div>

        <div className="min-w-0 rounded-xs border border-line-soft bg-paper-2 p-3 text-xs">
          <p className="flex items-start gap-1.5 text-ink">
            {unsyncedCount > 0 ? (
              <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-warn" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-ink" />
            )}
            <span>
              {unsyncedCount > 0 ? (
                <>
                  <strong className="font-semibold">
                    {unsyncedCount} av {projectCount} projekt
                  </strong>{' '}
                  har ändrats sedan sammanställningen senast skickades.
                </>
              ) : (
                'Alla projektsammanställningar stämmer med det som skickats till Fortnox.'
              )}
            </span>
          </p>
          <p className="mt-1.5 flex items-start gap-1.5 text-ink">
            {failedLogs.length > 0 ? (
              <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-danger" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-ink" />
            )}
            <span>
              {failedLogs.length > 0
                ? `${failedLogs.length} överföring${failedLogs.length === 1 ? '' : 'ar'} till Fortnox misslyckades och behöver skickas igen.`
                : 'Inga misslyckade överföringar till Fortnox.'}
            </span>
          </p>
        </div>
      </div>

      {failedLogs.length > 0 && (
        <ul className="divide-y divide-danger-line border-t border-danger-line bg-danger-soft" aria-label="Misslyckade överföringar till Fortnox">
          {failedLogs.map((log) => {
            const why = explainError(log.responseMessage)
            return (
              <li key={log.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">
                    {eventText(log.eventType)} · <span className="font-mono text-xs">{log.referenceId}</span>
                  </p>
                  <p className="text-xs text-danger-ink">
                    {why.summary} {why.action}
                  </p>
                  <p className="text-xs text-ink-3">
                    {formatShortDateTime(log.lastAttemptAt ?? log.createdAt)} · {log.attempts}{' '}
                    {log.attempts === 1 ? 'försök' : 'försök totalt'}
                  </p>
                </div>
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
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
