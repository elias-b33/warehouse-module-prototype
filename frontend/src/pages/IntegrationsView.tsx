import { useState } from 'react'
import { AiConfigDrawer } from '../components/integrations/AiConfigDrawer'
import { AiEnginePanel } from '../components/integrations/AiEnginePanel'
import { DemoToolsSection } from '../components/integrations/DemoToolsSection'
import { IntegrationLog } from '../components/integrations/IntegrationLog'
import { LogDetailsDrawer } from '../components/integrations/LogDetailsDrawer'
import { SystemCards } from '../components/integrations/SystemCards'
import { retryWithFeedback } from '../components/integrations/retryLog'
import { ErrorBanner, PageSkeleton } from '../components/ui/StateBlocks'
import { useToast } from '../components/ui/ToastProvider'
import { api } from '../lib/api'
import { getErrorMessage } from '../lib/format'
import { useAsyncData } from '../lib/useAsyncData'
import type {
  AiConfigResponseDto,
  AiConnectionTestResultDto,
  IntegrationStatusResponseDto,
  IntegrationSyncLogDto,
  IntegrationSyncStatus,
  IntegrationSystemName,
} from '../types/api'

interface IntegrationsViewProps {
  refreshSignal: number
  onDataMutated: () => void
}

interface OverviewData {
  status: IntegrationStatusResponseDto
  aiConfig: AiConfigResponseDto | null
}

const LOG_TAKE = 100

export function IntegrationsView({ refreshSignal, onDataMutated }: IntegrationsViewProps) {
  const toast = useToast()
  const [version, setVersion] = useState(0)
  const [systemFilter, setSystemFilter] = useState<IntegrationSystemName | ''>('')
  const [statusFilter, setStatusFilter] = useState<IntegrationSyncStatus | ''>('')
  const [detailsId, setDetailsId] = useState<number | null>(null)
  const [extraLog, setExtraLog] = useState<IntegrationSyncLogDto | null>(null)
  const [retryingId, setRetryingId] = useState<number | null>(null)
  const [showAiDrawer, setShowAiDrawer] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<AiConnectionTestResultDto | null>(null)

  const overview = useAsyncData<OverviewData>(
    async () => {
      const [status, aiConfig] = await Promise.all([
        api.getIntegrationsStatus(),
        api.getAiConfig().catch(() => null),
      ])
      return { status, aiConfig }
    },
    'overview',
    refreshSignal + version,
  )

  const logsQuery = useAsyncData<IntegrationSyncLogDto[]>(
    () =>
      api.getIntegrationLogs({
        systemName: systemFilter || undefined,
        status: statusFilter || undefined,
        take: LOG_TAKE,
      }),
    `${systemFilter}|${statusFilter}`,
    refreshSignal + version,
  )
  const logs = logsQuery.data ?? []
  // Details follow the freshest copy of the log (e.g. after a retry).
  const listedLog = detailsId === null ? undefined : logs.find((l) => l.id === detailsId)
  const detailsLog =
    extraLog && extraLog.id === detailsId && (!listedLog || extraLog.attempts >= listedLog.attempts)
      ? extraLog
      : (listedLog ?? null)

  const refreshAll = () => {
    setVersion((v) => v + 1)
    onDataMutated()
  }

  const handleRetry = async (log: IntegrationSyncLogDto) => {
    setRetryingId(log.id)
    const updated = await retryWithFeedback(log, toast)
    setRetryingId(null)
    if (updated) {
      setExtraLog(updated)
      refreshAll()
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      setTestResult(await api.testAiConfig())
    } catch (error) {
      toast.error('Anslutningen kunde inte testas', getErrorMessage(error))
    } finally {
      setTesting(false)
    }
  }

  const showFailures = (system: IntegrationSystemName) => {
    setSystemFilter(system)
    setStatusFilter('Misslyckad')
    document.getElementById('integration-log')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (!overview.data && overview.loading) return <PageSkeleton />
  if (!overview.data && overview.error) {
    return (
      <ErrorBanner title="Integrationerna kunde inte hämtas" message={overview.error} onRetry={overview.reload} />
    )
  }
  if (!overview.data) return null

  const { status, aiConfig } = overview.data
  const totalFailed = status.providers.reduce((s, p) => s + p.failedCount, 0)

  return (
    <div className="space-y-5">
      {overview.error && (
        <ErrorBanner title="Integrationerna kunde inte uppdateras" message={overview.error} onRetry={overview.reload} />
      )}
      {logsQuery.error && (
        <ErrorBanner title="Överföringarna kunde inte hämtas" message={logsQuery.error} onRetry={logsQuery.reload} />
      )}

      <p
        role="status"
        className={`rounded-[6px] border px-4 py-3 text-xs ${
          totalFailed > 0
            ? 'border-[#E5B8B8] bg-[#FEF2F2] text-[#7F1D1D]'
            : 'border-[#B6D9CE] bg-[#E6F4EE]/60 text-[#0F3F3C]'
        }`}
      >
        <strong className="font-semibold">
          {totalFailed > 0
            ? `${totalFailed} överföring${totalFailed === 1 ? '' : 'ar'} behöver skickas igen.`
            : 'Alla kopplingar fungerar.'}
        </strong>{' '}
        {totalFailed > 0
          ? 'Se ”Visa fel” på systemet nedan och välj ”Försök igen”. Övrigt arbete i ByggKMA påverkas inte.'
          : 'ByggKMA skickar automatiskt uppgifter till ekonomi, KMA, transportör och AI-granskning.'}
      </p>

      <SystemCards providers={status.providers} onShowFailures={showFailures} />

      <AiEnginePanel
        engine={status.aiEngine}
        config={aiConfig}
        testing={testing}
        testResult={testResult}
        onTest={() => void handleTest()}
        onConfigure={() => setShowAiDrawer(true)}
      />

      <IntegrationLog
        logs={logs}
        loading={logsQuery.loading}
        systemFilter={systemFilter}
        statusFilter={statusFilter}
        onSystemFilter={setSystemFilter}
        onStatusFilter={setStatusFilter}
        retryingId={retryingId}
        onRetry={(log) => void handleRetry(log)}
        onDetails={(log) => {
          setExtraLog(log)
          setDetailsId(log.id)
        }}
        take={LOG_TAKE}
      />

      <DemoToolsSection
        onCreated={(log) => {
          setExtraLog(log)
          refreshAll()
        }}
      />

      {detailsLog && (
        <LogDetailsDrawer
          log={detailsLog}
          retrying={retryingId === detailsLog.id}
          onRetry={() => void handleRetry(detailsLog)}
          onClose={() => setDetailsId(null)}
        />
      )}

      {showAiDrawer && aiConfig && (
        <AiConfigDrawer
          config={aiConfig}
          onClose={() => setShowAiDrawer(false)}
          onSaved={() => {
            setTestResult(null)
            refreshAll()
          }}
        />
      )}
    </div>
  )
}
