import { Menu, Plus, RefreshCw, Search } from 'lucide-react'
import type { AppPage } from '../../types/navigation'

const PAGE_META: Record<AppPage, { section: string; title: string }> = {
  dashboard: { section: 'Plattform', title: 'Översikt' },
  projects: { section: 'Plattform', title: 'KMA & Projekt' },
  picklists: { section: 'Lager & Logistik', title: 'Plocklistor & AI' },
  inventory: { section: 'Lager & Logistik', title: 'Lager & Artiklar' },
  transports: { section: 'Lager & Logistik', title: 'Transporter' },
  economy: { section: 'Affär & System', title: 'Ekonomi' },
  integrations: { section: 'Affär & System', title: 'Integrationer' },
}

interface TopBarProps {
  activePage: AppPage
  onOpenMobileMenu: () => void
  onOpenCommandPalette: () => void
  onQuickCreatePicklist: () => void
  onRefresh: () => void
  refreshing?: boolean
}

export function TopBar({
  activePage,
  onOpenMobileMenu,
  onOpenCommandPalette,
  onQuickCreatePicklist,
  onRefresh,
  refreshing = false,
}: TopBarProps) {
  const meta = PAGE_META[activePage]

  return (
    <header className="no-print sticky top-0 z-20 flex h-12 items-center justify-between gap-4 border-b border-[#D9DDD9] bg-white px-5 lg:px-7">
      {/* Left: Breadcrumb & View Title */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Öppna navigering"
          className="rounded-[5px] border border-[#CFD5D2] p-1.5 text-[#4B5563] hover:bg-[#F3F4F2] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <span className="hidden text-[#6B7280] sm:inline">
            {meta.section}
          </span>
          <span className="hidden text-[#CFD5D2] sm:inline">/</span>
          <h1 className="truncate font-semibold text-[#111827]">{meta.title}</h1>
        </div>
      </div>

      {/* Right: Understated Search Input + Refresh + Forest Petrol CTA */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden h-8 w-64 items-center justify-start gap-2 rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] px-2.5 text-xs text-[#6B7280] transition-colors hover:border-[#BFC7C3] hover:bg-white md:inline-flex"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
          <span className="truncate">Sök projekt, plocklista, artikel...</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Sök"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-[#CFD5D2] bg-white text-[#4B5563] hover:bg-[#F3F4F2] md:hidden"
        >
          <Search className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="Uppdatera data"
          aria-label="Uppdatera data"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-[#CFD5D2] bg-white text-[#4B5563] transition-colors hover:bg-[#F3F4F2] hover:text-[#111827]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#134E4A]' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={onQuickCreatePicklist}
          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-medium whitespace-nowrap text-white transition-colors hover:bg-[#0F3F3C]"
        >
          <Plus className="h-3.5 w-3.5" />
          Ny plocklista
        </button>
      </div>
    </header>
  )
}
