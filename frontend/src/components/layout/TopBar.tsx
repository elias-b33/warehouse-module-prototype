import { Menu, Plus, RefreshCw, Search } from 'lucide-react'
import { PAGE_TITLES } from '../../lib/router'
import type { AppPage } from '../../types/navigation'

const PAGE_DESCRIPTIONS: Record<AppPage, string> = {
  dashboard: 'Det viktigaste just nu',
  projects: 'Byggprojekt och KMA-kontroller',
  picklists: 'Beställ, kontrollera och skicka material',
  inventory: 'Saldo, inleveranser och artiklar',
  transports: 'Leveranser till arbetsplatserna',
  economy: 'Materialkostnad mot budget',
  integrations: 'Kopplingar till andra system',
}

const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

const timeFormatter = new Intl.DateTimeFormat('sv-SE', {
  hour: '2-digit',
  minute: '2-digit',
})

interface TopBarProps {
  activePage: AppPage
  onOpenMobileMenu: () => void
  onOpenCommandPalette: () => void
  onQuickCreatePicklist: () => void
  onRefresh: () => void
  refreshing?: boolean
  lastSyncedAt?: Date | null
}

export function TopBar({
  activePage,
  onOpenMobileMenu,
  onOpenCommandPalette,
  onQuickCreatePicklist,
  onRefresh,
  refreshing = false,
  lastSyncedAt = null,
}: TopBarProps) {
  const refreshLabel = lastSyncedAt
    ? `Hämta senaste data (senast uppdaterad ${timeFormatter.format(lastSyncedAt)})`
    : 'Hämta senaste data'

  return (
    <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#D9DDD9] bg-white px-4 sm:px-5 lg:px-7">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Öppna menyn"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[#CFD5D2] text-[#374151] hover:bg-[#F3F4F2] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-[15px] font-semibold text-[#111827]">
            {PAGE_TITLES[activePage]}
          </h1>
          <p className="hidden truncate text-[11.5px] text-[#4B5563] sm:block">
            {PAGE_DESCRIPTIONS[activePage]}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          className="hidden h-9 w-64 items-center justify-between gap-2 rounded-[5px] border border-[#D9DDD9] bg-[#F7F8F7] px-2.5 text-xs text-[#4B5563] transition-colors hover:border-[#BFC7C3] hover:bg-white md:inline-flex xl:w-72"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
            <span className="truncate">Sök projekt, plocklista, artikel…</span>
          </span>
          <kbd className="shrink-0 rounded-[3px] border border-[#D9DDD9] bg-white px-1.5 py-px font-sans text-[10.5px] font-medium text-[#6B7280]">
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Sök"
          className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#CFD5D2] bg-white text-[#374151] hover:bg-[#F3F4F2] md:hidden"
        >
          <Search className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title={refreshLabel}
          aria-label={refreshLabel}
          className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#CFD5D2] bg-white text-[#374151] transition-colors hover:bg-[#F3F4F2] hover:text-[#111827]"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin text-[#134E4A]' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={onQuickCreatePicklist}
          className="inline-flex h-9 items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#0F3F3C]"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden min-[400px]:inline">Ny plocklista</span>
          <span className="min-[400px]:hidden">Ny</span>
        </button>
      </div>
    </header>
  )
}
