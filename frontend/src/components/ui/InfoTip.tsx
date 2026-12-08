import { CircleHelp } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

interface InfoTipProps {
  /** Short accessible label, e.g. "Vad betyder SDB?" */
  label: string
  children: ReactNode
  /** Which side of the icon the bubble opens toward. */
  align?: 'left' | 'right' | 'center'
  className?: string
}

/**
 * A small "?" button that shows a short explanation on hover, focus or tap.
 * Works with keyboard (Tab to focus, Esc to close) and on touch screens.
 */
export function InfoTip({
  label,
  children,
  align = 'center',
  className = '',
}: InfoTipProps) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const tipId = useId()
  const wrapperRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    if (!pinned) return
    const handlePointer = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setPinned(false)
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointer)
    return () => document.removeEventListener('pointerdown', handlePointer)
  }, [pinned])

  const visible = open || pinned
  const position =
    align === 'left'
      ? 'right-0'
      : align === 'right'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2'

  return (
    <span
      ref={wrapperRef}
      className={`relative inline-flex align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={visible ? tipId : undefined}
        aria-expanded={visible}
        onClick={(e) => {
          e.stopPropagation()
          setPinned((p) => !p)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && visible) {
            e.stopPropagation()
            setOpen(false)
            setPinned(false)
          }
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#6B7280] transition-colors hover:text-[#134E4A]"
      >
        <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {visible && (
        <span
          id={tipId}
          role="tooltip"
          className={`absolute top-full z-50 mt-1.5 w-64 max-w-[80vw] rounded-[6px] border border-[#CFD5D2] bg-white px-3 py-2 text-left text-[12px] leading-relaxed font-normal tracking-normal whitespace-normal normal-case text-[#374151] shadow-lg ${position}`}
        >
          {children}
        </span>
      )}
    </span>
  )
}
