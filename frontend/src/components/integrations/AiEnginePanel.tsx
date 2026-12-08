import { AlertTriangle, CheckCircle2, Loader2, Settings2, ShieldCheck, Wifi } from 'lucide-react'
import type {
  AiConfigResponseDto,
  AiConnectionTestResultDto,
  AiEngineStatusDto,
} from '../../types/api'
import { buttonClass } from '../common/formStyles'
import { aiTestAdvice, getPresetFacts, isRuleEnginePreset } from './aiTerms'

interface AiEnginePanelProps {
  engine: AiEngineStatusDto
  config: AiConfigResponseDto | null
  testing: boolean
  testResult: AiConnectionTestResultDto | null
  onTest: () => void
  onConfigure: () => void
}

export function AiEnginePanel({ engine, config, testing, testResult, onTest, onConfigure }: AiEnginePanelProps) {
  const preset = config?.presets.find((p) => p.id === config.presetId)
  const facts = preset ? getPresetFacts(preset, config?.baseUrl) : null
  const ruleEngineOnly = !config?.isLiveLlmEnabled || (preset ? isRuleEnginePreset(preset) : false)
  const missingKey = Boolean(config?.requiresApiKey && !config.hasApiKey)

  return (
    <section aria-labelledby="ai-heading" className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
      <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <p className="text-[11px] font-semibold tracking-wider text-[#4B5563] uppercase">AI-granskning av plocklistor</p>
          <h2 id="ai-heading" className="text-sm font-semibold text-[#111827]">
            {ruleEngineOnly
              ? 'Lokal regelmotor (ingen extern AI)'
              : `${config?.providerName ?? engine.provider} · ${config?.model ?? engine.model}`}
          </h2>
          <p className="max-w-3xl text-xs leading-relaxed text-[#374151]">
            {ruleEngineOnly
              ? `Plocklistor kontrolleras mot ${engine.deterministicRulesCount} fasta regler om tillbehör, säkerhet och miljö. Ingen data lämnar ByggKMA.`
              : `AI-tjänsten kompletterar de ${engine.deterministicRulesCount} fasta reglerna. Om tjänsten inte svarar används regelmotorn automatiskt.`}
          </p>
          {facts && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-[11.5px] text-[#374151]">
              <li className="inline-flex items-center gap-1">
                <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#134E4A]" />
                Data: <strong className="font-medium">{facts.dataLocation}</strong>
              </li>
              <li>Internet: <strong className="font-medium">{facts.internet}</strong></li>
              <li>
                API-nyckel:{' '}
                <strong className={`font-medium ${missingKey ? 'text-[#B91C1C]' : ''}`}>
                  {!config?.requiresApiKey ? 'Behövs inte' : config.hasApiKey ? 'Sparad' : 'Saknas'}
                </strong>
              </li>
            </ul>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" disabled={testing} onClick={onTest} className={buttonClass('secondary')}>
            {testing ? (
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wifi aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            {testing ? 'Testar…' : 'Testa anslutning'}
          </button>
          <button type="button" disabled={!config} onClick={onConfigure} className={buttonClass('primary')}>
            <Settings2 aria-hidden="true" className="h-3.5 w-3.5" />
            Ändra AI-inställningar
          </button>
        </div>
      </div>

      {testResult && (
        <div
          role="status"
          className={`flex items-start gap-2 border-t px-5 py-2.5 text-xs ${
            testResult.success
              ? 'border-[#B6D9CE] bg-[#E6F4EE]/60 text-[#0F3F3C]'
              : 'border-[#E5B8B8] bg-[#FEF2F2] text-[#7F1D1D]'
          }`}
        >
          {testResult.success ? (
            <CheckCircle2 aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#134E4A]" />
          ) : (
            <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
          )}
          <p className="min-w-0">
            <span className="font-medium">{testResult.success ? 'Anslutningen fungerar. ' : 'Anslutningen fungerar inte. '}</span>
            {testResult.message}
            {!testResult.success && <span className="block font-medium">{aiTestAdvice(testResult.message)}</span>}
          </p>
        </div>
      )}
    </section>
  )
}
