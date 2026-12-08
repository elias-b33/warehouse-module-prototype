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
      <label htmlFor={id} className="block text-xs font-medium text-[#374151]">
        {label}
        {required && (
          <span className="text-[#B91C1C]" aria-hidden="true">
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
          className="mt-1 text-[11.5px] font-medium text-[#B91C1C]"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[11.5px] text-[#4B5563]">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
