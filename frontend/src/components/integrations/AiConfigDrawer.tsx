import { AlertTriangle, CheckCircle2, KeyRound, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import { getErrorMessage } from '../../lib/format'
import { validateDecimal } from '../../lib/numberInput'
import type {
  AiConfigResponseDto,
  AiConnectionTestResultDto,
  AiPresetDto,
  UpdateAiConfigRequest,
} from '../../types/api'
import { Drawer } from '../ui/Drawer'
import { useToast } from '../ui/useToast'
import { Field } from '../ui/Field'
import { buttonClass, describedBy, inputClass } from '../ui/controls'
import { aiTestAdvice, getPresetFacts, isRuleEnginePreset } from './aiTerms'

interface AiConfigDrawerProps {
  config: AiConfigResponseDto
  onClose: () => void
  /** Called after the configuration was saved (also when saved before a test). */
  onSaved: (updated: AiConfigResponseDto) => void
}

export function AiConfigDrawer({ config, onClose, onSaved }: AiConfigDrawerProps) {
  const toast = useToast()
  const initialPreset = config.presets.find((p) => p.id === config.presetId) ?? config.presets[0]

  const [presetId, setPresetId] = useState(initialPreset?.id ?? config.presetId)
  const [providerName, setProviderName] = useState(config.providerName)
  const [baseUrl, setBaseUrl] = useState(config.baseUrl)
  const [model, setModel] = useState(config.model)
  const [apiKey, setApiKey] = useState('')
  const [clearApiKey, setClearApiKey] = useState(false)
  const [timeout, setTimeoutValue] = useState(String(config.timeoutSeconds || 30))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [testResult, setTestResult] = useState<AiConnectionTestResultDto | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const preset: AiPresetDto | undefined = config.presets.find((p) => p.id === presetId)
  const ruleEngine = preset ? isRuleEnginePreset(preset) : false
  const keyStored = config.hasApiKey && !clearApiKey

  const errors: Record<string, string> = {}
  if (!ruleEngine) {
    const url = baseUrl.trim()
    if (!url) errors.baseUrl = 'Ange adressen till AI-tjänsten.'
    else if (!/^https?:\/\/[^\s]+$/i.test(url)) errors.baseUrl = 'Adressen ska börja med http:// eller https://.'
    else if (/DIN-RESURS/i.test(url)) errors.baseUrl = 'Byt ut DIN-RESURS mot namnet på er Azure-resurs.'
    if (!model.trim()) errors.model = 'Ange vilken modell som ska användas.'
    if (preset?.requiresApiKey && !apiKey.trim() && !keyStored) {
      errors.apiKey = `${preset.providerName} kräver en API-nyckel.`
    }
    const t = validateDecimal(timeout, { label: 'Väntetid', required: true, min: 5, max: 180, integer: true })
    if (!t.ok) errors.timeout = t.error
  }
  const err = (k: string) => (submitted ? errors[k] ?? null : null)

  const selectPreset = (p: AiPresetDto) => {
    setPresetId(p.id)
    setProviderName(p.providerName)
    setBaseUrl(p.defaultBaseUrl)
    setModel(p.defaultModel)
    setClearApiKey(false)
    setTestResult(null)
    setServerError(null)
  }

  const payload = (): UpdateAiConfigRequest => ({
    presetId,
    providerName: providerName.trim() || null,
    baseUrl: baseUrl.trim() || null,
    model: model.trim() || null,
    apiKey: apiKey.trim() || null,
    clearApiKey,
    timeoutSeconds: Number(timeout) || 30,
  })

  const save = async (thenTest: boolean) => {
    setSubmitted(true)
    setServerError(null)
    setTestResult(null)
    if (Object.keys(errors).length > 0) {
      // Move focus to the first field that needs attention (errors render on this click).
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('#ai-config-form [aria-invalid="true"]')?.focus()
      })
      return
    }
    setBusy(thenTest ? 'test' : 'save')
    try {
      const updated = await api.updateAiConfig(payload())
      setApiKey('')
      setClearApiKey(false)
      onSaved(updated)
      if (!thenTest) {
        toast.success(
          'AI-inställningarna är sparade',
          updated.isLiveLlmEnabled
            ? `Plocklistor granskas nu med ${updated.providerName} (${updated.model}) och den lokala regelmotorn.`
            : 'Plocklistor granskas med den lokala regelmotorn.',
        )
        onClose()
        return
      }
      const result = await api.testAiConfig()
      setTestResult(result)
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const facts = preset ? getPresetFacts(preset, baseUrl) : null

  return (
    <Drawer
      open
      onClose={onClose}
      title="AI-inställningar"
      subtitle="Välj vilken AI som granskar plocklistorna. Den lokala regelmotorn körs alltid som grund."
      size="xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={buttonClass('secondary')}>
            Avbryt
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void save(true)}
            className={buttonClass('secondary')}
          >
            {busy === 'test' && <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />}
            {busy === 'test' ? 'Sparar och testar…' : 'Spara och testa'}
          </button>
          <button type="submit" form="ai-config-form" disabled={busy !== null} className={buttonClass('primary')}>
            {busy === 'save' ? 'Sparar…' : 'Spara'}
          </button>
        </>
      }
    >
      <form
        id="ai-config-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
        className="space-y-5"
      >
        <fieldset>
          <legend className="text-xs font-semibold text-ink">Var ska plocklistorna granskas?</legend>
          <p className="mt-0.5 text-xs text-ink-3">
            Plocklistornas innehåll (artiklar, antal, projekt) skickas till den AI du väljer.
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2">
            {config.presets.map((p) => {
              const active = p.id === presetId
              const f = getPresetFacts(p)
              return (
                <label
                  key={p.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xs border px-3.5 py-3 transition-colors focus-within:ring-2 focus-within:ring-ink/40 ${
                    active ? 'border-ink bg-marker-soft' : 'border-line bg-white hover:bg-paper-2'
                  }`}
                >
                  <input
                    type="radio"
                    name="ai-preset"
                    checked={active}
                    onChange={() => selectPreset(p)}
                    aria-labelledby={`preset-${p.id}-label`}
                    aria-describedby={`preset-${p.id}-desc`}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                  />
                  <span className="min-w-0">
                    <span id={`preset-${p.id}-label`} className="block text-xs font-semibold text-ink">{p.label}</span>
                    <span id={`preset-${p.id}-desc`} className="mt-0.5 block text-xs leading-snug text-ink-3">{p.complianceNote}</span>
                    <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-2">
                      <span>Data: <strong className="font-medium">{f.dataLocation}</strong></span>
                      <span>Internet: <strong className="font-medium">{f.internet}</strong></span>
                      <span>API-nyckel: <strong className="font-medium">{f.apiKey}</strong></span>
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        {!ruleEngine && preset && (
          <div className="space-y-4 border-t border-line-soft pt-4">
            {facts && (
              <p className="rounded-xs border border-line bg-paper-2 px-3 py-2 text-xs text-ink-2">
                Med de här inställningarna: <strong className="font-medium">{facts.dataLocation}</strong>.
              </p>
            )}
            <Field
              id="ai-base-url"
              label="Adress till AI-tjänsten (Base URL)"
              required
              hint="OpenAI-kompatibel adress, t.ex. https://api.mistral.ai/v1 eller http://localhost:11434/v1."
              error={err('baseUrl')}
            >
              <input
                id="ai-base-url"
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                aria-invalid={Boolean(err('baseUrl'))}
                aria-describedby={describedBy('ai-base-url', true, err('baseUrl'))}
                className={inputClass(Boolean(err('baseUrl')), 'font-mono')}
              />
            </Field>

            <Field id="ai-model" label="Modell" required error={err('model')}>
              <input
                id="ai-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                aria-invalid={Boolean(err('model'))}
                aria-describedby={describedBy('ai-model', null, err('model'))}
                className={inputClass(Boolean(err('model')), 'font-mono')}
              />
            </Field>
            {preset.recommendedModels.length > 0 && (
              <div className="-mt-2">
                <p className="text-xs text-ink-3">Rekommenderade modeller:</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {preset.recommendedModels.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={model === m}
                      onClick={() => setModel(m)}
                      className={`min-h-8 rounded-xs border px-2 font-mono text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:outline-none ${
                        model === m
                          ? 'border-ink bg-marker font-semibold text-ink'
                          : 'border-line-strong bg-paper-2 text-ink-2 hover:border-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {preset.requiresApiKey ? (
              <div className="rounded-xs border border-line-soft bg-paper-2 p-3.5">
                <Field
                  id="ai-api-key"
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <KeyRound aria-hidden="true" className="h-3.5 w-3.5 text-ink" />
                      API-nyckel
                    </span>
                  }
                  required={!keyStored}
                  hint={
                    keyStored
                      ? 'En nyckel är redan sparad (visas inte). Lämna tomt för att behålla den.'
                      : `Skapas i ${preset.providerName}s administrationsportal. Nyckeln sparas på servern och visas aldrig igen.`
                  }
                  error={err('apiKey')}
                >
                  <input
                    id="ai-api-key"
                    type="password"
                    autoComplete="new-password"
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value)
                      if (e.target.value) setClearApiKey(false)
                    }}
                    placeholder={keyStored ? '••••••••' : 'Klistra in nyckeln'}
                    aria-invalid={Boolean(err('apiKey'))}
                    aria-describedby={describedBy('ai-api-key', true, err('apiKey'))}
                    className={inputClass(Boolean(err('apiKey')), 'font-mono')}
                  />
                </Field>
                {config.hasApiKey && (
                  <label className="mt-2 flex min-h-8 items-center gap-2 text-xs text-ink-2">
                    <input
                      type="checkbox"
                      checked={clearApiKey}
                      onChange={(e) => {
                        setClearApiKey(e.target.checked)
                        if (e.target.checked) setApiKey('')
                      }}
                      className="h-4 w-4 accent-ink"
                    />
                    Ta bort den sparade nyckeln
                  </label>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-3">Ingen API-nyckel behövs för det här valet.</p>
            )}

            <details className="text-xs text-ink-2">
              <summary className="min-h-8 cursor-pointer py-1.5 font-medium text-ink">
                Avancerat
              </summary>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field id="ai-provider" label="Visningsnamn för leverantören">
                  <input
                    id="ai-provider"
                    type="text"
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    className={inputClass()}
                  />
                </Field>
                <Field
                  id="ai-timeout"
                  label="Max väntetid (sekunder)"
                  hint="Efter så här lång tid används regelmotorn i stället."
                  error={err('timeout')}
                >
                  <input
                    id="ai-timeout"
                    type="text"
                    inputMode="numeric"
                    value={timeout}
                    onChange={(e) => setTimeoutValue(e.target.value)}
                    aria-invalid={Boolean(err('timeout'))}
                    aria-describedby={describedBy('ai-timeout', true, err('timeout'))}
                    className={inputClass(Boolean(err('timeout')), 'tabular-nums')}
                  />
                </Field>
              </div>
            </details>
          </div>
        )}

        <p className="text-xs text-ink-3">
          ”Spara och testa” sparar inställningarna och provar sedan anslutningen. Misslyckas testet
          används den lokala regelmotorn tills anslutningen fungerar.
        </p>

        {serverError && (
          <p role="alert" className="rounded-xs border border-danger-line bg-danger-soft px-3 py-2 text-xs font-medium text-danger-strong">
            Inställningarna sparades inte: {serverError}
          </p>
        )}

        {testResult && (
          <div
            role="status"
            className={`rounded-xs border p-3.5 text-xs ${
              testResult.success
                ? 'border-ok-line bg-ok-soft/60 text-ok-strong'
                : 'border-danger-line bg-danger-soft text-danger-ink'
            }`}
          >
            <div className="flex items-start gap-2">
              {testResult.success ? (
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
              ) : (
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              )}
              <div className="min-w-0">
                <p className="font-semibold">
                  {testResult.success ? 'Sparat — anslutningen fungerar' : 'Sparat — men anslutningen fungerar inte'}
                </p>
                <p className="mt-0.5 leading-relaxed">{testResult.message}</p>
                {!testResult.success && <p className="mt-1 font-medium">{aiTestAdvice(testResult.message)}</p>}
              </div>
            </div>
            {testResult.discoveredModels.length > 0 && (
              <div className="mt-3 border-t border-ok-line/70 pt-2.5">
                <p className="text-xs font-medium">Modeller som finns på servern (välj och spara igen):</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {testResult.discoveredModels.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={model === m}
                      onClick={() => setModel(m)}
                      className={`min-h-8 rounded-xs border px-2 font-mono text-xs focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:outline-none ${
                        model === m ? 'border-ink bg-marker font-semibold text-ink' : 'border-ok-line bg-white text-ink hover:border-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </form>
    </Drawer>
  )
}
