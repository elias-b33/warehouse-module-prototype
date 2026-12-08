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

export interface ToastInput {
  title: string
  description?: string
  variant?: ToastVariant
  durationMs?: number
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
    ({ title, description, variant = 'info', durationMs = 5000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setToasts((prev) => [...prev.slice(-4), { id, title, description, variant }])
      window.setTimeout(() => {
        dismiss(id)
      }, durationMs)
    },
    [dismiss],
  )

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      success: (title, description) =>
        notify({ title, description, variant: 'success' }),
      warning: (title, description) =>
        notify({ title, description, variant: 'warning', durationMs: 6500 }),
      error: (title, description) =>
        notify({ title, description, variant: 'error', durationMs: 7500 }),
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
        className="no-print pointer-events-none fixed right-5 bottom-5 z-50 flex w-full max-w-sm flex-col gap-2.5"
      >
        {toasts.map((toast) => {
          const styles =
            toast.variant === 'success'
              ? {
                  border: 'border-emerald-200 bg-white',
                  accent: 'bg-emerald-600',
                  icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />,
                }
              : toast.variant === 'warning'
                ? {
                    border: 'border-amber-200 bg-white',
                    accent: 'bg-amber-500',
                    icon: <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />,
                  }
                : toast.variant === 'error'
                  ? {
                      border: 'border-red-200 bg-white',
                      accent: 'bg-red-600',
                      icon: <XCircle className="h-5 w-5 shrink-0 text-red-600" />,
                    }
                  : {
                      border: 'border-blue-200 bg-white',
                      accent: 'bg-blue-600',
                      icon: <Info className="h-5 w-5 shrink-0 text-blue-600" />,
                    }

          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto relative overflow-hidden rounded-xl border ${styles.border} p-3.5 pl-4 shadow-lg ring-1 ring-slate-900/5 transition-all`}
            >
              <div
                className={`absolute inset-y-0 left-0 w-1 ${styles.accent}`}
              />
              <div className="flex items-start gap-3">
                {styles.icon}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {toast.title}
                  </p>
                  {toast.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Stäng notis"
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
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
