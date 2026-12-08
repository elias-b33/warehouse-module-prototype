import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type ToastVariant = 'success' | 'warning' | 'error' | 'info'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastInput {
  title: string
  description?: string
  variant?: ToastVariant
  durationMs?: number
  /** Optional follow-up such as "Ångra" or "Visa". */
  action?: ToastAction
}

interface ToastItem extends ToastInput {
  id: string
  variant: ToastVariant
}

interface ToastContextValue {
  notify: (input: ToastInput) => void
  success: (title: string, description?: string) => void
  warning: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  info: (title: string, description?: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const notify = useCallback(
    ({
      title,
      description,
      variant = 'info',
      durationMs = 5000,
      action,
    }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      // Give people time to read and act: longer for toasts with an action.
      const effectiveDuration = action ? Math.max(durationMs, 8000) : durationMs
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, title, description, variant, action },
      ])
      window.setTimeout(() => {
        dismiss(id)
      }, effectiveDuration)
    },
    [dismiss],
  )

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      success: (title, description) =>
        notify({ title, description, variant: 'success' }),
      warning: (title, description) =>
        notify({ title, description, variant: 'warning', durationMs: 6000 }),
      error: (title, description) =>
        notify({ title, description, variant: 'error', durationMs: 7000 }),
      info: (title, description) =>
        notify({ title, description, variant: 'info' }),
    }),
    [notify],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col gap-2 sm:right-auto sm:w-full sm:max-w-sm lg:left-[244px]"
      >
        {toasts.map((toast) => {
          const config =
            toast.variant === 'success'
              ? {
                  bar: 'bg-[#134E4A]',
                  icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-[#134E4A]" />,
                }
              : toast.variant === 'warning'
                ? {
                    bar: 'bg-[#B45309]',
                    icon: <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" />,
                  }
                : toast.variant === 'error'
                  ? {
                      bar: 'bg-[#B91C1C]',
                      icon: <XCircle className="h-4 w-4 shrink-0 text-[#B91C1C]" />,
                    }
                  : {
                      bar: 'bg-[#374151]',
                      icon: <Info className="h-4 w-4 shrink-0 text-[#374151]" />,
                    }

          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto relative overflow-hidden rounded-[6px] border border-[#CFD5D2] bg-white px-3.5 py-3 pl-4 shadow-md"
            >
              <div className={`absolute inset-y-0 left-0 w-[3px] ${config.bar}`} />
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5">{config.icon}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#111827]">
                    {toast.title}
                  </p>
                  {toast.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-[#4B5563]">
                      {toast.description}
                    </p>
                  )}
                  {toast.action && (
                    <button
                      type="button"
                      onClick={() => {
                        toast.action?.onClick()
                        dismiss(toast.id)
                      }}
                      className="mt-2 inline-flex h-7 items-center rounded-[4px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-semibold text-[#134E4A] hover:bg-[#F3F4F2]"
                    >
                      {toast.action.label}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Stäng notis"
                  className="-m-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#6B7280] transition-colors hover:bg-[#F3F4F2] hover:text-[#374151]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}
