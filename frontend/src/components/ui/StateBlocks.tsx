import { AlertCircle, Inbox, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

export function ErrorBanner({
  title = 'Kunde inte hämta data',
  message,
  onRetry,
}: {
  title?: string
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="rounded-xs border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
          <div>
            <p className="text-xs font-semibold">{title}</p>
            <p className="mt-0.5 text-xs text-danger-strong">{message}</p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-xs border border-danger-line bg-white px-2.5 py-1.5 text-xs font-medium text-danger-strong transition-colors hover:bg-danger-tint/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Försök igen
          </button>
        )}
      </div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xs border border-dashed border-line-strong bg-white px-6 py-10 text-center">
      <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xs bg-paper-3 text-ink-4">
        {icon ?? <Inbox className="h-4 w-4" />}
      </div>
      <h3 className="text-xs font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-ink-4">{description}</p>
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-24 rounded-xs border border-line bg-white" />
      <div className="rounded-xs border border-line bg-white p-5">
        <div className="h-3.5 w-44 rounded-xs bg-paper-3" />
        <div className="mt-4 space-y-2.5">
          <div className="h-9 rounded-xs bg-paper-3" />
          <div className="h-9 rounded-xs bg-paper-3" />
          <div className="h-9 rounded-xs bg-paper-3" />
          <div className="h-9 rounded-xs bg-paper-3" />
        </div>
      </div>
    </div>
  )
}
