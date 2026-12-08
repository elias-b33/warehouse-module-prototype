import { api } from '../../lib/api'
import { getErrorMessage } from '../../lib/format'
import type { IntegrationSyncLogDto } from '../../types/api'
import type { useToast } from '../ui/ToastProvider'
import { SYSTEM_INFO, describeLog, explainError } from './integrationTerms'

type Toast = ReturnType<typeof useToast>

/**
 * Re-sends a failed integration job and tells the user what actually happened
 * (the API answers 200 even when the new attempt fails).
 * Returns the updated log, or null if the request itself failed.
 */
export async function retryWithFeedback(
  log: IntegrationSyncLogDto,
  toast: Toast,
): Promise<IntegrationSyncLogDto | null> {
  const system = SYSTEM_INFO[log.systemName]?.title ?? log.systemName
  try {
    const updated = await api.retryIntegrationLog(log.id)
    if (updated.status === 'Synkad') {
      toast.success(`Skickat till ${system}`, `${describeLog(updated)} är nu överförd.`)
    } else if (updated.status === 'Köad') {
      toast.info(`Väntar på ${system}`, `${describeLog(updated)} ligger i kö och skickas automatiskt.`)
    } else {
      const why = explainError(updated.responseMessage)
      toast.error(
        `Försöket misslyckades igen (försök ${updated.attempts})`,
        `${describeLog(updated)}: ${why.summary} ${why.action}`,
      )
    }
    return updated
  } catch (error) {
    toast.error(`Kunde inte skicka till ${system}`, getErrorMessage(error))
    return null
  }
}
