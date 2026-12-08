import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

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
      className="no-print fixed inset-0 z-40 flex justify-end bg-[#111827]/35"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex h-full w-full ${widthClasses[size]} flex-col border-l border-[#CFD5D2] bg-white shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-[#111827]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#6B7280]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng sidopanel"
            className="rounded-[4px] p-1 text-[#6B7280] transition-colors hover:bg-[#E5E8E5] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[#D9DDD9] bg-[#F7F8F7] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
