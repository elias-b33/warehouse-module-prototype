import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  ClipboardList,
  Package,
  Plug,
  Plus,
  Search,
  Truck,
  UserCheck,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../../lib/api'
import {
  OPERATOR_PROFILES,
  PICKLIST_STATUS_LABELS,
  formatNumber,
  type OperatorProfile,
} from '../../lib/format'
import type {
  ArticleDto,
  PicklistSummaryDto,
  ProjectListItemDto,
} from '../../types/api'
import type { NavigationIntent } from '../../types/navigation'
import { useDialogBehavior } from './useDialogBehavior'

/** Lower-case and strip diacritics so "atgard" finds "Åtgärd". */
function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
}

interface CommandEntry {
  id: string
  group: 'Snabbåtgärder' | 'Plocklistor' | 'Projekt' | 'Artiklar' | 'Byt roll'
  label: string
  meta?: string
  code?: string
  icon: ReactNode
  keywords: string
  onSelect: () => void
}

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onNavigate: (intent: NavigationIntent) => void
  activeOperator: OperatorProfile
  onChangeOperator: (profile: OperatorProfile) => void
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  activeOperator,
  onChangeOperator,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [projects, setProjects] = useState<ProjectListItemDto[]>([])
  const [picklists, setPicklists] = useState<PicklistSummaryDto[]>([])
  const [articles, setArticles] = useState<ArticleDto[]>([])
  const [loadedOnce, setLoadedOnce] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)

  const close = useCallback(() => {
    setQuery('')
    setActiveIndex(0)
    onClose()
  }, [onClose])

  useDialogBehavior(open, close, dialogRef)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.all([api.getProjects(), api.getPicklists(), api.getArticles()])
      .then(([projList, plList, artList]) => {
        if (cancelled) return
        setProjects(projList)
        setPicklists(plList)
        setArticles(artList)
        setLoadedOnce(true)
      })
      .catch(() => {
        if (!cancelled) setLoadedOnce(true)
      })

    return () => {
      cancelled = true
    }
  }, [open])

  const allEntries = useMemo<CommandEntry[]>(() => {
    const run = (fn: () => void) => {
      close()
      fn()
    }

    const actions: CommandEntry[] = [
      {
        id: 'act-new-pl',
        group: 'Snabbåtgärder',
        label: 'Skapa ny plocklista',
        meta: 'Öppna beställningsformulär',
        icon: <Plus className="h-3.5 w-3.5 text-ink" />,
        keywords: 'ny skapa plocklista beställ material',
        onSelect: () =>
          run(() =>
            onNavigate({ page: 'picklists', openCreatePicklist: true }),
          ),
      },
      {
        id: 'act-low-stock',
        group: 'Snabbåtgärder',
        label: 'Visa artiklar under beställningspunkt',
        meta: 'Lager & Artiklar',
        icon: <AlertTriangle className="h-3.5 w-3.5 text-warn" />,
        keywords: 'lågt saldo brist lager inleverans beställningspunkt',
        onSelect: () =>
          run(() => onNavigate({ page: 'inventory', lowStockOnly: true })),
      },
      {
        id: 'act-transports',
        group: 'Snabbåtgärder',
        label: 'Transporter & Följesedlar',
        meta: 'Boka transport eller kvittera leverans',
        icon: <Truck className="h-3.5 w-3.5 text-ink-3" />,
        keywords: 'transport följesedel leverans bil',
        onSelect: () => run(() => onNavigate({ page: 'transports' })),
      },
      {
        id: 'act-economy',
        group: 'Snabbåtgärder',
        label: 'Ekonomi, projektbudget & CSV-export',
        meta: 'Fortnox-synk och kostnadsuppföljning',
        icon: <BarChart3 className="h-3.5 w-3.5 text-ink-3" />,
        keywords: 'ekonomi budget fortnox csv export',
        onSelect: () => run(() => onNavigate({ page: 'economy' })),
      },
      {
        id: 'act-integrations',
        group: 'Snabbåtgärder',
        label: 'Integrationer & AI-modell',
        meta: 'Fortnox, KMA-plattform, transport, AI-kontroll',
        icon: <Plug className="h-3.5 w-3.5 text-ink-3" />,
        keywords: 'integration outbox fortnox kma json retry ai modell mistral ollama',
        onSelect: () => run(() => onNavigate({ page: 'integrations' })),
      },
    ]

    const picklistEntries: CommandEntry[] = picklists.map((pl) => ({
      id: `pl-${pl.id}`,
      group: 'Plocklistor',
      code: pl.picklistNumber,
      label: pl.title,
      meta: `${pl.projectCode} · ${PICKLIST_STATUS_LABELS[pl.status]}`,
      icon: <ClipboardList className="h-3.5 w-3.5 text-ink-4" />,
      keywords: `${pl.picklistNumber} ${pl.title} ${pl.projectCode} ${pl.projectName} ${pl.status}`,
      onSelect: () =>
        run(() => onNavigate({ page: 'picklists', picklistId: pl.id })),
    }))

    const projectEntries: CommandEntry[] = projects.map((p) => ({
      id: `prj-${p.id}`,
      group: 'Projekt',
      code: p.code,
      label: p.name,
      meta: `${p.customer} · ${p.siteAddress}`,
      icon: <Building2 className="h-3.5 w-3.5 text-ink-4" />,
      keywords: `${p.code} ${p.name} ${p.customer} ${p.siteAddress} kma`,
      onSelect: () =>
        run(() => onNavigate({ page: 'projects', projectId: p.id })),
    }))

    const articleEntries: CommandEntry[] = articles.map((a) => ({
      id: `art-${a.id}`,
      group: 'Artiklar',
      code: a.sku,
      label: a.name,
      meta: `Hylla ${a.shelfLocation} · Ledigt: ${formatNumber(a.availableQuantity)} ${a.unit}`,
      icon: <Package className="h-3.5 w-3.5 text-ink-4" />,
      keywords: `${a.sku} ${a.name} ${a.category} ${a.shelfLocation} ${a.dimensionMm ?? ''}`,
      onSelect: () =>
        run(() =>
          onNavigate({ page: 'inventory', lowStockOnly: a.isLowStock }),
        ),
    }))

    const roleEntries: CommandEntry[] = OPERATOR_PROFILES.filter(
      (p) => p.name !== activeOperator.name,
    ).map((profile) => ({
      id: `role-${profile.name}`,
      group: 'Byt roll',
      label: `Växla till ${profile.name}`,
      meta: profile.role,
      icon: <UserCheck className="h-3.5 w-3.5 text-ink-4" />,
      keywords: `byt roll användare ${profile.name} ${profile.role}`,
      onSelect: () => run(() => onChangeOperator(profile)),
    }))

    return [
      ...actions,
      ...picklistEntries,
      ...projectEntries,
      ...articleEntries,
      ...roleEntries,
    ]
  }, [
    picklists,
    projects,
    articles,
    activeOperator.name,
    onNavigate,
    onChangeOperator,
    close,
  ])

  const filtered = useMemo(() => {
    const q = normalizeSearch(query.trim())
    if (!q) {
      return [
        ...allEntries.filter((e) => e.group === 'Snabbåtgärder'),
        ...allEntries.filter((e) => e.group === 'Plocklistor').slice(0, 4),
        ...allEntries.filter((e) => e.group === 'Projekt').slice(0, 3),
        ...allEntries.filter((e) => e.group === 'Byt roll'),
      ]
    }
    return allEntries
      .filter((e) =>
        normalizeSearch(`${e.label} ${e.keywords} ${e.code ?? ''}`).includes(q),
      )
      .slice(0, 18)
  }, [allEntries, query])

  const safeActiveIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1)

  const grouped = useMemo(() => {
    const order: CommandEntry['group'][] = [
      'Snabbåtgärder',
      'Plocklistor',
      'Projekt',
      'Artiklar',
      'Byt roll',
    ]
    return order
      .map((group) => ({
        group,
        items: filtered.filter((item) => item.group === group),
      }))
      .filter((g) => g.items.length > 0)
  }, [filtered])

  if (!open) return null

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev + 1) % filtered.length : 0,
      )
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) =>
        filtered.length > 0
          ? (prev - 1 + filtered.length) % filtered.length
          : 0,
      )
      return
    }
    if (e.key === 'Enter' && filtered[safeActiveIndex]) {
      e.preventDefault()
      filtered[safeActiveIndex].onSelect()
    }
  }

  let runningFlatIndex = -1

  return (
    <div
      className="no-print fixed inset-0 z-50 m-0 flex items-start justify-center bg-ink/40 px-4 pt-[11vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Sök i ByggKMA"
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-xs border border-line-strong bg-white shadow-xl"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-ink-4" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Sök"
            data-autofocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="Sök projekt, plocklista, artikel, hyllplats…"
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-4 focus:outline-none focus-visible:shadow-none"
          />
          <button
            type="button"
            onClick={close}
            data-dialog-close
            className="h-8 shrink-0 rounded-xs px-2 text-xs text-ink-3 hover:bg-paper-3 hover:text-ink"
          >
            Stäng
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto py-2">
          {!loadedOnce && query.trim() !== '' ? (
            <p className="px-4 py-6 text-center text-xs text-ink-4">
              Läser register…
            </p>
          ) : grouped.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-ink-4">
              Inga träffar för ”{query}”.
            </p>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="mb-1.5 last:mb-0">
                <p className="px-4 py-1 text-xs font-semibold text-ink-4">
                  {section.group}
                </p>
                {section.items.map((item) => {
                  runningFlatIndex += 1
                  const idx = runningFlatIndex
                  const isActive = idx === safeActiveIndex
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'bg-marker-soft text-ink'
                          : 'text-ink-2 hover:bg-paper-2'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0">{item.icon}</span>
                        {item.code && (
                          <span className="shrink-0 font-mono text-xs font-medium text-ink-3 tabular-nums">
                            {item.code}
                          </span>
                        )}
                        <span className="truncate font-medium text-ink">
                          {item.label}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.meta && (
                          <span className="hidden max-w-[200px] truncate text-xs text-ink-4 sm:inline">
                            {item.meta}
                          </span>
                        )}
                        {isActive && (
                          <ArrowRight className="h-3.5 w-3.5 text-ink" />
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-paper-2 px-4 py-2 text-xs text-ink-4">
          <span>Piltangenter navigerar · Enter öppnar · Esc stänger</span>
          <span>Inloggad: {activeOperator.name}</span>
        </div>
      </div>
    </div>
  )
}
