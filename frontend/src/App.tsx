import { WifiOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { TopBar } from './components/layout/TopBar'
import { CommandPalette } from './components/ui/CommandPalette'
import { ToastProvider } from './components/ui/ToastProvider'
import { api } from './lib/api'
import { OPERATOR_PROFILES, type OperatorProfile } from './lib/format'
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

function ByggKmaShell() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [operator, setOperator] = useState<OperatorProfile>(OPERATOR_PROFILES[0])

  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null)
  const [badges, setBadges] = useState<SidebarBadges>(INITIAL_BADGES)
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  // Deep-link intents across views
  const [targetPicklistId, setTargetPicklistId] = useState<number | undefined>()
  const [targetProjectId, setTargetProjectId] = useState<number | undefined>()
  const [openCreatePicklist, setOpenCreatePicklist] = useState(false)
  const [inventoryLowStockOnly, setInventoryLowStockOnly] = useState(false)
  const [bookTransportPicklistId, setBookTransportPicklistId] = useState<
    number | undefined
  >()

  const applyDashboardBadges = useCallback((dash: DashboardDto) => {
    setBadges({
      openCriticalFindings: dash.kpis.openCriticalFindings,
      openPicklists: dash.kpis.openPicklists,
      lowStockArticleCount: dash.kpis.lowStockArticleCount,
      plannedTransports: dash.kpis.plannedTransports,
      failedSyncJobs: dash.kpis.failedSyncJobs,
    })
  }, [])

  const syncSystemStatus = useCallback(async () => {
    try {
      const [, dash] = await Promise.all([api.getHealth(), api.getDashboard()])
      setApiHealthy(true)
      applyDashboardBadges(dash)
    } catch {
      setApiHealthy(false)
    }
  }, [applyDashboardBadges])

  useEffect(() => {
    void syncSystemStatus()
  }, [syncSystemStatus, refreshSignal])

  // Silent Ctrl+K / Cmd+K Command Palette Shortcut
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
    window.setTimeout(() => setRefreshing(false), 500)
  }, [])

  const handleDataMutated = useCallback(() => {
    void syncSystemStatus()
  }, [syncSystemStatus])

  const handleNavigate = useCallback((intent: NavigationIntent) => {
    setActivePage(intent.page)
    if (intent.picklistId !== undefined) {
      setTargetPicklistId(intent.picklistId)
    }
    if (intent.projectId !== undefined) {
      setTargetProjectId(intent.projectId)
    }
    if (intent.openCreatePicklist) {
      setOpenCreatePicklist(true)
    }
    if (intent.page === 'inventory') {
      setInventoryLowStockOnly(Boolean(intent.lowStockOnly))
    }
    if (intent.bookTransportPicklistId !== undefined) {
      setBookTransportPicklistId(intent.bookTransportPicklistId)
    }
  }, [])

  const handleSelectSidebarPage = useCallback((page: AppPage) => {
    setActivePage(page)
    if (page === 'inventory') {
      setInventoryLowStockOnly(false)
    }
  }, [])

  return (
    <div className="flex min-h-screen bg-[#F3F4F2] text-[#111827]">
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
        />

        {apiHealthy === false && (
          <div className="no-print border-b border-[#E5B8B8] bg-[#FEF2F2] px-5 py-2 text-xs text-[#7F1D1D] lg:px-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium">
                <WifiOff className="h-3.5 w-3.5 text-[#B91C1C]" />
                ByggKMA API svarar inte just nu (kontrollera att backend körs på
                port 5055).
              </span>
              <button
                type="button"
                onClick={handleTriggerRefresh}
                className="rounded-[4px] border border-[#E5B8B8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-[#FEE2E2]/50"
              >
                Försök igen
              </button>
            </div>
          </div>
        )}

        <main className="w-full flex-1 px-5 py-5 lg:px-7">
          {activePage === 'dashboard' && (
            <DashboardView
              onNavigate={handleNavigate}
              refreshSignal={refreshSignal}
              onDashboardLoaded={applyDashboardBadges}
            />
          )}

          {activePage === 'projects' && (
            <ProjectsKmaView
              initialProjectId={targetProjectId}
              operatorName={operator.name}
              refreshSignal={refreshSignal}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'picklists' && (
            <PicklistsAiView
              initialPicklistId={targetPicklistId}
              openCreateInitially={openCreatePicklist}
              onConsumedCreateTrigger={() => setOpenCreatePicklist(false)}
              operatorName={operator.name}
              refreshSignal={refreshSignal}
              onDataMutated={handleDataMutated}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'inventory' && (
            <InventoryView
              initialLowStockOnly={inventoryLowStockOnly}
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
