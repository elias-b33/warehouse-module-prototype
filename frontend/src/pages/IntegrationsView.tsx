import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  KeyRound,
  Loader2,
  Plug,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Wifi,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Drawer } from '../components/ui/Drawer'
import { Modal } from '../components/ui/Modal'
import {
  EmptyState,
  ErrorBanner,
  PageSkeleton,
} from '../components/ui/StateBlocks'
import {
  CodeBadge,
  IntegrationHealthBadge,
  IntegrationSyncStatusBadge,
} from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import {
  formatDateTime,
  formatEventType,
  formatJsonPretty,
  formatShortDateTime,
  getErrorMessage,
} from '../lib/format'
import type {
  AiConfigResponseDto,
  AiConnectionTestResultDto,
  AiPresetDto,
  IntegrationStatusResponseDto,
  IntegrationSyncLogDto,
  IntegrationSyncStatus,
  IntegrationSystemName,
} from '../types/api'

interface IntegrationsViewProps {
  refreshSignal: number
  onDataMutated: () => void
}

const SYSTEMS: IntegrationSystemName[] = [
  'Fortnox Ekonomi',
  'KMA-plattform',
  'Transport-API',
  'AI-tjänst',
]

export function IntegrationsView({
  refreshSignal,
  onDataMutated,
}: IntegrationsViewProps) {
  const toast = useToast()

  const [statusData, setStatusData] =
    useState<IntegrationStatusResponseDto | null>(null)
  const [aiConfig, setAiConfig] = useState<AiConfigResponseDto | null>(null)
  const [logs, setLogs] = useState<IntegrationSyncLogDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [systemFilter, setSystemFilter] = useState<IntegrationSystemName | ''>(
    '',
  )
  const [statusFilter, setStatusFilter] = useState<IntegrationSyncStatus | ''>(
    '',
  )

  // Right-anchored Drawer JSON Payload Inspector
  const [inspectedLog, setInspectedLog] =
    useState<IntegrationSyncLogDto | null>(null)
  const [copiedJson, setCopiedJson] = useState(false)

  // Pluggable EU / Local AI Configuration Drawer
  const [showAiDrawer, setShowAiDrawer] = useState(false)
  const [presetId, setPresetId] = useState('local-rules')
  const [providerName, setProviderName] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [modelName, setModelName] = useState('')
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [clearApiKey, setClearApiKey] = useState(false)
  const [timeoutSeconds, setTimeoutSeconds] = useState('20')
  const [savingAiConfig, setSavingAiConfig] = useState(false)
  const [testingAi, setTestingAi] = useState(false)
  const [testResult, setTestResult] =
    useState<AiConnectionTestResultDto | null>(null)

  // Outbox Mutations
  const [retryingId, setRetryingId] = useState<number | null>(null)
  const [simulatingSystem, setSimulatingSystem] =
    useState<IntegrationSystemName | null>(null)

  // Custom Simulate Failure Modal
  const [showSimModal, setShowSimModal] = useState(false)
  const [simSystem, setSimSystem] =
    useState<IntegrationSystemName>('Fortnox Ekonomi')
  const [simEventType, setSimEventType] = useState('ProjectEconomySync')
  const [simRefId, setSimRefId] = useState('PRJ-2026-01')
  const [simMessage, setSimMessage] = useState(
    'Simulerad driftstörning: Fortnox API svarade HTTP 503 Service Unavailable (rate limit).',
  )

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [st, lg, cfg] = await Promise.all([
        api.getIntegrationsStatus(),
        api.getIntegrationLogs({
          systemName: systemFilter || undefined,
          status: statusFilter || undefined,
          take: 100,
        }),
        api.getAiConfig().catch(() => null),
      ])
      setStatusData(st)
      setLogs(lg)
      if (cfg) setAiConfig(cfg)
      setInspectedLog((prev) =>
        prev ? (lg.find((item) => item.id === prev.id) ?? prev) : null,
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [systemFilter, statusFilter])

  useEffect(() => {
    void loadData()
  }, [loadData, refreshSignal])

  const selectedPreset = useMemo<AiPresetDto | null>(() => {
    if (!aiConfig) return null
    return aiConfig.presets.find((p) => p.id === presetId) ?? null
  }, [aiConfig, presetId])

  const openAiConfigDrawer = () => {
    if (aiConfig) {
      setPresetId(aiConfig.presetId)
      setProviderName(aiConfig.providerName)
      setBaseUrl(aiConfig.baseUrl)
      setModelName(aiConfig.model)
      setTimeoutSeconds(String(aiConfig.timeoutSeconds || 20))
    }
    setApiKeyInput('')
    setClearApiKey(false)
    setTestResult(null)
    setShowAiDrawer(true)
  }

  const handleSelectPreset = (preset: AiPresetDto) => {
    setPresetId(preset.id)
    setProviderName(preset.providerName)
    setBaseUrl(preset.defaultBaseUrl)
    setModelName(preset.defaultModel)
    setClearApiKey(false)
    setTestResult(null)
  }

  const buildAiUpdatePayload = () => ({
    presetId,
    providerName: providerName.trim() || null,
    baseUrl: baseUrl.trim() || null,
    model: modelName.trim() || null,
    apiKey: apiKeyInput.trim() ? apiKeyInput.trim() : null,
    clearApiKey,
    timeoutSeconds: Number(timeoutSeconds) || 20,
  })

  const handleSaveAiConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setSavingAiConfig(true)
    try {
      const updated = await api.updateAiConfig(buildAiUpdatePayload())
      setAiConfig(updated)
      setApiKeyInput('')
      setClearApiKey(false)
      toast.success(
        'AI-konfiguration sparad & aktiverad',
        `${updated.providerName} (${updated.model || 'Lokal regelmotor'}) · ${updated.dataResidency}`,
      )
      setShowAiDrawer(false)
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Kunde inte spara AI-konfiguration', getErrorMessage(err))
    } finally {
      setSavingAiConfig(false)
    }
  }

  const handleTestAiConnection = async (saveFormFirst: boolean) => {
    setTestingAi(true)
    setTestResult(null)
    try {
      if (saveFormFirst) {
        const updated = await api.updateAiConfig(buildAiUpdatePayload())
        setAiConfig(updated)
        setApiKeyInput('')
        setClearApiKey(false)
      }
      const res = await api.testAiConfig()
      setTestResult(res)
      if (res.success) {
        toast.success(
          `Anslutningstest lyckades (${res.latencyMs} ms)`,
          res.message,
        )
      } else {
        toast.warning(
          `Anslutningstest misslyckades (${res.latencyMs} ms)`,
          res.message,
        )
      }
      if (saveFormFirst) {
        await loadData()
      }
    } catch (err) {
      toast.error('Anslutningstest misslyckades', getErrorMessage(err))
    } finally {
      setTestingAi(false)
    }
  }

  const handleQuickSimulateFailure = async (
    systemName: IntegrationSystemName,
  ) => {
    setSimulatingSystem(systemName)
    try {
      const defaults: Record<
        IntegrationSystemName,
        { eventType: string; ref: string; msg: string }
      > = {
        'Fortnox Ekonomi': {
          eventType: 'ProjectEconomySync',
          ref: 'PRJ-2026-01',
          msg: 'Simulerat fel: Fortnox API svarade HTTP 503 Service Unavailable (rate limit).',
        },
        'KMA-plattform': {
          eventType: 'MaterialDeliveredKma',
          ref: 'PL-2026-001',
          msg: 'Simulerat fel: KMA-webhook timeout efter 10s.',
        },
        'Transport-API': {
          eventType: 'TransportBookingDispatch',
          ref: 'TR-2026-001',
          msg: 'Simulerat fel: nShift/Transport-API tillfälligt otillgängligt (HTTP 502).',
        },
        'AI-tjänst': {
          eventType: 'HybridAiReview',
          ref: 'PL-2026-002',
          msg: 'Simulerat fel: Extern LLM-endpoint svarade 429 — lokal regelmotor tog över.',
        },
      }
      const preset = defaults[systemName]
      const created = await api.simulateIntegrationFailure({
        systemName,
        eventType: preset.eventType,
        referenceId: preset.ref,
        errorMessage: preset.msg,
      })
      toast.warning(
        `Driftstörning simulerad mot ${systemName}`,
        `Outbox-post #${created.id} skapad med status Misslyckad.`,
      )
      setInspectedLog(created)
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Kunde inte simulera driftstörning', getErrorMessage(err))
    } finally {
      setSimulatingSystem(null)
    }
  }

  const handleCustomSimulateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSimulatingSystem(simSystem)
    try {
      const created = await api.simulateIntegrationFailure({
        systemName: simSystem,
        eventType: simEventType.trim() || undefined,
        referenceId: simRefId.trim() || undefined,
        errorMessage: simMessage.trim() || undefined,
      })
      toast.warning(
        `Simulerat integrationsfel skapat (#${created.id})`,
        `${created.systemName}: ${created.responseMessage ?? 'Misslyckad'}`,
      )
      setShowSimModal(false)
      setInspectedLog(created)
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Kunde inte skapa simulerat fel', getErrorMessage(err))
    } finally {
      setSimulatingSystem(null)
    }
  }

  const handleRetryLog = async (log: IntegrationSyncLogDto) => {
    setRetryingId(log.id)
    try {
      const updated = await api.retryIntegrationLog(log.id)
      toast.success(
        `Återförsök lyckades — ${updated.systemName}`,
        `${formatEventType(updated.eventType)} (${updated.referenceId}) synkad på försök #${updated.attempts}.`,
      )
      setInspectedLog((prev) => (prev?.id === updated.id ? updated : prev))
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Återförsök misslyckades', getErrorMessage(err))
    } finally {
      setRetryingId(null)
    }
  }

  const handleCopyJson = async (rawJson: string) => {
    try {
      await navigator.clipboard.writeText(formatJsonPretty(rawJson))
      setCopiedJson(true)
      window.setTimeout(() => setCopiedJson(false), 1800)
    } catch {
      toast.info('Kopiera JSON', 'Markera JSON-texten för att kopiera.')
    }
  }

  if (loading && !statusData) {
    return <PageSkeleton />
  }

  if (error && !statusData) {
    return (
      <ErrorBanner
        title="Integrationsstatus kunde inte hämtas"
        message={error}
        onRetry={() => void loadData()}
      />
    )
  }

  if (!statusData) return null

  const { aiEngine, providers } = statusData

  const isLocalOnlyPreset =
    selectedPreset !== null &&
    !selectedPreset.defaultBaseUrl &&
    !selectedPreset.requiresApiKey &&
    presetId.toLowerCase().includes('local')

  return (
    <div className="space-y-5">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera integrationsdata"
          message={error}
          onRetry={() => void loadData()}
        />
      )}

      {/* Pluggable EU / Local AI Engine Panel */}
      <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="flex flex-col gap-4 border-b border-[#E8EBE8] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-[4px] bg-[#E6F4EE] px-2 py-0.5 text-[11.5px] font-medium text-[#134E4A]">
                {aiEngine.activeMode}
              </span>
              {aiConfig?.dataResidency && (
                <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#ECEEEB] px-2 py-0.5 text-[11.5px] font-medium text-[#374151]">
                  <ShieldCheck className="h-3 w-3 text-[#134E4A]" />
                  {aiConfig.dataResidency}
                </span>
              )}
              <span className="font-mono text-xs font-medium text-[#374151]">
                {aiConfig?.model || aiEngine.model}
              </span>
              <span className="text-xs text-[#6B7280] tabular-nums">
                · {aiEngine.deterministicRulesCount} aktiva domänregler
              </span>
            </div>
            <h2 className="text-sm font-semibold text-[#111827]">
              {aiConfig?.providerName || aiEngine.provider}
            </h2>
            <p className="max-w-3xl text-xs text-[#4B5563]">
              {aiEngine.description}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testingAi}
              onClick={() => void handleTestAiConnection(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
            >
              {testingAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#134E4A]" />
              ) : (
                <Wifi className="h-3.5 w-3.5 text-[#4B5563]" />
              )}
              Testa anslutning
            </button>

            <button
              type="button"
              onClick={openAiConfigDrawer}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Konfigurera AI-modell
            </button>
          </div>
        </div>

        {/* Inline Quick Test Feedback if triggered outside drawer */}
        {testResult && !showAiDrawer && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-xs ${
              testResult.success
                ? 'bg-[#E6F4EE]/60 text-[#0F3F3C]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              {testResult.success ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#134E4A]" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-[#B91C1C]" />
              )}
              {testResult.message}
            </span>
            <span className="font-mono text-[11px] tabular-nums">
              Svarstid: {testResult.latencyMs} ms
            </span>
          </div>
        )}
      </section>

      {/* Provider Health Grid — Flat architectural 2×2 at 1280px, 4-col on 2xl */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {providers.map((provider) => {
          const hasFailure =
            provider.failedCount > 0 || provider.status === 'Störning'
          return (
            <div
              key={provider.systemName}
              className={`flex flex-col justify-between rounded-[6px] border bg-white p-4 ${
                hasFailure ? 'border-[#E5B8B8]' : 'border-[#D9DDD9]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-semibold whitespace-nowrap text-[#111827]">
                      {provider.systemName}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#6B7280]">
                      {provider.mode}
                    </p>
                  </div>
                  <IntegrationHealthBadge status={provider.status} />
                </div>

                <p
                  className="mt-2.5 break-words font-mono text-[11px] leading-snug text-[#4B5563]"
                  title={provider.endpointHint}
                >
                  {provider.endpointHint}
                </p>

                <div className="mt-3 grid grid-cols-3 divide-x divide-[#E5E8E5] rounded-[4px] border border-[#E5E8E5] bg-[#F7F8F7] py-2 text-center tabular-nums">
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      {provider.totalSynced}
                    </p>
                    <p className="text-[10.5px] text-[#6B7280]">Synkade</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      {provider.queuedCount}
                    </p>
                    <p className="text-[10.5px] text-[#6B7280]">Köade</p>
                  </div>
                  <div>
                    <p
                      className={`text-sm font-semibold ${
                        provider.failedCount > 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#111827]'
                      }`}
                    >
                      {provider.failedCount}
                    </p>
                    <p className="text-[10.5px] text-[#6B7280]">Fel</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E8EBE8] pt-2.5">
                <span className="truncate text-[11px] text-[#6B7280] tabular-nums">
                  Senast: {formatShortDateTime(provider.lastSyncAt)}
                </span>
                <button
                  type="button"
                  disabled={simulatingSystem === provider.systemName}
                  onClick={() =>
                    void handleQuickSimulateFailure(provider.systemName)
                  }
                  className="shrink-0 rounded-[4px] border border-[#CFD5D2] bg-white px-2 py-1 text-[11px] font-medium whitespace-nowrap text-[#374151] transition-colors hover:border-[#E5B8B8] hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-50"
                >
                  Simulera fel
                </button>
              </div>
            </div>
          )
        })}
      </section>

      {/* Outbox & Sync Logs Table */}
      <section className="overflow-hidden rounded-[6px] border border-[#D9DDD9] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9DDD9] px-4 py-3">
          <div>
            <h3 className="text-[13px] font-semibold text-[#111827]">
              Outbox &amp; Integrationslogg ({logs.length})
            </h3>
            <p className="text-[11.5px] text-[#6B7280]">
              Klicka på en rad eller ”JSON” för att inspektera hela payloaden
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={systemFilter}
              onChange={(e) =>
                setSystemFilter(e.target.value as IntegrationSystemName | '')
              }
              className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
            >
              <option value="">Alla system</option>
              {SYSTEMS.map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as IntegrationSyncStatus | '')
              }
              className="h-8 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#374151] focus:border-[#134E4A] focus:outline-none"
            >
              <option value="">Alla statusar</option>
              <option value="Synkad">Synkad</option>
              <option value="Köad">Köad</option>
              <option value="Misslyckad">Misslyckad</option>
            </select>

            <button
              type="button"
              onClick={() => setShowSimModal(true)}
              className="h-8 rounded-[5px] border border-[#E5B8B8] bg-white px-2.5 text-xs font-medium whitespace-nowrap text-[#B91C1C] hover:bg-[#FEF2F2]"
            >
              Simulera driftstörning
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Plug className="h-4 w-4" />}
              title="Inga synkloggar matchar filtret"
              description="Skicka en plocklista, synka projektbudget eller simulera en driftstörning."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">System</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">
                    Händelse &amp; Referens
                  </th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                  <th className="hidden px-3 py-2.5 text-right whitespace-nowrap 2xl:table-cell">
                    Försök
                  </th>
                  <th className="px-3 py-2.5">Svar</th>
                  <th className="hidden px-3 py-2.5 whitespace-nowrap 2xl:table-cell">
                    Tidpunkt
                  </th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">
                    Åtgärd
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBE8]">
                {logs.map((log) => {
                  const canRetry =
                    log.status === 'Misslyckad' || log.status === 'Köad'
                  const isSelected = inspectedLog?.id === log.id

                  return (
                    <tr
                      key={log.id}
                      onClick={() => setInspectedLog(log)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#134E4A]/[0.06]'
                          : log.status === 'Misslyckad'
                            ? 'bg-[#FEF2F2]/60 hover:bg-[#FEF2F2]'
                            : 'hover:bg-[#F7F8F7]'
                      }`}
                    >
                      <td className="px-4 py-2.5 align-top whitespace-nowrap">
                        <p className="font-medium text-[#111827]">
                          {log.systemName}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-[#6B7280] tabular-nums 2xl:hidden">
                          {formatShortDateTime(
                            log.lastAttemptAt ?? log.createdAt,
                          )}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#111827]">
                            {formatEventType(log.eventType)}
                          </span>
                          <CodeBadge>{log.referenceId}</CodeBadge>
                        </div>
                        <p className="mt-0.5 font-mono text-[10.5px] text-[#6B7280]">
                          {log.eventType}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <IntegrationSyncStatusBadge status={log.status} />
                          <span className="font-mono text-[10.5px] text-[#6B7280] tabular-nums 2xl:hidden">
                            #{log.attempts}
                          </span>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2.5 align-top text-right font-mono whitespace-nowrap text-[#374151] tabular-nums 2xl:table-cell">
                        {log.attempts}
                      </td>
                      <td
                        className="px-3 py-2.5 align-top leading-snug text-[#4B5563]"
                        title={log.responseMessage ?? undefined}
                      >
                        <span className="line-clamp-2">
                          {log.responseMessage ?? '—'}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2.5 align-top whitespace-nowrap text-[#6B7280] tabular-nums 2xl:table-cell">
                        {formatShortDateTime(log.lastAttemptAt ?? log.createdAt)}
                      </td>
                      <td
                        className="px-4 py-2.5 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectedLog(log)}
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#CFD5D2] bg-white px-2 text-[11px] font-medium whitespace-nowrap text-[#374151] hover:bg-[#F3F4F2]"
                          >
                            <Code2 className="h-3 w-3 text-[#6B7280]" />
                            JSON
                          </button>
                          {canRetry && (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => void handleRetryLog(log)}
                              className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-[#134E4A] px-2.5 text-[11px] font-medium whitespace-nowrap text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${
                                  retryingId === log.id ? 'animate-spin' : ''
                                }`}
                              />
                              Försök igen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pluggable EU / Local AI Configuration Drawer */}
      <Drawer
        open={showAiDrawer}
        onClose={() => setShowAiDrawer(false)}
        title="Konfigurera AI-modell (EU & Lokal)"
        subtitle="Välj svensk/europeisk LLM eller 100 % lokal drift — deterministisk regelmotor kör alltid som bas"
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAiDrawer(false)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="button"
              disabled={testingAi || savingAiConfig}
              onClick={() => void handleTestAiConnection(true)}
              className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F2937] hover:bg-[#F3F4F2] disabled:opacity-50"
            >
              {testingAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#134E4A]" />
              ) : (
                <Wifi className="h-3.5 w-3.5 text-[#4B5563]" />
              )}
              Testa anslutning
            </button>
            <button
              type="submit"
              form="ai-config-form"
              disabled={savingAiConfig || testingAi}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
            >
              {savingAiConfig ? 'Sparar…' : 'Spara & aktivera'}
            </button>
          </>
        }
      >
        <form
          id="ai-config-form"
          onSubmit={(e) => void handleSaveAiConfig(e)}
          className="space-y-5"
        >
          {/* Preset Selector */}
          <div>
            <p className="text-xs font-semibold text-[#111827]">
              Välj leverantör &amp; datalagring (GDPR)
            </p>
            <div className="mt-2 divide-y divide-[#E8EBE8] overflow-hidden rounded-[6px] border border-[#D9DDD9]">
              {(aiConfig?.presets ?? []).map((preset) => {
                const active = preset.id === presetId
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`flex w-full items-start justify-between gap-3 border-l-[3px] px-3.5 py-3 text-left transition-colors ${
                      active
                        ? 'border-l-[#134E4A] bg-[#134E4A]/[0.06]'
                        : 'border-l-transparent bg-white hover:bg-[#F7F8F7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#111827]">
                          {preset.label}
                        </span>
                        <span className="rounded-[4px] bg-[#E6F4EE] px-1.5 py-0.5 text-[10.5px] font-medium text-[#134E4A]">
                          {preset.dataResidency}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] leading-snug text-[#4B5563]">
                        {preset.complianceNote}
                      </p>
                    </div>
                    <span
                      className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-full border ${
                        active
                          ? 'border-[#134E4A] bg-[#134E4A] ring-2 ring-[#134E4A]/20'
                          : 'border-[#BFC7C3] bg-white'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </div>

          {/* Model & Endpoint Settings */}
          {!isLocalOnlyPreset && (
            <div className="space-y-4 border-t border-[#E5E8E5] pt-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Leverantörsnamn
                  </label>
                  <input
                    type="text"
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151]">
                    Timeout (sekunder)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={timeoutSeconds}
                    onChange={(e) => setTimeoutSeconds(e.target.value)}
                    className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 font-mono text-xs text-[#111827] tabular-nums focus:border-[#134E4A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151]">
                  Base URL (OpenAI-kompatibel endpoint)
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="t.ex. https://api.mistral.ai/v1 eller http://localhost:11434/v1"
                  className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 font-mono text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#374151]">
                  Modellnamn
                </label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="t.ex. mistral-small-latest eller mistral-small3.1"
                  className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-1.5 font-mono text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
                />

                {selectedPreset &&
                  selectedPreset.recommendedModels.length > 0 && (
                    <div className="mt-2">
                      <p className="text-[11px] text-[#6B7280]">
                        Rekommenderade modeller:
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedPreset.recommendedModels.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setModelName(m)}
                            className={`rounded-[4px] border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                              modelName === m
                                ? 'border-[#134E4A] bg-[#134E4A] text-white'
                                : 'border-[#CFD5D2] bg-[#F7F8F7] text-[#374151] hover:border-[#134E4A]'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              {/* API Key Input (shown when preset requires key or custom) */}
              {(selectedPreset?.requiresApiKey ?? true) && (
                <div className="rounded-[5px] border border-[#E5E8E5] bg-[#F7F8F7] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111827]">
                      <KeyRound className="h-3.5 w-3.5 text-[#134E4A]" />
                      API-nyckel
                    </label>
                    {aiConfig?.hasApiKey && !clearApiKey && (
                      <span className="font-mono text-[11px] font-medium text-[#134E4A]">
                        API-nyckel sparad (maskerad)
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value)
                      if (e.target.value) setClearApiKey(false)
                    }}
                    placeholder={
                      aiConfig?.hasApiKey
                        ? 'Lämna tomt för att behålla befintlig nyckel…'
                        : 'Klistra in API-nyckel…'
                    }
                    className="mt-2 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-3 py-1.5 font-mono text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
                  />
                  {aiConfig?.hasApiKey && (
                    <label className="mt-2 flex items-center gap-2 text-[11.5px] text-[#4B5563]">
                      <input
                        type="checkbox"
                        checked={clearApiKey}
                        onChange={(e) => {
                          setClearApiKey(e.target.checked)
                          if (e.target.checked) setApiKeyInput('')
                        }}
                        className="h-3.5 w-3.5 rounded border-[#CFD5D2] accent-[#134E4A]"
                      />
                      Rensa sparad nyckel
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Live Connection Test Result + Discovered Models */}
          {testResult && (
            <div
              className={`rounded-[6px] border p-3.5 text-xs ${
                testResult.success
                  ? 'border-[#B6D9CE] bg-[#E6F4EE]/60 text-[#0F3F3C]'
                  : 'border-[#E5B8B8] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {testResult.success ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#134E4A]" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {testResult.success
                        ? 'Anslutning verifierad'
                        : 'Anslutning misslyckades'}
                    </p>
                    <p className="mt-0.5 leading-relaxed">{testResult.message}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums">
                  {testResult.latencyMs} ms
                </span>
              </div>

              {testResult.discoveredModels.length > 0 && (
                <div className="mt-3 border-t border-[#B6D9CE]/70 pt-2.5">
                  <p className="text-[11px] font-medium">
                    Upptäckta modeller på servern (klicka för att välja):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {testResult.discoveredModels.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModelName(m)}
                        className={`rounded-[4px] border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                          modelName === m
                            ? 'border-[#134E4A] bg-[#134E4A] text-white'
                            : 'border-[#B6D9CE] bg-white text-[#0F3F3C] hover:border-[#134E4A]'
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

      {/* Right-Anchored Outbox JSON Payload Inspector Drawer */}
      <Drawer
        open={inspectedLog !== null}
        onClose={() => setInspectedLog(null)}
        title={
          inspectedLog
            ? `Outbox #${inspectedLog.id} — ${formatEventType(inspectedLog.eventType)}`
            : 'Outbox-detaljer'
        }
        subtitle={
          inspectedLog
            ? `${inspectedLog.systemName} · Referens ${inspectedLog.referenceId}`
            : undefined
        }
        size="lg"
        footer={
          inspectedLog && (
            <>
              <button
                type="button"
                onClick={() => setInspectedLog(null)}
                className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
              >
                Stäng
              </button>
              {(inspectedLog.status === 'Misslyckad' ||
                inspectedLog.status === 'Köad') && (
                <button
                  type="button"
                  disabled={retryingId === inspectedLog.id}
                  onClick={() => void handleRetryLog(inspectedLog)}
                  className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      retryingId === inspectedLog.id ? 'animate-spin' : ''
                    }`}
                  />
                  Försök igen (Retry)
                </button>
              )}
            </>
          )
        }
      >
        {inspectedLog && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] p-3.5 text-xs">
              <div>
                <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                  Status
                </p>
                <div className="mt-1">
                  <IntegrationSyncStatusBadge status={inspectedLog.status} />
                </div>
              </div>
              <div>
                <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                  Antal försök
                </p>
                <p className="mt-1 font-mono font-semibold text-[#111827] tabular-nums">
                  {inspectedLog.attempts}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                  Skapad
                </p>
                <p className="mt-1 text-[#374151] tabular-nums">
                  {formatDateTime(inspectedLog.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                  Senaste försök
                </p>
                <p className="mt-1 text-[#374151] tabular-nums">
                  {formatDateTime(inspectedLog.lastAttemptAt)}
                </p>
              </div>
              <div className="col-span-2 border-t border-[#E5E8E5] pt-2.5">
                <p className="text-[10.5px] font-medium text-[#6B7280] uppercase">
                  Händelsetyp (teknisk nyckel)
                </p>
                <p className="mt-0.5 font-mono text-xs text-[#111827]">
                  {inspectedLog.eventType}
                </p>
              </div>
            </div>

            {inspectedLog.responseMessage && (
              <div
                className={`rounded-[5px] border p-3 text-xs ${
                  inspectedLog.status === 'Misslyckad'
                    ? 'border-[#E5B8B8] bg-[#FEF2F2] text-[#991B1B]'
                    : 'border-[#D9DDD9] bg-white text-[#374151]'
                }`}
              >
                <p className="text-[10.5px] font-semibold tracking-wider uppercase opacity-75">
                  Svar / Felmeddelande
                </p>
                <p className="mt-1 leading-relaxed">
                  {inspectedLog.responseMessage}
                </p>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827]">
                  JSON Payload
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyJson(inspectedLog.payloadJson)}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#CFD5D2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F2]"
                >
                  {copiedJson ? (
                    <>
                      <Check className="h-3 w-3 text-[#134E4A]" />
                      Kopierad
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-[#6B7280]" />
                      Kopiera JSON
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-[420px] overflow-auto rounded-[5px] border border-[#2C3338] bg-[#161B1D] p-4 font-mono text-xs leading-relaxed text-[#A7F3D0]">
                {formatJsonPretty(inspectedLog.payloadJson)}
              </pre>
            </div>
          </div>
        )}
      </Drawer>

      {/* Custom Simulate Failure Modal */}
      <Modal
        open={showSimModal}
        onClose={() => setShowSimModal(false)}
        title="Simulera driftstörning"
        subtitle="Skapar ett misslyckat Outbox-jobb för att verifiera felisolering och återförsök"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowSimModal(false)}
              className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="simulate-failure-form"
              disabled={simulatingSystem !== null}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#B91C1C] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-50"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Skapa driftstörning
            </button>
          </>
        }
      >
        <form
          id="simulate-failure-form"
          onSubmit={(e) => void handleCustomSimulateSubmit(e)}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Externt system
            </label>
            <select
              value={simSystem}
              onChange={(e) =>
                setSimSystem(e.target.value as IntegrationSystemName)
              }
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            >
              {SYSTEMS.map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Händelsetyp
              </label>
              <input
                type="text"
                value={simEventType}
                onChange={(e) => setSimEventType(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 font-mono text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Referens-ID
              </label>
              <input
                type="text"
                value={simRefId}
                onChange={(e) => setSimRefId(e.target.value)}
                className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 font-mono text-xs focus:border-[#134E4A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Felmeddelande
            </label>
            <textarea
              rows={3}
              value={simMessage}
              onChange={(e) => setSimMessage(e.target.value)}
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
