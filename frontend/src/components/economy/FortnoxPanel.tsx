import { AlertTriangle, CheckCircle2, RotateCw } from 'lucide-react'
import { formatShortDateTime } from '../../lib/format'
import type { IntegrationSyncLogDto } from '../../types/api'
import { buttonClass } from '../common/formStyles'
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
      className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white"
    >
      <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h2 id="fortnox-heading" className="text-[13px] font-semibold text-[#111827]">
            Så hänger det ihop med Fortnox
          </h2>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#374151]">
            <li>
              <strong className="font-semibold text-[#111827]">Automatiskt:</strong> varje
              utleverans och retur bokförs direkt i Fortnox som en verifikation. Du behöver inte
              göra något.
            </li>
            <li>
              <strong className="font-semibold text-[#111827]">När du väljer:</strong> projektets
              kostnadssammanställning (budget, förbrukat, returer, reserverat) skickas till
              Fortnox projektuppföljning med knappen ”Skicka till Fortnox”, t.ex. vid månadsskifte.
            </li>
          </ul>
        </div>

        <div className="min-w-0 rounded-[5px] border border-[#E5E8E5] bg-[#F7F8F7] p-3 text-xs">
          <p className="flex items-start gap-1.5 text-[#111827]">
            {unsyncedCount > 0 ? (
              <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#B45309]" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#134E4A]" />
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
          <p className="mt-1.5 flex items-start gap-1.5 text-[#111827]">
            {failedLogs.length > 0 ? (
              <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#134E4A]" />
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
        <ul className="divide-y divide-[#F2D9D9] border-t border-[#E5B8B8] bg-[#FEF8F8]" aria-label="Misslyckade överföringar till Fortnox">
          {failedLogs.map((log) => {
            const why = explainError(log.responseMessage)
            return (
              <li key={log.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-[#111827]">
                    {eventText(log.eventType)} · <span className="font-mono text-[11.5px]">{log.referenceId}</span>
                  </p>
                  <p className="text-[11.5px] text-[#7F1D1D]">
                    {why.summary} {why.action}
                  </p>
                  <p className="text-[11px] text-[#4B5563]">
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
