import { PICKLIST_STATUS_LABELS } from '../../lib/format'
import type {
  PicklistStatus,
  TransportOrderDto,
  TransportStatus,
} from '../../types/api'

/** Picklists that may be planned on a transport (approved, stock reserved, not delivered). */
export const BOOKABLE_PICKLIST_STATUSES: PicklistStatus[] = [
  'Godkänd',
  'UnderPlock',
  'Packad',
  'Skickad',
]

/** Picklists whose goods are physically packed and may be loaded / delivered. */
export const LOADABLE_PICKLIST_STATUSES: PicklistStatus[] = [
  'Packad',
  'Skickad',
  'Levererad',
]

export type TransportAction =
  | { kind: 'status'; target: TransportStatus; label: string; confirm: string }
  | { kind: 'sign'; label: string }

export interface TransportStep {
  /** Plain-language description of where the transport is and what happens next. */
  hint: string
  /** The single next step (primary action), if the user can take it now. */
  primary: TransportAction | null
  /** Optional shortcut (e.g. sign directly when the driver skipped "start"). */
  secondary: TransportAction | null
  /** True when waiting on something outside the transport (e.g. packing). */
  blocked: boolean
}

const SIGN: TransportAction = { kind: 'sign', label: 'Kvittera leverans' }

export function getTransportStep(
  transport: TransportOrderDto,
  picklistStatus: PicklistStatus | undefined,
): TransportStep {
  const packed =
    picklistStatus === undefined ||
    LOADABLE_PICKLIST_STATUSES.includes(picklistStatus)

  switch (transport.status) {
    case 'Planerad':
      if (!packed) {
        return {
          hint: `Väntar på packning — plocklistan är ${PICKLIST_STATUS_LABELS[picklistStatus!].toLowerCase()}. Markera den som packad under Plocklistor först.`,
          primary: null,
          secondary: null,
          blocked: true,
        }
      }
      return {
        hint: 'Packat och klart. Nästa steg: lasta bilen.',
        primary: {
          kind: 'status',
          target: 'Lastad',
          label: 'Markera som lastad',
          confirm:
            'Bekräftar att allt gods på följesedeln är lastat på bilen. Transportören meddelas.',
        },
        secondary: null,
        blocked: false,
      }
    case 'Lastad':
      return {
        hint: 'Lastad. Nästa steg: starta transporten när bilen lämnar lagret.',
        primary: {
          kind: 'status',
          target: 'UnderTransport',
          label: 'Starta transport',
          confirm:
            'Markerar att bilen har lämnat lagret. Projektet kan följa leveransen.',
        },
        secondary: SIGN,
        blocked: false,
      }
    case 'UnderTransport':
      return {
        hint: 'På väg. Nästa steg: mottagaren kvitterar vid lossning.',
        primary: SIGN,
        secondary: null,
        blocked: false,
      }
    case 'Levererad':
    default:
      return {
        hint: transport.recipientSignature
          ? `Klar — kvitterad av ${transport.recipientSignature}`
          : 'Klar — leveransen är kvitterad',
        primary: null,
        secondary: null,
        blocked: false,
      }
  }
}

export const TRANSPORT_STEPS: { status: TransportStatus; label: string }[] = [
  { status: 'Planerad', label: 'Planerad' },
  { status: 'Lastad', label: 'Lastad' },
  { status: 'UnderTransport', label: 'På väg' },
  { status: 'Levererad', label: 'Levererad' },
]
