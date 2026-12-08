import { Menu, Plus, RefreshCw } from 'lucide-react'
import type { AppPage } from '../../types/navigation'

const PAGE_META: Record<
  AppPage,
  { section: string; title: string; subtitle: string }
> = {
  dashboard: {
    section: 'Plattform',
    title: 'Översikt',
    subtitle:
      'Samlad driftbild över KMA-projekt, AI-granskning, lagersaldo och logistik',
  },
  projects: {
    section: 'Plattform',
    title: 'KMA & Projekt',
    subtitle:
      'Kvalitet, miljö och arbetsmiljö direkt kopplat till projektens materialförsörjning',
  },
  picklists: {
    section: 'Lager & Logistik',
    title: 'Plocklistor & AI-granskning',
    subtitle:
      'Hybrid AI-kontroll av tillbehör, dimensioner, miljöklassning, KMA och lagerplock',
  },
  inventory: {
    section: 'Lager & Logistik',
    title: 'Lager & Artiklar',
    subtitle:
      'Artikelregister, hyllplatser, AI-tillbehörsregler och spårbar lagerbokföring',
  },
  transports: {
    section: 'Lager & Logistik',
    title: 'Transporter & Följesedlar',
    subtitle:
      'Transportbokning, maxlastkontroll, följesedel och digital leveranskvittens',
  },
  economy: {
    section: 'Affär & System',
    title: 'Ekonomi & Projektbudget',
    subtitle:
      'Budgetuppföljning, reservationer, returkreditering, CSV-export och Fortnox-synk',
  },
  integrations: {
    section: 'Affär & System',
    title: 'Integrationer & Outbox',
    subtitle:
      'Driftstatus för Fortnox, KMA-plattform, Transport-API och Hybrid AI-motor',
  },
}

interface TopBarProps {
  activePage: AppPage
  onOpenMobileMenu: () => void
  onQuickCreatePicklist: () => void
  onRefresh: () => void
  refreshing?: boolean
}

export function TopBar({
  activePage,
  onOpenMobileMenu,
  onQuickCreatePicklist,
  onRefresh,
  refreshing = false,
}: TopBarProps) {
  const meta = PAGE_META[activePage]

  return (
    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Öppna navigering"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>{meta.section}</span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-800">{meta.title}</span>
            </div>
            <h1 className="truncate text-lg font-bold tracking-tight text-slate-900">
              {meta.title}
            </h1>
            <p className="hidden truncate text-xs text-slate-500 sm:block">
              {meta.subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            title="Uppdatera data"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-amber-600' : 'text-slate-500'}`}
            />
            <span className="hidden sm:inline">Uppdatera</span>
          </button>
          <button
            type="button"
            onClick={onQuickCreatePicklist}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-amber-700"
          >
            <Plus className="h-4 w-4" />
            Ny plocklista
          </button>
        </div>
      </div>
    </header>
  )
}
