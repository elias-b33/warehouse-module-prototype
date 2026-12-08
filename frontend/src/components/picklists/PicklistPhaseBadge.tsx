import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  CircleDot,
  OctagonAlert,
  Truck,
} from 'lucide-react'
import { TONE } from '../../lib/tones'
import type { PhaseTone, PicklistPhase } from './picklistWorkflow'

const toneStyles: Record<PhaseTone, string> = {
  neutral: TONE.neutral,
  attention: TONE.warn,
  danger: TONE.stop,
  ready: TONE.strong,
  progress: TONE.info,
  done: TONE.ok,
}

function ToneIcon({ phase }: { phase: PicklistPhase }) {
  const cls = 'h-3.5 w-3.5 shrink-0'
  switch (phase.tone) {
    case 'danger':
      return <OctagonAlert className={cls} aria-hidden="true" />
    case 'attention':
      return <AlertTriangle className={cls} aria-hidden="true" />
    case 'ready':
    case 'done':
      return <CheckCircle2 className={cls} aria-hidden="true" />
    case 'progress':
      return phase.key === 'shipped' ? (
        <Truck className={cls} aria-hidden="true" />
      ) : (
        <CircleDot className={cls} aria-hidden="true" />
      )
    default:
      return <Circle className={cls} aria-hidden="true" />
  }
}

/** The single status shown for a picklist (icon + text, never colour alone). */
export function PicklistPhaseBadge({
  phase,
  size = 'md',
}: {
  phase: PicklistPhase
  size?: 'sm' | 'md'
}) {
  return (
    <span
      title={phase.hint}
      className={`inline-flex shrink-0 items-center gap-1 rounded-xs border font-medium whitespace-nowrap ${
        size === 'sm' ? 'px-1.5 py-px text-xs' : 'px-2 py-0.5 text-xs'
      } ${toneStyles[phase.tone]}`}
    >
      <ToneIcon phase={phase} />
      {phase.label}
    </span>
  )
}
