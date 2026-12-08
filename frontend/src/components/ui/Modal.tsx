import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  size?: 'md' | 'lg' | 'xl' | '2xl'
  children: ReactNode
  footer?: ReactNode
  printableClassName?: string
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-5xl',
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
  footer,
  printableClassName = '',
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#111827]/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[90vh] w-full ${sizeClasses[size]} flex-col overflow-hidden rounded-[6px] border border-[#CFD5D2] bg-white shadow-lg ${printableClassName}`}
      >
        <div className="no-print flex items-start justify-between gap-4 border-b border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#111827]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng dialog"
            className="rounded-[4px] p-1 text-[#6B7280] transition-colors hover:bg-[#E5E8E5] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="no-print flex items-center justify-end gap-2 border-t border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
