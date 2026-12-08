import type { ReactNode } from 'react'
import { Modal } from '../ui/Modal'
import { buttonClass } from './formStyles'

interface ConfirmDialogProps {
  open: boolean
  title: string
  /** What will happen, in plain words. */
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmation step for irreversible or destructive actions. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Avbryt',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onCancel()
      }}
      title={title}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={buttonClass('secondary')}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            autoFocus
            className={buttonClass(tone === 'danger' ? 'danger' : 'primary')}
          >
            {busy ? 'Vänta…' : confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-2 text-xs leading-relaxed text-[#374151]">
        {children}
      </div>
    </Modal>
  )
}
