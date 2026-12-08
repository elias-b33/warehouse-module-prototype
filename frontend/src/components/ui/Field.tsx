import type { ReactNode } from 'react'

interface FieldProps {
  id: string
  label: ReactNode
  required?: boolean
  /** Helper text shown under the input (plain explanation, example). */
  hint?: ReactNode
  error?: string | null
  className?: string
  children: ReactNode
}

/**
 * Label + input + hint/error wiring. The input must use `id` and should set
 * `aria-describedby={describedBy(id, hint, error)}` and `aria-invalid`.
 */
export function Field({
  id,
  label,
  required,
  hint,
  error,
  className,
  children,
}: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-medium text-ink-2">
        {label}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-xs font-medium text-danger"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
