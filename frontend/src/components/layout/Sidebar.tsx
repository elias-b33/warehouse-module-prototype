import {
  Activity,
  BarChart3,
  ClipboardCheck,
  HardHat,
  LayoutDashboard,
  Package,
  Plug,
  Sparkles,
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
  badgeCount?: number
  badgeVariant?: 'danger' | 'amber' | 'neutral'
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
      icon: Sparkles,
      badgeCount:
        badges.openCriticalFindings > 0
          ? badges.openCriticalFindings
          : badges.openPicklists > 0
            ? badges.openPicklists
            : undefined,
      badgeVariant: badges.openCriticalFindings > 0 ? 'danger' : 'amber',
    },
    {
      id: 'inventory',
      label: 'Lager & Artiklar',
      icon: Package,
      badgeCount:
        badges.lowStockArticleCount > 0
          ? badges.lowStockArticleCount
          : undefined,
      badgeVariant: 'amber',
    },
    {
      id: 'transports',
      label: 'Transporter',
      icon: Truck,
      badgeCount:
        badges.plannedTransports > 0 ? badges.plannedTransports : undefined,
      badgeVariant: 'neutral',
    },
  ]

  const businessItems: NavItemConfig[] = [
    { id: 'economy', label: 'Ekonomi', icon: BarChart3 },
    {
      id: 'integrations',
      label: 'Integrationer',
      icon: Plug,
      badgeCount:
        badges.failedSyncJobs > 0 ? badges.failedSyncJobs : undefined,
      badgeVariant: 'danger',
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
        className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
          isActive
            ? 'bg-slate-800 text-white shadow-xs ring-1 ring-slate-700/80'
            : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
        }`}
      >
        <span className="flex items-center gap-3 truncate">
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              isActive
                ? 'text-amber-400'
                : 'text-slate-400 group-hover:text-slate-200'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {item.badgeCount !== undefined && (
          <span
            className={`ml-2 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
              item.badgeVariant === 'danger'
                ? 'bg-red-500/90 text-white'
                : item.badgeVariant === 'amber'
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30'
                  : 'bg-slate-700 text-slate-200'
            }`}
          >
            {item.badgeCount}
          </span>
        )}
      </button>
    )
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow-sm">
            <HardHat className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-white">
                ByggKMA
              </span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 ring-1 ring-slate-700">
                v2.4
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              KMA-plattform &amp; Logistik
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Stäng meny"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Plattform
          </p>
          <div className="space-y-1">{platformItems.map(renderNavItem)}</div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between px-3">
            <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Lager &amp; Logistik
            </p>
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 ring-1 ring-amber-400/30">
              Ny modul
            </span>
          </div>
          <div className="space-y-1">{logisticsItems.map(renderNavItem)}</div>
        </div>

        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Affär &amp; System
          </p>
          <div className="space-y-1">{businessItems.map(renderNavItem)}</div>
        </div>
      </nav>

      {/* Active Operator & System Health Footer */}
      <div className="border-t border-slate-800 p-3.5">
        <div className="rounded-xl bg-slate-800/80 p-3 ring-1 ring-slate-700/70">
          <label
            htmlFor="operator-select"
            className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase"
          >
            Inloggad användare
          </label>
          <div className="mt-1.5 flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-300 ring-1 ring-amber-400/30">
              {operator.initials}
            </div>
            <select
              id="operator-select"
              value={operator.name}
              onChange={(e) => {
                const match = OPERATOR_PROFILES.find(
                  (p) => p.name === e.target.value,
                )
                if (match) onChangeOperator(match)
              }}
              className="w-full min-w-0 cursor-pointer rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-slate-100 ring-1 ring-slate-700 focus:ring-amber-400 focus:outline-none"
            >
              {OPERATOR_PROFILES.map((profile) => (
                <option key={profile.name} value={profile.name}>
                  {profile.name}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1.5 truncate pl-10 text-[11px] text-slate-400">
            {operator.role}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-between px-1 text-[11px]">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Activity className="h-3.5 w-3.5 text-slate-500" />
            Systemstatus
          </span>
          {apiHealthy === true ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              API ansluten
            </span>
          ) : apiHealthy === false ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-red-400">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              API ej nåbar
            </span>
          ) : (
            <span className="text-slate-500">Kontrollerar…</span>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-slate-800 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile / Tablet Slide-over Sidebar */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  )
}
