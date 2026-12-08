import { X } from 'lucide-react'
import { useId, useRef, type ReactNode } from 'react'
import { useDialogBehavior } from './useDialogBehavior'

interface DrawerProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  size?: 'md' | 'lg' | 'xl'
  children: ReactNode
  footer?: ReactNode
}

const widthClasses: Record<NonNullable<DrawerProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-xl',
  xl: 'max-w-2xl',
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
  footer,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()
  useDialogBehavior(open, onClose, panelRef)

  if (!open) return null

  return (
    <div
      className="no-print fixed inset-0 z-40 flex justify-end bg-[#111827]/35"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex h-full w-full ${widthClasses[size]} flex-col border-l border-[#CFD5D2] bg-white shadow-xl outline-none`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3.5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[15px] font-semibold text-[#111827]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#4B5563]">{subtitle}</p>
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

        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
