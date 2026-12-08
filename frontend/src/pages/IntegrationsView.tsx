import {
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Plug,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useState } from 'react'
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
  formatJsonPretty,
  getErrorMessage,
} from '../lib/format'
import type {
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

  // Expanded payload rows & copy feedback
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [copiedLogId, setCopiedLogId] = useState<number | null>(null)

  // Mutations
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
      const [st, lg] = await Promise.all([
        api.getIntegrationsStatus(),
        api.getIntegrationLogs({
          systemName: systemFilter || undefined,
          status: statusFilter || undefined,
          take: 100,
        }),
      ])
      setStatusData(st)
      setLogs(lg)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [systemFilter, statusFilter])

  useEffect(() => {
    void loadData()
  }, [loadData, refreshSignal])

  const handleQuickSimulateFailure = async (systemName: IntegrationSystemName) => {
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
        `Outbox-post #${created.id} skapad med status Misslyckad. Klicka "Försök igen (Retry)" nedan för att återställa.`,
      )
      setExpandedId(created.id)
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
      setExpandedId(created.id)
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
        `Återförsök lyckades för ${updated.systemName}`,
        `${updated.eventType} (${updated.referenceId}) synkad efter försök #${updated.attempts}.`,
      )
      await loadData()
      onDataMutated()
    } catch (err) {
      toast.error('Återförsök misslyckades', getErrorMessage(err))
    } finally {
      setRetryingId(null)
    }
  }

  const handleCopyJson = async (log: IntegrationSyncLogDto) => {
    try {
      await navigator.clipboard.writeText(formatJsonPretty(log.payloadJson))
      setCopiedLogId(log.id)
      window.setTimeout(() => setCopiedLogId(null), 1800)
    } catch {
      toast.info('Kopiera JSON', 'Markera texten i rutan för att kopiera.')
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

  return (
    <div className="space-y-6">
      {error && (
        <ErrorBanner
          title="Kunde inte uppdatera integrationsdata"
          message={error}
          onRetry={() => void loadData()}
        />
      )}

      {/* AI Engine Architecture Status Banner */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/30">
                {aiEngine.isLiveLlmConfigured ? (
                  <Bot className="h-3.5 w-3.5" />
                ) : (
                  <Cpu className="h-3.5 w-3.5" />
                )}
                AI-motor: {aiEngine.activeMode}
              </span>
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 ring-1 ring-slate-700">
                {aiEngine.model}
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-400/25 tabular-nums">
                {aiEngine.deterministicRulesCount} aktiva domänregler
              </span>
            </div>
            <h2 className="text-base font-bold text-white">
              {aiEngine.provider}
            </h2>
            <p className="max-w-3xl text-xs leading-relaxed text-slate-300">
              {aiEngine.description}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSimModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700"
            >
              <Zap className="h-4 w-4" />
              Simulera driftstörning
            </button>
          </div>
        </div>
      </section>

      {/* Provider Health Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {providers.map((provider) => (
          <div
            key={provider.systemName}
            className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-2xs ${
              provider.failedCount > 0 || provider.status === 'Störning'
                ? 'border-red-200 ring-1 ring-red-100'
                : 'border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    {provider.systemName === 'AI-tjänst' ? (
                      <Sparkles className="h-4 w-4 text-amber-600" />
                    ) : (
                      <Plug className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {provider.systemName}
                    </h3>
                    <p className="text-[11px] font-medium text-slate-500">
                      {provider.mode}
                    </p>
                  </div>
                </div>
                <IntegrationHealthBadge status={provider.status} />
              </div>

              <p
                className="mt-3 truncate rounded-md bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-600 ring-1 ring-slate-200/70"
                title={provider.endpointHint}
              >
                {provider.endpointHint}
              </p>

              <div className="mt-3.5 grid grid-cols-3 gap-2 text-center tabular-nums">
                <div className="rounded-lg bg-emerald-50/70 py-2">
                  <p className="text-base font-bold text-emerald-700">
                    {provider.totalSynced}
                  </p>
                  <p className="text-[10px] font-medium text-emerald-900">
                    Synkade
                  </p>
                </div>
                <div className="rounded-lg bg-amber-50/70 py-2">
                  <p className="text-base font-bold text-amber-700">
                    {provider.queuedCount}
                  </p>
                  <p className="text-[10px] font-medium text-amber-900">
                    Köade
                  </p>
                </div>
                <div className="rounded-lg bg-red-50/70 py-2">
                  <p className="text-base font-bold text-red-700">
                    {provider.failedCount}
                  </p>
                  <p className="text-[10px] font-medium text-red-900">Fel</p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="text-[11px] text-slate-500">
                Senast: {formatDateTime(provider.lastSyncAt)}
              </span>
              <button
                type="button"
                disabled={simulatingSystem === provider.systemName}
                onClick={() =>
                  void handleQuickSimulateFailure(provider.systemName)
                }
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
              >
                <ShieldAlert className="h-3 w-3" />
                Simulera fel
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* Outbox & Sync Logs Table with Expandable JSON Viewer + Retry */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Outbox &amp; Integrationslogg ({logs.length})
            </h3>
            <p className="text-xs text-slate-500">
              Klicka på en rad för att inspektera exakt JSON-payload och köra om
              misslyckade händelser
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={systemFilter}
              onChange={(e) =>
                setSystemFilter(e.target.value as IntegrationSystemName | '')
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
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
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Alla statusar</option>
              <option value="Synkad">Synkad</option>
              <option value="Köad">Köad</option>
              <option value="Misslyckad">Misslyckad</option>
            </select>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Plug className="h-5 w-5" />}
              title="Inga synkloggar matchar filtret"
              description="Skicka en plocklista, synka projektbudget eller simulera en driftstörning för att se Outbox-flödet."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="w-8 px-3 py-3" />
                  <th className="px-4 py-3">System</th>
                  <th className="px-4 py-3">Händelse &amp; Referens</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Försök</th>
                  <th className="px-4 py-3">Svar / Felmeddelande</th>
                  <th className="px-4 py-3">Senaste försök</th>
                  <th className="px-4 py-3 text-right">Åtgärd</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const isExpanded = expandedId === log.id
                  const canRetry =
                    log.status === 'Misslyckad' || log.status === 'Köad'

                  return (
                    <Fragment key={log.id}>
                      <tr
                        onClick={() =>
                          setExpandedId(isExpanded ? null : log.id)
                        }
                        className={`cursor-pointer transition-colors ${
                          log.status === 'Misslyckad'
                            ? 'bg-red-50/35 hover:bg-red-50/60'
                            : 'hover:bg-slate-50/90'
                        }`}
                      >
                        <td className="px-3 py-3 text-slate-400">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-slate-700" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {log.systemName}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-medium text-slate-800">
                              {log.eventType}
                            </span>
                            <CodeBadge>{log.referenceId}</CodeBadge>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <IntegrationSyncStatusBadge status={log.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-700">
                          {log.attempts}
                        </td>
                        <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                          {log.responseMessage ?? '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-500 tabular-nums">
                          {formatDateTime(log.lastAttemptAt ?? log.createdAt)}
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canRetry ? (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => void handleRetryLog(log)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-2xs hover:bg-amber-700 disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                  retryingId === log.id ? 'animate-spin' : ''
                                }`}
                              />
                              Försök igen (Retry)
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : log.id)
                              }
                              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                            >
                              {isExpanded ? 'Dölj JSON' : 'Visa JSON'}
                            </button>
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-950 text-slate-100">
                          <td colSpan={8} className="px-6 py-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-mono font-semibold text-amber-300">
                                  Outbox Payload #{log.id}
                                </span>
                                <span className="text-slate-400">
                                  Skapad: {formatDateTime(log.createdAt)}
                                </span>
                                {log.responseMessage && (
                                  <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">
                                    Svar: {log.responseMessage}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyJson(log)}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
                              >
                                {copiedLogId === log.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-400" />
                                    Kopierad
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Kopiera JSON
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-emerald-300 ring-1 ring-slate-800">
                              {formatJsonPretty(log.payloadJson)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Custom Simulate Failure Modal */}
      <Modal
        open={showSimModal}
        onClose={() => setShowSimModal(false)}
        title="Simulera driftstörning (Outbox-felhantering)"
        subtitle="Skapar ett misslyckat Outbox-jobb så att felisolering och återförsök (Retry) kan verifieras"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowSimModal(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Avbryt
            </button>
            <button
              type="submit"
              form="simulate-failure-form"
              disabled={simulatingSystem !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <AlertTriangle className="h-4 w-4" />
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
            <label className="block text-xs font-semibold text-slate-700">
              Externt system
            </label>
            <select
              value={simSystem}
              onChange={(e) =>
                setSimSystem(e.target.value as IntegrationSystemName)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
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
              <label className="block text-xs font-semibold text-slate-700">
                Händelsetyp
              </label>
              <input
                type="text"
                value={simEventType}
                onChange={(e) => setSimEventType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Referens-ID
              </label>
              <input
                type="text"
                value={simRefId}
                onChange={(e) => setSimRefId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Felmeddelande
            </label>
            <textarea
              rows={3}
              value={simMessage}
              onChange={(e) => setSimMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
