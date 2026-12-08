import { WifiOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { TopBar } from './components/layout/TopBar'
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

  const handleTriggerRefresh = useCallback(() => {
    setRefreshing(true)
    setRefreshSignal((s) => s + 1)
    window.setTimeout(() => setRefreshing(false), 600)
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
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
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
          onQuickCreatePicklist={() =>
            handleNavigate({ page: 'picklists', openCreatePicklist: true })
          }
          onRefresh={handleTriggerRefresh}
          refreshing={refreshing}
        />

        {apiHealthy === false && (
          <div className="no-print border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium">
                <WifiOff className="h-4 w-4 text-red-600" />
                ByggKMA API svarar inte just nu (kontrollera att backend körs på
                port 5055).
              </span>
              <button
                type="button"
                onClick={handleTriggerRefresh}
                className="rounded-md border border-red-300 bg-white px-2.5 py-1 font-semibold text-red-800 hover:bg-red-100"
              >
                Försök igen
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1520px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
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
