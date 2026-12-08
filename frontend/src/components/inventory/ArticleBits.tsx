import { AlertTriangle } from 'lucide-react'
import { ARTICLE_ENV_CLASS_LABELS, formatNumber } from '../../lib/format'
import type { ArticleDto } from '../../types/api'
import { HelpTip } from '../common/HelpTip'
import {
  ECO_CERT_DESCRIPTIONS,
  ENV_CLASS_EXPLANATION,
  PPE_EXPLANATION,
  SDB_EXPLANATION,
} from './inventoryTerms'

const chip =
  'inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap'

/** Environment, eco certification and SDB/PPE markings — each with a plain explanation. */
export function ArticleTags({ article }: { article: ArticleDto }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <HelpTip
        label={`Miljöklass: ${ARTICLE_ENV_CLASS_LABELS[article.environmentClass]}`}
        trigger={ARTICLE_ENV_CLASS_LABELS[article.environmentClass]}
        triggerClassName={`${chip} cursor-help border-[#D9DDD9] bg-white text-[#374151] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none`}
      >
        {ENV_CLASS_EXPLANATION}
      </HelpTip>
      {article.ecoCertification !== 'Ej krav' && (
        <HelpTip
          label={article.ecoCertification}
          trigger={article.ecoCertification}
          triggerClassName={`${chip} cursor-help border-[#B6D9CE] bg-[#E6F4EE] text-[#134E4A] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none`}
        >
          {ECO_CERT_DESCRIPTIONS[article.ecoCertification]}
        </HelpTip>
      )}
      {article.requiresSafetyDataSheet && (
        <HelpTip
          label="SDB — säkerhetsdatablad"
          trigger={
            <>
              SDB
              {article.safetyDataSheetCode ? (
                <span className="sr-only"> {article.safetyDataSheetCode}</span>
              ) : null}
            </>
          }
          triggerClassName={`${chip} relative cursor-help border-[#D9DDD9] bg-[#F3F4F2] text-[#1F2937] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none`}
        >
          {SDB_EXPLANATION}
          {article.safetyDataSheetCode
            ? ` Dokument: ${article.safetyDataSheetCode}.`
            : ''}
        </HelpTip>
      )}
      {article.requiresPpe && (
        <HelpTip
          label="PPE — skyddsutrustning"
          trigger="PPE"
          triggerClassName={`${chip} cursor-help border-[#F2D9A6] bg-[#FEF3C7] text-[#92400E] focus-visible:ring-2 focus-visible:ring-[#134E4A]/40 focus-visible:outline-none`}
        >
          {PPE_EXPLANATION}
          {article.recommendedPpeSku
            ? ` Rekommenderad: ${article.recommendedPpeSku}.`
            : ''}
        </HelpTip>
      )}
    </div>
  )
}

/**
 * Available stock vs. reorder point. The bar spans 0 → 2× reorder point with a
 * tick at the reorder point; low stock is also stated in text.
 */
export function StockLevel({
  article,
  compact = false,
}: {
  article: ArticleDto
  compact?: boolean
}) {
  const scaleMax = Math.max(article.minStockLevel * 2, 1)
  const fillPct = Math.min(
    100,
    Math.max(0, (article.availableQuantity / scaleMax) * 100),
  )
  const low = article.isLowStock && article.isActive

  return (
    <div className={compact ? '' : 'ml-auto w-24'}>
      <p
        className={`font-semibold tabular-nums ${low ? 'text-[#B91C1C]' : 'text-[#111827]'}`}
      >
        {formatNumber(article.availableQuantity)} {article.unit}
      </p>
      {article.minStockLevel > 0 && (
        <div
          className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7E5]"
          aria-hidden="true"
          title={`Ledigt ${formatNumber(article.availableQuantity)} ${article.unit} · beställ vid ${formatNumber(article.minStockLevel)} ${article.unit}`}
        >
          <div
            className={`h-full rounded-full ${low ? 'bg-[#B91C1C]' : 'bg-[#134E4A]'}`}
            style={{ width: `${fillPct}%` }}
          />
          <div className="absolute inset-y-0 left-1/2 w-px bg-[#6B7280]" />
        </div>
      )}
      {low && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap text-[#B91C1C]">
          <AlertTriangle aria-hidden="true" className="h-3 w-3" />
          Beställ
        </p>
      )}
    </div>
  )
}

export function InactiveBadge() {
  return (
    <span className="inline-flex items-center rounded-[4px] border border-[#CFD5D2] bg-[#F3F4F2] px-1.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
      Inaktiv
    </span>
  )
}
