import { HelpCircle } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

interface HelpTipProps {
  /** Short name of what is explained, used for the accessible label. */
  label: string
  /** The explanation in plain Swedish. */
  children: ReactNode
  /**
   * Optional visible trigger (e.g. an abbreviation like "SDB"). When omitted a
   * small question-mark icon is rendered.
   */
  trigger?: ReactNode
  triggerClassName?: string
}

interface Position {
  top: number
  left: number
  placeAbove: boolean
}

const TOOLTIP_WIDTH = 256

/**
 * Accessible explanation bubble for domain jargon. Opens on hover, keyboard
 * focus and tap; closes on Escape, blur or tapping elsewhere. Rendered in a
 * portal so it is never clipped by scrolling tables.
 */
export function HelpTip({
  label,
  children,
  trigger,
  triggerClassName,
}: HelpTipProps) {
  const id = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<Position | null>(null)

  const show = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    const margin = 8
    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2),
      window.innerWidth - TOOLTIP_WIDTH - margin,
    )
    const placeAbove = rect.bottom + 140 > window.innerHeight
    setPosition({
      top: placeAbove ? rect.top - 6 : rect.bottom + 6,
      left,
      placeAbove,
    })
  }, [])

  const hide = useCallback(() => setPosition(null), [])

  useEffect(() => {
    if (!position) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide()
    }
    const onScroll = () => hide()
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [position, hide])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={trigger ? undefined : `Förklaring: ${label}`}
        aria-describedby={position ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.stopPropagation()
          if (position) hide()
          else show()
        }}
        className={
          triggerClassName ??
          (trigger
            ? 'cursor-help rounded-[3px] underline decoration-[#9CA3AF] decoration-dotted underline-offset-2 focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none'
            : 'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full align-middle text-[#6B7280] hover:text-[#134E4A] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none')
        }
      >
        {trigger ?? <HelpCircle aria-hidden="true" className="h-3.5 w-3.5" />}
      </button>
      {position &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: TOOLTIP_WIDTH,
              transform: position.placeAbove ? 'translateY(-100%)' : undefined,
            }}
            className="pointer-events-none z-[60] rounded-[5px] border border-[#1F2937] bg-[#1F2937] px-3 py-2 text-left text-[11.5px] leading-snug font-normal tracking-normal text-white normal-case shadow-lg"
          >
            <span className="mb-0.5 block font-semibold">{label}</span>
            {children}
          </div>,
          document.body,
        )}
    </>
  )
}
