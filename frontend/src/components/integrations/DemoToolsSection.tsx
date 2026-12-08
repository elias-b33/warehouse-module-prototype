import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import { getErrorMessage } from '../../lib/format'
import type { IntegrationSyncLogDto, IntegrationSystemName } from '../../types/api'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/ToastProvider'
import { Field } from '../common/Field'
import { buttonClass, inputClass } from '../common/formStyles'
import { ALL_SYSTEMS, SYSTEM_INFO } from './integrationTerms'

const QUICK_DEFAULTS: Record<IntegrationSystemName, { eventType: string; ref: string; msg: string }> = {
  'Fortnox Ekonomi': {
    eventType: 'ProjectEconomySync',
    ref: 'PRJ-2026-101',
    msg: 'Simulerat fel: Fortnox API svarade HTTP 503 Service Unavailable (rate limit).',
  },
  'KMA-plattform': {
    eventType: 'MaterialDeliveredKma',
    ref: 'PL-2026-001',
    msg: 'Simulerat fel: KMA-webhook timeout efter 10 s.',
  },
  'Transport-API': {
    eventType: 'TransportBooked',
    ref: 'TR-2026-001',
    msg: 'Simulerat fel: Transport-API tillfälligt otillgängligt (HTTP 502).',
  },
  'AI-tjänst': {
    eventType: 'PicklistAiReview',
    ref: 'PL-2026-002',
    msg: 'Simulerat fel: extern AI svarade 429 — lokal regelmotor tog över.',
  },
}

interface DemoToolsSectionProps {
  onCreated: (log: IntegrationSyncLogDto) => void
}

/** Demo/test tools, kept apart from everyday actions so they are not clicked by mistake. */
export function DemoToolsSection({ onCreated }: DemoToolsSectionProps) {
  const toast = useToast()
  const [busy, setBusy] = useState<IntegrationSystemName | null>(null)
  const [showCustom, setShowCustom] = useState(false)
  const [system, setSystem] = useState<IntegrationSystemName>('Fortnox Ekonomi')
  const [eventType, setEventType] = useState(QUICK_DEFAULTS['Fortnox Ekonomi'].eventType)
  const [ref, setRef] = useState(QUICK_DEFAULTS['Fortnox Ekonomi'].ref)
  const [message, setMessage] = useState(QUICK_DEFAULTS['Fortnox Ekonomi'].msg)

  const simulate = async (
    systemName: IntegrationSystemName,
    body: { eventType?: string; referenceId?: string; errorMessage?: string },
  ) => {
    setBusy(systemName)
    try {
      const created = await api.simulateIntegrationFailure({ systemName, ...body })
      toast.warning(
        `Testfel skapat för ${SYSTEM_INFO[systemName].title}`,
        'En misslyckad överföring har lagts till i listan. Prova ”Försök igen” för att se hur den skickas om.',
      )
      setShowCustom(false)
      onCreated(created)
    } catch (error) {
      toast.error('Testfelet kunde inte skapas', getErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <details className="rounded-[6px] border border-dashed border-[#CFD5D2] bg-[#FAFAF9] px-4 py-2 text-xs">
      <summary className="flex min-h-8 cursor-pointer items-center gap-2 py-1.5 font-medium text-[#374151]">
        <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
        Demo och test: simulera fel
      </summary>
      <div className="space-y-3 pt-2 pb-2">
        <p className="max-w-3xl text-[#4B5563]">
          Används för att visa hur ByggKMA hanterar avbrott. Ett testfel skapar en misslyckad
          överföring (märkt ”Test”) som du sedan kan skicka igen. Inga riktiga system påverkas.
        </p>
        <div className="flex flex-wrap gap-2">
          {ALL_SYSTEMS.map((s) => {
            const d = QUICK_DEFAULTS[s]
            return (
              <button
                key={s}
                type="button"
                disabled={busy !== null}
                onClick={() => void simulate(s, { eventType: d.eventType, referenceId: d.ref, errorMessage: d.msg })}
                className={buttonClass('secondary', 'sm')}
              >
                {busy === s ? 'Skapar…' : `Simulera fel: ${SYSTEM_INFO[s].title}`}
              </button>
            )
          })}
          <button type="button" onClick={() => setShowCustom(true)} className={buttonClass('ghost', 'sm')}>
            Eget testfel…
          </button>
        </div>
      </div>

      <Modal
        open={showCustom}
        onClose={() => setShowCustom(false)}
        title="Skapa eget testfel"
        subtitle="Lägger till en misslyckad överföring för test av felhantering"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setShowCustom(false)} className={buttonClass('secondary')}>
              Avbryt
            </button>
            <button type="submit" form="simulate-failure-form" disabled={busy !== null} className={buttonClass('danger')}>
              {busy ? 'Skapar…' : 'Skapa testfel'}
            </button>
          </>
        }
      >
        <form
          id="simulate-failure-form"
          onSubmit={(e) => {
            e.preventDefault()
            void simulate(system, {
              eventType: eventType.trim() || undefined,
              referenceId: ref.trim() || undefined,
              errorMessage: message.trim() || undefined,
            })
          }}
          className="space-y-4"
        >
          <Field id="sim-system" label="System">
            <select
              id="sim-system"
              value={system}
              onChange={(e) => {
                const s = e.target.value as IntegrationSystemName
                setSystem(s)
                setEventType(QUICK_DEFAULTS[s].eventType)
                setRef(QUICK_DEFAULTS[s].ref)
                setMessage(QUICK_DEFAULTS[s].msg)
              }}
              className={inputClass()}
            >
              {ALL_SYSTEMS.map((s) => (
                <option key={s} value={s}>{SYSTEM_INFO[s].title}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field id="sim-event" label="Händelsetyp (teknisk)">
              <input id="sim-event" type="text" value={eventType} onChange={(e) => setEventType(e.target.value)} className={inputClass(false, 'font-mono')} />
            </Field>
            <Field id="sim-ref" label="Referens">
              <input id="sim-ref" type="text" value={ref} onChange={(e) => setRef(e.target.value)} className={inputClass(false, 'font-mono')} />
            </Field>
          </div>
          <Field id="sim-message" label="Felmeddelande" hint="T.ex. HTTP 503, 429 eller timeout — visas förklarat i listan.">
            <textarea
              id="sim-message"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-describedby="sim-message-hint"
              className={inputClass(false, 'h-auto')}
            />
          </Field>
        </form>
      </Modal>
    </details>
  )
}
