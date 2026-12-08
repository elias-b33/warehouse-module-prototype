import type {
  AiReviewStatus,
  ArticleEnvironmentClass,
  EcoCertification,
  FindingSeverity,
  FindingSource,
  PicklistStatus,
} from '../../types/api'

/**
 * One human-readable "phase" per picklist. Combines the lifecycle status with the
 * review state so the UI never has to show several competing status badges.
 */
export type PicklistPhaseKey =
  | 'empty'
  | 'notReviewed'
  | 'reviewOutdated'
  | 'blocked'
  | 'reviewWarnings'
  | 'readyToApprove'
  | 'approved'
  | 'picking'
  | 'packed'
  | 'shipped'
  | 'delivered'

export type PhaseTone =
  | 'neutral'
  | 'attention'
  | 'danger'
  | 'ready'
  | 'progress'
  | 'done'

export interface PicklistPhase {
  key: PicklistPhaseKey
  /** Short status label (badge) */
  label: string
  /** One sentence: what to do next / what happens next */
  hint: string
  tone: PhaseTone
}

export interface PhaseInput {
  status: PicklistStatus
  aiReviewStatus: AiReviewStatus
  lastAiReviewedAt: string | null
  itemCount: number
  openFindingsCount: number
  criticalFindingsCount: number
}

export function getPicklistPhase(input: PhaseInput): PicklistPhase {
  const {
    status,
    aiReviewStatus,
    lastAiReviewedAt,
    itemCount,
    openFindingsCount,
    criticalFindingsCount,
  } = input

  switch (status) {
    case 'Godkänd':
      return {
        key: 'approved',
        label: 'Godkänd – väntar på plock',
        hint: 'Materialet är reserverat i lagret. Starta plocket när lagret ska plocka raderna.',
        tone: 'ready',
      }
    case 'UnderPlock':
      return {
        key: 'picking',
        label: 'Plockas',
        hint: 'Lagret plockar materialet. Markera listan som packad när allt är plockat.',
        tone: 'progress',
      }
    case 'Packad':
      return {
        key: 'packed',
        label: 'Packad – redo att skickas',
        hint: 'Boka transport vid behov och skicka. Då dras materialet från lagersaldot.',
        tone: 'progress',
      }
    case 'Skickad':
      return {
        key: 'shipped',
        label: 'Skickad',
        hint: 'Materialet är på väg till arbetsplatsen. Bekräfta när leveransen har kommit fram.',
        tone: 'progress',
      }
    case 'Levererad':
      return {
        key: 'delivered',
        label: 'Levererad',
        hint: 'Materialet är levererat. Överblivet material kan returneras till lagret.',
        tone: 'done',
      }
    default:
      break
  }

  // Utkast / AiGranskad — the preparation phase
  if (itemCount === 0) {
    return {
      key: 'empty',
      label: 'Utkast',
      hint: 'Lägg till material på listan för att komma igång.',
      tone: 'neutral',
    }
  }

  if (aiReviewStatus === 'EjGranskad') {
    if (lastAiReviewedAt) {
      return {
        key: 'reviewOutdated',
        label: 'Ändrad – kontrollera igen',
        hint: 'Listan har ändrats sedan den senaste kontrollen. Kontrollera den igen innan du godkänner.',
        tone: 'attention',
      }
    }
    return {
      key: 'notReviewed',
      label: 'Utkast – ej kontrollerad',
      hint: 'Kontrollera listan innan du godkänner. Kontrollen hittar saknade tillbehör, fel dimensioner, miljökrav och lagerbrist.',
      tone: 'neutral',
    }
  }

  if (criticalFindingsCount > 0) {
    return {
      key: 'blocked',
      label: 'Behöver åtgärdas',
      hint: `${criticalFindingsCount === 1 ? '1 kritiskt problem' : `${criticalFindingsCount} kritiska problem`} måste åtgärdas eller avvisas med motivering innan listan kan godkännas.`,
      tone: 'danger',
    }
  }

  if (openFindingsCount > 0) {
    return {
      key: 'reviewWarnings',
      label: 'Kontrollerad – se över',
      hint: `Inga kritiska problem. ${openFindingsCount === 1 ? '1 varning eller förslag' : `${openFindingsCount} varningar eller förslag`} kan ses över innan du godkänner.`,
      tone: 'attention',
    }
  }

  return {
    key: 'readyToApprove',
    label: 'Klar att godkänna',
    hint: 'Kontrollen hittade inga problem. Godkänn listan för att reservera materialet i lagret.',
    tone: 'ready',
  }
}

/** Filter groups used by the picklist list ("Alla / Att förbereda / I lagret / Skickade"). */
export type PicklistFilterKey = 'all' | 'prepare' | 'warehouse' | 'shipped'

export const PICKLIST_FILTERS: {
  key: PicklistFilterKey
  label: string
  description: string
}[] = [
  { key: 'all', label: 'Alla', description: 'Alla plocklistor' },
  {
    key: 'prepare',
    label: 'Att förbereda',
    description: 'Utkast som ska kontrolleras och godkännas',
  },
  {
    key: 'warehouse',
    label: 'I lagret',
    description: 'Godkända listor som plockas eller packas',
  },
  {
    key: 'shipped',
    label: 'Skickade',
    description: 'Skickade och levererade listor',
  },
]

export function matchesPicklistFilter(
  status: PicklistStatus,
  filter: PicklistFilterKey,
): boolean {
  switch (filter) {
    case 'prepare':
      return status === 'Utkast' || status === 'AiGranskad'
    case 'warehouse':
      return (
        status === 'Godkänd' || status === 'UnderPlock' || status === 'Packad'
      )
    case 'shipped':
      return status === 'Skickad' || status === 'Levererad'
    default:
      return true
  }
}

/** Plain-language steps for the progress track (verbs, not system states). */
export const WORKFLOW_STEPS: {
  label: string
  description: string
  doneWhen: PicklistStatus[]
}[] = [
  {
    label: 'Kontrollera',
    description: 'Automatisk kontroll av tillbehör, dimensioner, miljö- och säkerhetskrav',
    doneWhen: ['AiGranskad', 'Godkänd', 'UnderPlock', 'Packad', 'Skickad', 'Levererad'],
  },
  {
    label: 'Godkänn',
    description: 'Godkännande reserverar materialet i lagret',
    doneWhen: ['Godkänd', 'UnderPlock', 'Packad', 'Skickad', 'Levererad'],
  },
  {
    label: 'Plocka',
    description: 'Lagret plockar raderna hylla för hylla',
    doneWhen: ['Packad', 'Skickad', 'Levererad'],
  },
  {
    label: 'Packa',
    description: 'Plockat material packas för transport',
    doneWhen: ['Packad', 'Skickad', 'Levererad'],
  },
  {
    label: 'Skicka',
    description: 'Materialet dras från lagersaldot och kostnaden bokförs på projektet',
    doneWhen: ['Skickad', 'Levererad'],
  },
  {
    label: 'Leverera',
    description: 'Mottagaren bekräftar leveransen på arbetsplatsen',
    doneWhen: ['Levererad'],
  },
]

/** Index of the step the user is currently on (first step that is not done). */
export function getCurrentStepIndex(status: PicklistStatus): number {
  const idx = WORKFLOW_STEPS.findIndex((s) => !s.doneWhen.includes(status))
  if (idx === -1) return WORKFLOW_STEPS.length
  // Picking & packing happen together while the list is under picking
  if (status === 'UnderPlock') return 2
  return idx
}

// ---------------------------------------------------------------------------
// Plain-language explanations for domain jargon (tooltips / legend)
// ---------------------------------------------------------------------------

export const SEVERITY_EXPLANATIONS: Record<FindingSeverity, string> = {
  Kritisk:
    'Kritiskt: måste åtgärdas eller avvisas med motivering innan listan kan godkännas.',
  Varning: 'Varning: bör ses över, men stoppar inte godkännandet.',
  Förslag: 'Förslag: frivillig förbättring.',
}

export const SOURCE_LABELS: Record<FindingSource, string> = {
  Regelmotor: 'Regelkontroll',
  'AI-modell': 'AI-modell',
  Hybrid: 'Regelkontroll + AI',
}

export const SOURCE_EXPLANATIONS: Record<FindingSource, string> = {
  Regelmotor:
    'Hittad av ByggKMA:s regelkontroll (fasta regler för tillbehör, dimensioner, miljö och lager).',
  'AI-modell': 'Föreslagen av en AI-modell. Kontrollera rimligheten innan du åtgärdar.',
  Hybrid: 'Hittad av regelkontrollen och bekräftad av en AI-modell.',
}

export const ENV_CLASS_EXPLANATIONS: Record<ArticleEnvironmentClass, string> = {
  Inomhus: 'Miljöklass Inomhus: får bara användas inomhus (tål inte fukt/väder).',
  Utomhus: 'Miljöklass Utomhus: tål väder och fukt.',
  Alla: 'Miljöklass Alla miljöer: kan användas både inomhus och utomhus.',
}

export const ECO_CERT_EXPLANATIONS: Record<EcoCertification, string> = {
  BASTA:
    'BASTA: produkten uppfyller BASTA-systemets krav på kemiskt innehåll (miljöklassning för byggprodukter).',
  'SundaHus A': 'SundaHus A: högsta betyg i SundaHus miljödata (rekommenderas).',
  'SundaHus B': 'SundaHus B: accepteras i SundaHus miljödata.',
  'Ej krav': 'Ingen registrerad miljöklassning för artikeln.',
}

export const SDB_EXPLANATION =
  'SDB = säkerhetsdatablad. Produkten innehåller kemikalier och säkerhetsdatabladet måste finnas tillgängligt på arbetsplatsen.'

export const PPE_EXPLANATION =
  'PPE = personlig skyddsutrustning. Den som hanterar produkten måste använda skyddsutrustning.'

export const AI_MODE_OPTIONS: {
  value: 'Auto' | 'LocalHybrid' | 'LiveLlm'
  label: string
}[] = [
  { value: 'Auto', label: 'Automatiskt (rekommenderas)' },
  { value: 'LocalHybrid', label: 'Endast regelkontroll (offline)' },
  { value: 'LiveLlm', label: 'Regelkontroll + AI-modell (om konfigurerad)' },
]

/** DOM id of the review panel (used to scroll the user to open findings). */
export const FINDINGS_PANEL_ID = 'picklist-review-panel'
