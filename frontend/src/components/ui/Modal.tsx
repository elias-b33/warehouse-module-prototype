import { X } from 'lucide-react'
import { useId, useRef, type ReactNode } from 'react'
import { useDialogBehavior } from './useDialogBehavior'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  children: ReactNode
  footer?: ReactNode
  printableClassName?: string
  /** Set to false for flows where an accidental backdrop click would lose work. */
  closeOnBackdrop?: boolean
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
  '2xl': 'sm:max-w-5xl',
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
  closeOnBackdrop = true,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()
  const subtitleId = useId()
  useDialogBehavior(open, onClose, dialogRef)

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#111827]/40 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
        className={`flex max-h-[92vh] w-full ${sizeClasses[size]} flex-col overflow-hidden rounded-t-[10px] border border-[#CFD5D2] bg-white shadow-lg outline-none sm:max-h-[90vh] sm:rounded-[6px] ${printableClassName}`}
      >
        <div className="no-print flex items-start justify-between gap-4 border-b border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3.5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-sm font-semibold text-[#111827]">
              {title}
            </h2>
            {subtitle && (
              <p id={subtitleId} className="mt-0.5 text-xs text-[#4B5563]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng"
            title="Stäng (Esc)"
            data-dialog-close
            className="-m-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-[#6B7280] transition-colors hover:bg-[#E5E8E5] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
