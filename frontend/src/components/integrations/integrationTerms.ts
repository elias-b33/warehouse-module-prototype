import { formatEventType } from '../../lib/format'
import type { IntegrationSystemName, IntegrationSyncLogDto } from '../../types/api'

export interface SystemInfo {
  /** Short, human name. */
  title: string
  /** What ByggKMA sends to the system, in plain words. */
  description: string
  /** What happens for the user if a transfer fails. */
  ifFailing: string
}

export const SYSTEM_INFO: Record<IntegrationSystemName, SystemInfo> = {
  'Fortnox Ekonomi': {
    title: 'Fortnox (ekonomi)',
    description:
      'Bokför materialuttag och returer som verifikationer och tar emot projektens kostnadssammanställning.',
    ifFailing: 'Kostnaden syns inte i Fortnox förrän överföringen lyckas.',
  },
  'KMA-plattform': {
    title: 'KMA-plattform',
    description:
      'Får besked om leveranser och kvittenser så att KMA-dokumentationen för projektet blir komplett.',
    ifFailing: 'KMA-dokumentationen saknar leveransen tills den skickats igen.',
  },
  'Transport-API': {
    title: 'Transportör',
    description: 'Tar emot transportbokningar, statusändringar och leveranskvittenser.',
    ifFailing: 'Transportören har inte fått senaste bokningen eller statusen.',
  },
  'AI-tjänst': {
    title: 'AI-granskning',
    description:
      'Granskar plocklistor och föreslår saknade tillbehör. Den lokala regelmotorn används alltid som reserv.',
    ifFailing: 'Granskningen görs med den lokala regelmotorn i stället.',
  },
}

export const ALL_SYSTEMS: IntegrationSystemName[] = [
  'Fortnox Ekonomi',
  'KMA-plattform',
  'Transport-API',
  'AI-tjänst',
]

export const canRetry = (log: Pick<IntegrationSyncLogDto, 'status'>) =>
  log.status === 'Misslyckad' || log.status === 'Köad'

const EVENT_TEXT: Record<string, string> = {
  PicklistDispatched: 'Utleverans bokförd',
  MaterialReturnCredit: 'Retur krediterad',
  ProjectEconomySync: 'Projektets kostnadssammanställning',
  TransportBooked: 'Transport bokad',
  TransportStatusUpdated: 'Transportstatus ändrad',
  TransportDelivered: 'Leverans kvitterad',
  TransportConsignmentSync: 'Fraktsedel skickad',
  DeliverySignedKma: 'Leveranskvittens till KMA',
  MaterialDeliveredKma: 'Materialleverans till KMA',
  KmaComplianceWebhook: 'KMA-uppdatering',
  PicklistAiReview: 'AI-granskning av plocklista',
  AiConfigUpdated: 'AI-inställningar ändrade',
}

export function eventText(eventType: string): string {
  return EVENT_TEXT[eventType] ?? formatEventType(eventType)
}

/** "Utleverans bokförd · PL-2026-004" */
export function describeLog(log: Pick<IntegrationSyncLogDto, 'eventType' | 'referenceId'>): string {
  return `${eventText(log.eventType)} · ${log.referenceId}`
}

export interface ErrorExplanation {
  summary: string
  action: string
}

/** Turns a technical error message (HTTP codes, timeouts) into plain Swedish. */
export function explainError(message: string | null | undefined): ErrorExplanation {
  const m = (message ?? '').toLowerCase()
  const has = (...needles: string[]) => needles.some((n) => m.includes(n))

  if (has('429', 'too many requests', 'rate limit')) {
    return {
      summary: 'Mottagaren tog emot för många anrop på kort tid.',
      action: 'Vänta någon minut och försök igen.',
    }
  }
  if (has('401', 'unauthorized', '403', 'forbidden', 'api-nyckel', 'api key', 'behörighet')) {
    return {
      summary: 'Inloggningen till systemet nekades.',
      action: 'Kontrollera API-nyckeln eller behörigheten och försök sedan igen.',
    }
  }
  if (has('timeout', 'tidsgräns', '504')) {
    return {
      summary: 'Mottagaren svarade inte i tid.',
      action: 'Oftast tillfälligt — försök igen om en stund.',
    }
  }
  if (has('503', 'unavailable', 'otillgänglig')) {
    return {
      summary: 'Mottagaren var tillfälligt otillgänglig.',
      action: 'Försök igen om en stund.',
    }
  }
  if (has('502', 'bad gateway', '500', 'internal server error')) {
    return {
      summary: 'Fel hos mottagaren.',
      action: 'Försök igen. Kvarstår felet, kontakta leverantören.',
    }
  }
  if (has('400', 'bad request', 'valider')) {
    return {
      summary: 'Mottagaren godtog inte uppgifterna.',
      action: 'Kontrollera uppgifterna i detaljerna och kontakta administratören.',
    }
  }
  return {
    summary: 'Överföringen misslyckades.',
    action: 'Försök igen. Kvarstår felet, kontakta administratören.',
  }
}

export function isSimulated(log: Pick<IntegrationSyncLogDto, 'payloadJson' | 'responseMessage'>): boolean {
  return /"simulated"\s*:\s*true/.test(log.payloadJson) || (log.responseMessage ?? '').startsWith('Simulerat fel')
}
