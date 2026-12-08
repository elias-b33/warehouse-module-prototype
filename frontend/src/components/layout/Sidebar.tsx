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
import type { ComponentType } from 'react'
import { OPERATOR_PROFILES, type OperatorProfile } from '../../lib/format'
import type { AppPage, SidebarBadges } from '../../types/navigation'

interface NavItemConfig {
  id: AppPage
  label: string
  icon: ComponentType<{ className?: string }>
  count?: number
  critical?: boolean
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
  const platformItems: NavItemConfig[] = [
    { id: 'dashboard', label: 'Översikt', icon: LayoutDashboard },
    { id: 'projects', label: 'KMA & Projekt', icon: ClipboardCheck },
  ]

  const logisticsItems: NavItemConfig[] = [
    {
      id: 'picklists',
      label: 'Plocklistor & AI',
      icon: FileCheck2,
      count:
        badges.openCriticalFindings > 0
          ? badges.openCriticalFindings
          : badges.openPicklists > 0
            ? badges.openPicklists
            : undefined,
      critical: badges.openCriticalFindings > 0,
    },
    {
      id: 'inventory',
      label: 'Lager & Artiklar',
      icon: Package,
      count:
        badges.lowStockArticleCount > 0
          ? badges.lowStockArticleCount
          : undefined,
    },
    {
      id: 'transports',
      label: 'Transporter',
      icon: Truck,
      count:
        badges.plannedTransports > 0 ? badges.plannedTransports : undefined,
    },
  ]

  const businessItems: NavItemConfig[] = [
    { id: 'economy', label: 'Ekonomi', icon: BarChart3 },
    {
      id: 'integrations',
      label: 'Integrationer',
      icon: Plug,
      count: badges.failedSyncJobs > 0 ? badges.failedSyncJobs : undefined,
      critical: badges.failedSyncJobs > 0,
    },
  ]

  const renderNavItem = (item: NavItemConfig) => {
    const Icon = item.icon
    const isActive = activePage === item.id

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectPage(item.id)
          onCloseMobile()
        }}
        className={`group flex w-full items-center justify-between rounded-r-[4px] border-l-[3px] py-2 pr-3 pl-3 text-[13px] transition-colors ${
          isActive
            ? 'border-[#134E4A] bg-[#134E4A]/[0.07] font-semibold text-[#0F3F3C]'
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
        {item.count !== undefined && (
          <span
            className={`ml-2 shrink-0 font-mono text-[11px] tabular-nums ${
              item.critical
                ? 'font-semibold text-[#B91C1C]'
                : 'font-medium text-[#6B7280]'
            }`}
          >
            {item.count}
          </span>
        )}
      </button>
    )
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#F7F8F7] text-[#111827]">
      {/* Architectural Swedish Brand Header — NO black square box */}
      <div className="flex h-12 items-center justify-between border-b border-[#D9DDD9] px-4">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-5 w-[3px] shrink-0 rounded-[1px] bg-[#134E4A]"
          />
          <div className="min-w-0 leading-none">
            <span className="text-[15px] font-semibold tracking-tight text-[#111827]">
              ByggKMA
            </span>
            <span className="ml-2 text-[11px] font-normal text-[#6B7280]">
              KMA &amp; Lager
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Stäng meny"
          className="rounded-[4px] p-1 text-[#6B7280] hover:bg-[#E5E8E5] hover:text-[#111827] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 space-y-5 overflow-y-auto py-4 pr-2.5">
        <div>
          <p className="mb-1.5 pl-4 text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
            Plattform
          </p>
          <div className="space-y-0.5">{platformItems.map(renderNavItem)}</div>
        </div>

        <div>
          <p className="mb-1.5 pl-4 text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
            Lager &amp; Logistik
          </p>
          <div className="space-y-0.5">{logisticsItems.map(renderNavItem)}</div>
        </div>

        <div>
          <p className="mb-1.5 pl-4 text-[10.5px] font-semibold tracking-wider text-[#6B7280] uppercase">
            Affär &amp; System
          </p>
          <div className="space-y-0.5">{businessItems.map(renderNavItem)}</div>
        </div>
      </nav>

      {/* Operator & System Status Footer */}
      <div className="border-t border-[#D9DDD9] px-3.5 py-3">
        <label
          htmlFor="byggkma-operator"
          className="block text-[10.5px] font-medium text-[#6B7280]"
        >
          Användare
        </label>
        <select
          id="byggkma-operator"
          value={operator.name}
          onChange={(e) => {
            const match = OPERATOR_PROFILES.find(
              (p) => p.name === e.target.value,
            )
            if (match) onChangeOperator(match)
          }}
          className="mt-1 w-full cursor-pointer rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] focus:border-[#134E4A] focus:outline-none"
        >
          {OPERATOR_PROFILES.map((profile) => (
            <option key={profile.name} value={profile.name}>
              {profile.name}
            </option>
          ))}
        </select>
        <p className="mt-1 truncate text-[11px] text-[#6B7280]">
          {operator.role}
        </p>

        <div className="mt-2.5 flex items-center justify-between border-t border-[#E5E8E5] pt-2 text-[11px]">
          <span className="text-[#6B7280]">Serverstatus</span>
          {apiHealthy === true ? (
            <span className="font-medium text-[#134E4A]">Ansluten</span>
          ) : apiHealthy === false ? (
            <span className="font-semibold text-[#B91C1C]">Ej nåbar</span>
          ) : (
            <span className="text-[#9CA3AF]">Kontrollerar…</span>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="no-print hidden w-[224px] shrink-0 border-r border-[#D9DDD9] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#111827]/35"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-64 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  )
}
