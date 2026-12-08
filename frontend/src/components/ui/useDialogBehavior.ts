import { useEffect, useRef, type RefObject } from 'react'

/**
 * Shared behaviour for every modal surface (Modal, Drawer, ConfirmDialog, palettes):
 *  - moves focus into the dialog when it opens and back to the trigger when it closes
 *  - keeps Tab / Shift+Tab inside the dialog
 *  - Escape closes only the top-most dialog (so a confirm inside a modal doesn't close both)
 *  - locks page scroll while any dialog is open
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const dialogStack: symbol[] = []
let scrollLockCount = 0
let previousBodyOverflow = ''

function lockScroll() {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  scrollLockCount += 1
}

function unlockScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1)
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow
  }
}

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((el) => el.offsetParent !== null || el === document.activeElement)
}

export function useDialogBehavior(
  open: boolean,
  onClose: () => void,
  containerRef: RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const id = Symbol('dialog')
    dialogStack.push(id)
    lockScroll()

    const previouslyFocused = document.activeElement as HTMLElement | null

    // Focus the element marked data-autofocus, else the first form field,
    // else the first focusable control, else the dialog itself.
    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current
      if (!container || container.contains(document.activeElement)) return
      const preferred =
        container.querySelector<HTMLElement>('[data-autofocus]') ??
        container.querySelector<HTMLElement>(
          'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])',
        ) ??
        getFocusable(container).find(
          (el) => !el.hasAttribute('data-dialog-close'),
        ) ??
        container
      preferred.focus({ preventScroll: true })
    }, 0)

    const handleKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== id) return
      const container = containerRef.current
      if (!container) return

      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab') return
      const focusable = getFocusable(container)
      if (focusable.length === 0) {
        event.preventDefault()
        container.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', handleKeyDown, true)
      const index = dialogStack.indexOf(id)
      if (index >= 0) dialogStack.splice(index, 1)
      unlockScroll()
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open, containerRef])
}
