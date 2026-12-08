import { RefreshCw, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { TopBar } from './components/layout/TopBar'
import { CommandPalette } from './components/ui/CommandPalette'
import { ToastProvider } from './components/ui/ToastProvider'
import { api } from './lib/api'
import { OPERATOR_PROFILES, type OperatorProfile } from './lib/format'
import {
  buildHash,
  PAGE_TITLES,
  parseHash,
  routesEqual,
  type AppRoute,
} from './lib/router'
import { DashboardView } from './pages/DashboardView'
import { EconomyView } from './pages/EconomyView'
import { IntegrationsView } from './pages/IntegrationsView'
import { InventoryView } from './pages/InventoryView'
import { PicklistsAiView } from './pages/PicklistsAiView'
import { ProjectsKmaView } from './pages/ProjectsKmaView'
import { TransportsView } from './pages/TransportsView'
import type { DashboardDto } from './types/api'
import type {
  AppPage,
  NavigationIntent,
  SidebarBadges,
} from './types/navigation'

const INITIAL_BADGES: SidebarBadges = {
  openCriticalFindings: 0,
  openPicklists: 0,
  lowStockArticleCount: 0,
  plannedTransports: 0,
  failedSyncJobs: 0,
}

const OPERATOR_STORAGE_KEY = 'byggkma.operator'
const OFFLINE_RETRY_MS = 10_000
const BACKGROUND_REFRESH_MS = 60_000

function loadStoredOperator(): OperatorProfile {
  try {
    const stored = window.localStorage.getItem(OPERATOR_STORAGE_KEY)
    const match = OPERATOR_PROFILES.find((p) => p.name === stored)
    if (match) return match
  } catch {
    // Storage can be unavailable (private mode) — fall back to the default.
  }
  return OPERATOR_PROFILES[0]
}

function intentToRoute(intent: NavigationIntent): AppRoute {
  return {
    page: intent.page,
    id:
      intent.page === 'picklists'
        ? intent.picklistId
        : intent.page === 'projects'
          ? intent.projectId
          : undefined,
    lowStock: intent.page === 'inventory' ? Boolean(intent.lowStockOnly) : undefined,
  }
}

function ByggKmaShell() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseHash(window.location.hash),
  )
  const activePage = route.page

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [operator, setOperatorState] = useState<OperatorProfile>(loadStoredOperator)

  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null)
  const [badges, setBadges] = useState<SidebarBadges>(INITIAL_BADGES)
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)

  // One-shot intents that should not live in the URL
  const [openCreatePicklist, setOpenCreatePicklist] = useState(false)
  const [createForProjectId, setCreateForProjectId] = useState<number | undefined>()
  const [bookTransportPicklistId, setBookTransportPicklistId] = useState<
    number | undefined
  >()

  const mainRef = useRef<HTMLElement | null>(null)

  // --- Routing -------------------------------------------------------------
  useEffect(() => {
    const handleHashChange = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // Normalise an empty or unknown hash to the canonical address once.
  useEffect(() => {
    const canonical = buildHash(parseHash(window.location.hash))
    if (window.location.hash !== canonical) {
      window.history.replaceState(null, '', canonical)
    }
  }, [])

  useEffect(() => {
    document.title = `${PAGE_TITLES[activePage]} · ByggKMA`
  }, [activePage])

  const previousPageRef = useRef<AppPage>(activePage)
  useEffect(() => {
    if (previousPageRef.current !== activePage) {
      previousPageRef.current = activePage
      window.scrollTo({ top: 0 })
    }
  }, [activePage])

  const goTo = useCallback((next: AppRoute) => {
    const hash = buildHash(next)
    if (window.location.hash !== hash) {
      window.location.hash = hash // pushes a history entry → hashchange → setRoute
    }
    setRoute((prev) => (routesEqual(prev, next) ? prev : next))
  }, [])

  /** Keep the address bar in step with what the page shows, without adding history entries. */
  const replaceRoute = useCallback((next: AppRoute) => {
    const hash = buildHash(next)
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash)
    }
    setRoute((prev) => (routesEqual(prev, next) ? prev : next))
  }, [])

  // --- Operator ------------------------------------------------------------
  const setOperator = useCallback((profile: OperatorProfile) => {
    setOperatorState(profile)
    try {
      window.localStorage.setItem(OPERATOR_STORAGE_KEY, profile.name)
    } catch {
      // ignore
    }
  }, [])

  // --- Server status & sidebar badges --------------------------------------
  const applyDashboardBadges = useCallback((dash: DashboardDto) => {
    setBadges({
      openCriticalFindings: dash.kpis.openCriticalFindings,
      openPicklists: dash.kpis.openPicklists,
      lowStockArticleCount: dash.kpis.lowStockArticleCount,
      plannedTransports: dash.kpis.plannedTransports,
      failedSyncJobs: dash.kpis.failedSyncJobs,
    })
    setLastSyncedAt(new Date())
  }, [])

  const syncSystemStatus = useCallback(
    () =>
      Promise.all([api.getHealth(), api.getDashboard()])
        .then(([, dash]) => {
          setApiHealthy(true)
          applyDashboardBadges(dash)
        })
        .catch(() => {
          setApiHealthy(false)
        }),
    [applyDashboardBadges],
  )

  useEffect(() => {
    void syncSystemStatus()
  }, [syncSystemStatus, refreshSignal])

  // While the server is unreachable, quietly retry so the app recovers by itself.
  // While it's healthy, refresh badges now and then when the tab is visible.
  useEffect(() => {
    const interval = window.setInterval(
      () => {
        if (document.visibilityState === 'visible') void syncSystemStatus()
      },
      apiHealthy === false ? OFFLINE_RETRY_MS : BACKGROUND_REFRESH_MS,
    )
    const handleOnline = () => void syncSystemStatus()
    window.addEventListener('online', handleOnline)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('online', handleOnline)
    }
  }, [apiHealthy, syncSystemStatus])

  // Ctrl+K / Cmd+K opens search from anywhere
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleTriggerRefresh = useCallback(() => {
    setRefreshing(true)
    setRefreshSignal((s) => s + 1)
    window.setTimeout(() => setRefreshing(false), 600)
  }, [])

  const handleDataMutated = useCallback(() => {
    void syncSystemStatus()
  }, [syncSystemStatus])

  const handleNavigate = useCallback(
    (intent: NavigationIntent) => {
      if (intent.openCreatePicklist) {
        setOpenCreatePicklist(true)
        setCreateForProjectId(intent.createForProjectId)
      }
      if (intent.bookTransportPicklistId !== undefined) {
        setBookTransportPicklistId(intent.bookTransportPicklistId)
      }
      goTo(intentToRoute(intent))
    },
    [goTo],
  )

  const handleSelectSidebarPage = useCallback(
    (page: AppPage) => goTo({ page }),
    [goTo],
  )

  const handleSelectedProjectChange = useCallback(
    (projectId: number | null) => {
      replaceRoute({ page: 'projects', id: projectId ?? undefined })
    },
    [replaceRoute],
  )

  const handleSelectedPicklistChange = useCallback(
    (picklistId: number | null) => {
      replaceRoute({ page: 'picklists', id: picklistId ?? undefined })
    },
    [replaceRoute],
  )

  const handleConsumedCreateTrigger = useCallback(() => {
    setOpenCreatePicklist(false)
    setCreateForProjectId(undefined)
  }, [])

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault()
          mainRef.current?.focus()
        }}
        className="sr-only z-[60] rounded-xs bg-brand px-3 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Hoppa till innehållet
      </a>

      <Sidebar
        activePage={activePage}
        onSelectPage={handleSelectSidebarPage}
        badges={badges}
        operator={operator}
        onChangeOperator={setOperator}
        apiHealthy={apiHealthy}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activePage={activePage}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
          onQuickCreatePicklist={() =>
            handleNavigate({ page: 'picklists', openCreatePicklist: true })
          }
          onRefresh={handleTriggerRefresh}
          refreshing={refreshing}
          lastSyncedAt={lastSyncedAt}
        />

        {apiHealthy === false && (
          <div
            role="alert"
            className="no-print border-b border-danger-line bg-danger-soft px-5 py-2.5 text-danger-ink lg:px-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold">
                    Ingen kontakt med servern – ändringar kan inte sparas just nu.
                  </p>
                  <p className="mt-0.5 text-danger-strong">
                    Vi försöker igen automatiskt var tionde sekund. Det du ser
                    kan vara inaktuellt.{' '}
                    <span className="text-danger/80">
                      (Tekniskt: backend-API:t svarar inte på port 5055.)
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTriggerRefresh}
                className="inline-flex h-8 items-center gap-1.5 rounded-xs border border-danger-line bg-white px-3 text-xs font-medium text-danger-strong hover:bg-danger-tint/50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Försök nu
              </button>
            </div>
          </div>
        )}

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="w-full min-w-0 flex-1 px-4 py-5 outline-none sm:px-5 lg:px-7"
        >
          {activePage === 'dashboard' && (
            <DashboardView
              onNavigate={handleNavigate}
              refreshSignal={refreshSignal}
              onDashboardLoaded={applyDashboardBadges}
            />
          )}

          {activePage === 'projects' && (
            <ProjectsKmaView
              initialProjectId={route.id}
              operatorName={operator.name}
              refreshSignal={refreshSignal}
              onNavigate={handleNavigate}
              onSelectedProjectChange={handleSelectedProjectChange}
            />
          )}

          {activePage === 'picklists' && (
            <PicklistsAiView
              initialPicklistId={route.id}
              openCreateInitially={openCreatePicklist}
              createForProjectId={createForProjectId}
              onConsumedCreateTrigger={handleConsumedCreateTrigger}
              onSelectedPicklistChange={handleSelectedPicklistChange}
              operatorName={operator.name}
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'inventory' && (
            <InventoryView
              initialLowStockOnly={Boolean(route.lowStock)}
              operatorName={operator.name}
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
            />
          )}

          {activePage === 'transports' && (
            <TransportsView
              initialBookPicklistId={bookTransportPicklistId}
              onConsumedBookTrigger={() =>
                setBookTransportPicklistId(undefined)
              }
              operatorName={operator.name}
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
            />
          )}

          {activePage === 'economy' && (
            <EconomyView
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
            />
          )}

          {activePage === 'integrations' && (
            <IntegrationsView
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={handleNavigate}
        activeOperator={operator}
        onChangeOperator={setOperator}
      />
    </div>
  )
}

export function App() {
  return (
    <ToastProvider>
      <ByggKmaShell />
    </ToastProvider>
  )
}

export default App
