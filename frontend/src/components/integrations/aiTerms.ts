import type { AiPresetDto } from '../../types/api'

function isLocalUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/|$)/i.test(url.trim())
}

/** True for the built-in rule engine (no endpoint, no key). */
export function isRuleEnginePreset(preset: Pick<AiPresetDto, 'defaultBaseUrl' | 'requiresApiKey'>): boolean {
  return !preset.defaultBaseUrl && !preset.requiresApiKey
}

export interface PresetFacts {
  /** Where the picklist data is processed, in plain words. */
  dataLocation: string
  internet: string
  apiKey: string
}

export function getPresetFacts(preset: AiPresetDto, baseUrl = preset.defaultBaseUrl): PresetFacts {
  const ruleEngine = isRuleEnginePreset(preset)
  const local = ruleEngine || isLocalUrl(baseUrl)
  const residency = preset.dataResidency
  return {
    dataLocation: ruleEngine
      ? 'Stannar i ByggKMA — inget skickas vidare'
      : local
        ? 'Stannar på er egen server'
        : /EU/i.test(residency)
          ? `Skickas till ${preset.providerName} inom EU (${residency.replace(/^EU\s*/i, '').replace(/[()]/g, '') || 'EU'})`
          : `Skickas till ${preset.providerName} — kontrollera var tjänsten lagrar data`,
    internet: local ? 'Nej' : 'Ja',
    apiKey: preset.requiresApiKey ? 'Ja' : 'Nej',
  }
}

/** Adds a concrete next step to a failed connection test message. */
export function aiTestAdvice(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('api-nyckel') || m.includes('autentisering') || m.includes('401') || m.includes('403')) {
    return 'Kontrollera att API-nyckeln är rätt kopierad och fortfarande giltig.'
  }
  if (m.includes('lokal ai-tjänst') || m.includes('ollama') || m.includes('lm studio')) {
    return 'Starta AI-tjänsten på servern (t.ex. Ollama) och försök igen.'
  }
  if (m.includes('base url') || m.includes('404')) {
    return 'Kontrollera adressen. Den brukar sluta med /v1.'
  }
  if (m.includes('kunde inte ansluta') || m.includes('timeout') || m.includes('tidsgräns')) {
    return 'Kontrollera adressen och att servern når internet.'
  }
  return 'Granskningen fortsätter med den lokala regelmotorn tills anslutningen fungerar.'
}
