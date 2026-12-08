import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Modal } from '../ui/Modal'
import { btnDanger, btnPrimary, btnSecondary } from './picklistStyles'

interface ConfirmActionModalProps {
  open: boolean
  title: string
  subtitle?: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
  busy?: boolean
  confirmDisabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmation for irreversible or discouraged steps (dispatch, delivery, approve without review…). */
export function ConfirmActionModal({
  open,
  title,
  subtitle,
  children,
  confirmLabel,
  cancelLabel = 'Avbryt',
  tone = 'primary',
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title={title}
      subtitle={subtitle}
      size="md"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={btnSecondary}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={tone === 'danger' ? btnDanger : btnPrimary}
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-xs leading-relaxed text-[#374151]">
        {children}
      </div>
    </Modal>
  )
}
