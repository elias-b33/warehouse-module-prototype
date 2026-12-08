/**
 * ByggKMA mark: a carpenter's square (vinkelhake) in safety yellow on an ink tile.
 * Same drawing as public/favicon.svg.
 */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={className}>
      <rect width="32" height="32" rx="2" fill="#1b1a17" />
      <path d="M8 6.5v17.5h17.5" fill="none" stroke="#f2c400" strokeWidth="4.5" strokeLinecap="square" />
      <path d="M12.5 24v-3M17 24v-3M21.5 24v-3" stroke="#1b1a17" strokeWidth="1.5" />
    </svg>
  )
}
