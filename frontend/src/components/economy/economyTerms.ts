import { formatShortDateTime } from '../../lib/format'
import type { ProjectEconomyDetailDto } from '../../types/api'

/** Plain-language explanations of the economy figures (kept next to the numbers). */
export const ECONOMY_TERMS = {
  budget: 'Projektets materialbudget, så som den är inlagd på projektet.',
  spent:
    'Brutto: värdet av allt material som har skickats från lagret till projektet (uttag), före returer.',
  returned:
    'Material som har kommit tillbaka till lagret och krediterats projektet. Minskar kostnaden.',
  net: 'Netto = brutto − returer. Det projektet faktiskt har förbrukat hittills.',
  reserved:
    'Material på godkända plocklistor som ännu inte har skickats (godkänd, under plock eller packad). Pengarna är intecknade men inte förbrukade.',
  remaining:
    'Kvar av budget = budget − netto − reserverat. Blir negativt om projektet går över budget.',
  utilization: 'Andel av budgeten som är förbrukad eller reserverad: (netto + reserverat) ÷ budget.',
} as const

export type SyncTone = 'ok' | 'pending' | 'none'

export interface SyncState {
  tone: SyncTone
  label: string
  detail: string
}

export function getSyncState(p: ProjectEconomyDetailDto): SyncState {
  const last = p.lastProjectSummarySyncAt ?? null
  if (p.hasUnsyncedChanges) {
    return last
      ? {
          tone: 'pending',
          label: 'Ändrat sedan senaste överföring',
          detail: `Senast skickad ${formatShortDateTime(last)}`,
        }
      : {
          tone: 'pending',
          label: 'Inte skickad till Fortnox',
          detail: 'Sammanställningen har aldrig skickats',
        }
  }
  if (last) {
    return { tone: 'ok', label: 'Stämmer med Fortnox', detail: `Skickad ${formatShortDateTime(last)}` }
  }
  return { tone: 'none', label: 'Inget att skicka', detail: 'Inga kostnader eller reservationer än' }
}
