import type {
  AccessoryRuleType,
  ArticleDto,
  EcoCertification,
  StockMovementType,
} from '../../types/api'

/** Plain-Swedish explanations for warehouse jargon (shown in tooltips/legends). */
export const STOCK_TERMS = {
  inStock: 'Fysiskt antal på hyllan i centrallagret just nu.',
  reserved:
    'Bokat för godkända plocklistor som ännu inte har lämnat lagret. Finns kvar på hyllan men är redan lovat till ett projekt.',
  available:
    'Det som går att lova till nya plocklistor: i lager minus reserverat.',
  reorderPoint:
    'Beställningspunkt. När ledigt saldo når den här nivån bör du beställa mer (artikeln markeras som "Beställ").',
  unitPrice: 'Pris per enhet (à-pris) som används i projektens ekonomi.',
} as const

export const ECO_CERT_DESCRIPTIONS: Record<EcoCertification, string> = {
  BASTA:
    'BASTA: materialet är granskat och fritt från särskilt farliga ämnen enligt byggbranschens BASTA-system.',
  'SundaHus A':
    'SundaHus A: bästa betyget i SundaHus miljödata — rekommenderat material.',
  'SundaHus B':
    'SundaHus B: accepterat i SundaHus miljödata, men det finns bättre alternativ.',
  'Ej krav': 'Ingen miljöbedömning krävs för den här artikeln.',
}

export const SDB_EXPLANATION =
  'SDB = säkerhetsdatablad. Produkten innehåller kemikalier och databladet ska finnas tillgängligt på arbetsplatsen.'

export const PPE_EXPLANATION =
  'PPE = personlig skyddsutrustning (t.ex. handskar eller andningsskydd) krävs vid hantering.'

export const ENV_CLASS_EXPLANATION =
  'Miljöklass: var materialet får användas — inomhus, utomhus eller i alla miljöer. Granskningen varnar om materialet inte passar projektet.'

export const MOVEMENT_DESCRIPTIONS: Record<StockMovementType, string> = {
  Inleverans: 'Varor som kommit in till lagret från leverantör.',
  Reservation:
    'Material bokat för en godkänd plocklista, eller en bokning som släpps när en rad inte plockades. Saldot på hyllan ändras inte, bara ledigt saldo.',
  Uttag:
    'Material som lämnat lagret till ett projekt. Saldot minskar med det som plockades och listans bokning släpps.',
  Retur: 'Överblivet material som kommit tillbaka från en arbetsplats.',
  Justering: 'Manuell rättning av saldot, t.ex. efter inventering.',
}

export const RULE_TYPE_DESCRIPTIONS: Record<AccessoryRuleType, string> = {
  ObligatorisktTillbehör:
    'Måste följa med. Saknas det blir det en kritisk avvikelse i granskningen.',
  RekommenderatTillbehör:
    'Bra att ha med. Granskningen föreslår artikeln men stoppar inte godkännandet.',
  Inkompatibel:
    'Får inte levereras tillsammans (t.ex. fel dimension). Granskningen varnar.',
  Skyddsutrustning:
    'Skyddsutrustning som krävs vid hantering. Saknas den blir det en kritisk avvikelse.',
}

/** Quantity a rule requires for a given source quantity (mirrors the backend formula). */
export function requiredAccessoryQuantity(
  sourceQuantity: number,
  ratio: number,
  minQuantity: number,
): number {
  return Math.max(minQuantity, Math.ceil(sourceQuantity * ratio))
}

/** "1 per 20 st" style wording for a ratio like 0.05 (accessories per source unit). */
export function describeRatio(ratio: number, unit = 'st'): string | null {
  if (!(ratio > 0)) return null
  const per = 1 / ratio
  if (ratio < 1 && Math.abs(per - Math.round(per)) < 0.01) {
    return `1 per ${Math.round(per)} ${unit}`
  }
  return `${String(Math.round(ratio * 1000) / 1000).replace('.', ',')} per ${unit}`
}

/** Suggested receive quantity: fill available stock up to twice the reorder point. */
export function suggestedRestockQuantity(article: ArticleDto): number | null {
  const target = article.minStockLevel * 2
  const missing = target - article.availableQuantity
  if (missing <= 0) return null
  return Math.ceil(missing)
}
