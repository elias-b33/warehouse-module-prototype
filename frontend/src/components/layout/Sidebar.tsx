import {
  BarChart3,
  ClipboardCheck,
  FileCheck2,
  LayoutDashboard,
  Package,
  Plug,
  Truck,
  X,
} from 'lucide-react'
import { useRef, type ComponentType } from 'react'
import { OPERATOR_PROFILES, pluralizeSv, type OperatorProfile } from '../../lib/format'
import type { AppPage, SidebarBadges } from '../../types/navigation'
import { useDialogBehavior } from '../ui/useDialogBehavior'

interface NavBadge {
  count: number
  /** Spelled-out meaning, used for tooltip and screen readers. */
  description: string
  tone: 'critical' | 'warning' | 'neutral'
}

interface NavItemConfig {
  id: AppPage
  label: string
  /** One-line explanation of what the page is for. */
  hint: string
  icon: ComponentType<{ className?: string }>
  badge?: NavBadge
}

interface SidebarProps {
  activePage: AppPage
  onSelectPage: (page: AppPage) => void
  badges: SidebarBadges
  operator: OperatorProfile
  onChangeOperator: (profile: OperatorProfile) => void
  apiHealthy: boolean | null
  mobileOpen: boolean
  onCloseMobile: () => void
}

const BADGE_TONE: Record<NavBadge['tone'], string> = {
  critical: 'bg-[#FEE2E2] text-[#991B1B]',
  warning: 'bg-[#FEF3C7] text-[#92400E]',
  neutral: 'bg-[#E5E8E5] text-[#374151]',
}

export function Sidebar({
  activePage,
  onSelectPage,
  badges,
  operator,
  onChangeOperator,
  apiHealthy,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const mobilePanelRef = useRef<HTMLDivElement | null>(null)
  useDialogBehavior(mobileOpen, onCloseMobile, mobilePanelRef)

  const picklistBadge: NavBadge | undefined =
    badges.openCriticalFindings > 0
      ? {
          count: badges.openCriticalFindings,
          tone: 'critical',
          description: `${pluralizeSv(badges.openCriticalFindings, 'kritisk avvikelse', 'kritiska avvikelser')} att åtgärda`,
        }
      : badges.openPicklists > 0
        ? {
            count: badges.openPicklists,
            tone: 'neutral',
            description: `${pluralizeSv(badges.openPicklists, 'pågående plocklista', 'pågående plocklistor')}`,
          }
        : undefined

  const sections: { title: string; items: NavItemConfig[] }[] = [
    {
      title: 'Projekt',
      items: [
        {
          id: 'dashboard',
          label: 'Översikt',
          hint: 'Det viktigaste just nu och vad som behöver göras',
          icon: LayoutDashboard,
        },
        {
          id: 'projects',
          label: 'Projekt & KMA',
          hint: 'Byggprojekt, KMA-kontroller och säkerhetskrav',
          icon: ClipboardCheck,
        },
      ],
    },
    {
      title: 'Lager & logistik',
      items: [
        {
          id: 'picklists',
          label: 'Plocklistor',
          hint: 'Beställ material, kontrollera och skicka till arbetsplatsen',
          icon: FileCheck2,
          badge: picklistBadge,
        },
        {
          id: 'inventory',
          label: 'Lager & artiklar',
          hint: 'Lagersaldo, inleveranser och artikelregister',
          icon: Package,
          badge:
            badges.lowStockArticleCount > 0
              ? {
                  count: badges.lowStockArticleCount,
                  tone: 'warning',
                  description: `${pluralizeSv(badges.lowStockArticleCount, 'artikel', 'artiklar')} behöver beställas`,
                }
              : undefined,
        },
        {
          id: 'transports',
          label: 'Transporter',
          hint: 'Bokade leveranser, följesedlar och kvittens',
          icon: Truck,
          badge:
            badges.plannedTransports > 0
              ? {
                  count: badges.plannedTransports,
                  tone: 'neutral',
                  description: `${pluralizeSv(badges.plannedTransports, 'transport', 'transporter')} ej levererade`,
                }
              : undefined,
        },
      ],
    },
    {
      title: 'Ekonomi & system',
      items: [
        {
          id: 'economy',
          label: 'Ekonomi',
          hint: 'Materialkostnad mot budget per projekt',
          icon: BarChart3,
        },
        {
          id: 'integrations',
          label: 'Integrationer',
          hint: 'Kopplingar till Fortnox, KMA-plattform, transport och AI',
          icon: Plug,
          badge:
            badges.failedSyncJobs > 0
              ? {
                  count: badges.failedSyncJobs,
                  tone: 'critical',
                  description: `${pluralizeSv(badges.failedSyncJobs, 'överföring', 'överföringar')} misslyckades`,
                }
              : undefined,
        },
      ],
    },
  ]

  const renderNavItem = (item: NavItemConfig) => {
    const Icon = item.icon
    const isActive = activePage === item.id

    return (
      <li key={item.id}>
        <button
          type="button"
          onClick={() => {
            onSelectPage(item.id)
            onCloseMobile()
          }}
          aria-current={isActive ? 'page' : undefined}
          title={item.badge ? `${item.hint}\n${item.badge.description}` : item.hint}
          className={`group flex min-h-9 w-full items-center justify-between rounded-r-[5px] border-l-[3px] py-2 pr-2.5 pl-3 text-[13px] transition-colors ${
            isActive
              ? 'border-[#134E4A] bg-[#134E4A]/[0.08] font-semibold text-[#0F3F3C]'
              : 'border-transparent font-normal text-[#374151] hover:bg-[#ECEDEA] hover:text-[#111827]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Icon
              className={`h-4 w-4 shrink-0 ${
                isActive
                  ? 'text-[#134E4A]'
                  : 'text-[#6B7280] group-hover:text-[#374151]'
              }`}
            />
            <span className="truncate">{item.label}</span>
          </span>
          {item.badge && (
            <span
              className={`ml-2 inline-flex min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums ${BADGE_TONE[item.badge.tone]}`}
            >
              <span aria-hidden="true">{item.badge.count}</span>
              <span className="sr-only">: {item.badge.description}</span>
            </span>
          )}
        </button>
      </li>
    )
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#F7F8F7] text-[#111827]">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#D9DDD9] px-4">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-5 w-[3px] shrink-0 rounded-[1px] bg-[#134E4A]"
          />
          <div className="min-w-0 leading-none">
            <span className="text-[15px] font-semibold tracking-tight text-[#111827]">
              ByggKMA
            </span>
            <span className="ml-2 text-[11px] font-normal text-[#4B5563]">
              KMA &amp; Lager
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Stäng menyn"
          data-dialog-close
          className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[#4B5563] hover:bg-[#E5E8E5] hover:text-[#111827] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Huvudmeny" className="flex-1 space-y-5 overflow-y-auto py-4 pr-2.5">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="mb-1.5 pl-4 text-[10.5px] font-semibold tracking-wider text-[#4B5563] uppercase">
              {section.title}
            </p>
            <ul className="space-y-0.5">{section.items.map(renderNavItem)}</ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-[#D9DDD9] px-3.5 py-3">
        <label
          htmlFor="byggkma-operator"
          className="block text-[11px] font-medium text-[#4B5563]"
        >
          Du arbetar som
        </label>
        <select
          id="byggkma-operator"
          value={operator.name}
          aria-describedby="byggkma-operator-hint"
          onChange={(e) => {
            const match = OPERATOR_PROFILES.find(
              (p) => p.name === e.target.value,
            )
            if (match) onChangeOperator(match)
          }}
          className="mt-1 h-8 w-full cursor-pointer rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 text-xs font-medium text-[#111827] focus:border-[#134E4A] focus:outline-none"
        >
          {OPERATOR_PROFILES.map((profile) => (
            <option key={profile.name} value={profile.name}>
              {profile.name}
            </option>
          ))}
        </select>
        <p className="mt-1 truncate text-[11px] font-medium text-[#374151]">
          {operator.role}
        </p>
        <p
          id="byggkma-operator-hint"
          className="mt-0.5 text-[11px] leading-snug text-[#6B7280]"
        >
          Demoläge: byt person för att prova olika roller. Namnet sparas på
          ändringar du gör.
        </p>

        <div
          className="mt-2.5 flex items-center justify-between border-t border-[#E5E8E5] pt-2 text-[11px]"
          role="status"
        >
          <span className="text-[#4B5563]">Server</span>
          {apiHealthy === true ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#134E4A]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
              Ansluten
            </span>
          ) : apiHealthy === false ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#B91C1C]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
              Ingen kontakt
            </span>
          ) : (
            <span className="text-[#6B7280]">Ansluter…</span>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="no-print hidden w-[232px] shrink-0 border-r border-[#D9DDD9] bg-[#F7F8F7] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#111827]/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            ref={mobilePanelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Meny"
            tabIndex={-1}
            className="relative z-10 w-72 max-w-[85vw] shadow-xl outline-none"
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  )
}
