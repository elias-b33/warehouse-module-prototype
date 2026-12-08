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
    <div className="rounded-[6px] border border-[#E5B8B8] bg-[#FEF2F2] px-4 py-3 text-[#7F1D1D]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
          <div>
            <p className="text-xs font-semibold">{title}</p>
            <p className="mt-0.5 text-xs text-[#991B1B]">{message}</p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E5B8B8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#991B1B] transition-colors hover:bg-[#FEE2E2]/50"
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
    <div className="flex flex-col items-center justify-center rounded-[6px] border border-dashed border-[#CFD5D2] bg-white px-6 py-10 text-center">
      <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-[5px] bg-[#F3F4F2] text-[#6B7280]">
        {icon ?? <Inbox className="h-4 w-4" />}
      </div>
      <h3 className="text-xs font-semibold text-[#111827]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#6B7280]">{description}</p>
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-24 rounded-[6px] border border-[#D9DDD9] bg-white" />
      <div className="rounded-[6px] border border-[#D9DDD9] bg-white p-5">
        <div className="h-3.5 w-44 rounded bg-[#E5E8E5]" />
        <div className="mt-4 space-y-2.5">
          <div className="h-9 rounded bg-[#F3F4F2]" />
          <div className="h-9 rounded bg-[#F3F4F2]" />
          <div className="h-9 rounded bg-[#F3F4F2]" />
          <div className="h-9 rounded bg-[#F3F4F2]" />
        </div>
      </div>
    </div>
  )
}
