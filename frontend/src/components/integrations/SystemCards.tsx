import { AlertTriangle, CheckCircle2, CircleDashed } from 'lucide-react'
import { formatShortDateTime } from '../../lib/format'
import type { IntegrationProviderHealthDto, IntegrationSystemName } from '../../types/api'
import { buttonClass } from '../common/formStyles'
import { SYSTEM_INFO } from './integrationTerms'

const MODE_TEXT: Record<string, string> = {
  'Simulerad Adapter': 'Demokoppling (simulerad)',
  'Live API': 'Riktig koppling',
  'Hybrid Lokal': 'Lokal',
}

interface SystemCardsProps {
  providers: IntegrationProviderHealthDto[]
  onShowFailures: (system: IntegrationSystemName) => void
}

export function SystemCards({ providers, onShowFailures }: SystemCardsProps) {
  return (
    <section aria-label="Anslutna system" className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
      {providers.map((p) => {
        const info = SYSTEM_INFO[p.systemName]
        const failing = p.failedCount > 0
        const disturbed = p.status === 'Störning'
        const notConfigured = p.status === 'Ej konfigurerad'
        return (
          <article
            key={p.systemName}
            aria-labelledby={`sys-${p.systemName}`}
            className={`flex min-w-0 flex-col rounded-[6px] border bg-white p-4 ${
              failing || disturbed ? 'border-[#E5B8B8]' : 'border-[#D9DDD9]'
            }`}
          >
            <h3 id={`sys-${p.systemName}`} className="text-[13px] font-semibold text-[#111827]">
              {info?.title ?? p.systemName}
            </h3>
            <p className="mt-1 text-[11.5px] leading-snug text-[#4B5563]">{info?.description}</p>

            <div className="mt-3 flex-1">
              {failing || disturbed ? (
                <p className="flex items-start gap-1.5 text-xs font-medium text-[#991B1B]">
                  <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
                  <span>
                    {failing
                      ? `${p.failedCount} överföring${p.failedCount === 1 ? '' : 'ar'} misslyckades`
                      : 'Störning just nu'}
                    <span className="block text-[11.5px] font-normal text-[#7F1D1D]">{info?.ifFailing}</span>
                  </span>
                </p>
              ) : notConfigured ? (
                <p className="flex items-start gap-1.5 text-xs font-medium text-[#4B5563]">
                  <CircleDashed aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
                  Inte inställd
                </p>
              ) : (
                <p className="flex items-start gap-1.5 text-xs font-medium text-[#134E4A]">
                  <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
                  Fungerar
                </p>
              )}
              <p className="mt-1 text-[11.5px] text-[#4B5563] tabular-nums">
                {p.totalSynced} skickade
                {p.queuedCount > 0 ? ` · ${p.queuedCount} i kö` : ''} · senast {formatShortDateTime(p.lastSyncAt)}
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EBE8] pt-2.5">
              <details className="min-w-0 flex-1 text-[11px] text-[#4B5563]">
                <summary className="min-h-8 cursor-pointer py-1.5 font-medium text-[#374151]">Teknisk information</summary>
                <p className="mt-1">{MODE_TEXT[p.mode] ?? p.mode}</p>
                <p className="mt-0.5 font-mono break-all">{p.endpointHint}</p>
              </details>
              {failing && (
                <button type="button" onClick={() => onShowFailures(p.systemName)} className={buttonClass('secondary', 'sm')}>
                  Visa fel
                </button>
              )}
            </div>
          </article>
        )
      })}
    </section>
  )
}
