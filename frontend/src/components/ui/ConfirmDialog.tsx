import { AlertTriangle, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Modal } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  /** What will happen, in plain words. */
  description: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** "danger" for destructive / irreversible actions (red confirm button). */
  tone?: 'default' | 'danger'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * A small, consistent "are you sure?" dialog. Use it before irreversible actions
 * (deleting, dispatching stock, signing a delivery) so nothing happens by accident.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Avbryt',
  tone = 'default',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const danger = tone === 'danger'
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="inline-flex h-9 items-center rounded-xs border border-line-strong bg-white px-3.5 text-xs font-medium text-ink-2 hover:bg-paper-3 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            data-autofocus
            className={`inline-flex h-9 items-center rounded-xs px-3.5 text-xs font-semibold text-white disabled:opacity-60 ${
              danger
                ? 'bg-danger hover:bg-danger-strong'
                : 'bg-brand hover:bg-brand-hover'
            }`}
          >
            {busy ? 'Arbetar…' : confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
            danger ? 'bg-danger-tint text-danger' : 'bg-ok-soft text-ok'
          }`}
          aria-hidden="true"
        >
          {danger ? (
            <AlertTriangle className="h-4 w-4" />
          ) : (
            <Info className="h-4 w-4" />
          )}
        </span>
        <div className="text-[13px] leading-relaxed text-ink-2">
          {description}
        </div>
      </div>
    </Modal>
  )
}
