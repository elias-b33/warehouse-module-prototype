import type { AppPage } from '../types/navigation'

/**
 * Tiny hash router so that every page has a real address:
 *   #/oversikt, #/projekt/2, #/plocklistor/1, #/lager?lagt-saldo, …
 * Refresh keeps you where you were, the browser's back/forward buttons work,
 * and links can be shared with colleagues.
 */

export interface AppRoute {
  page: AppPage
  /** Selected record on pages that have one (project or picklist id). */
  id?: number
  /** Inventory: only show articles under the reorder point. */
  lowStock?: boolean
}

const PAGE_SLUGS: Record<AppPage, string> = {
  dashboard: 'oversikt',
  projects: 'projekt',
  picklists: 'plocklistor',
  inventory: 'lager',
  transports: 'transporter',
  economy: 'ekonomi',
  integrations: 'integrationer',
}

export const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Översikt',
  projects: 'Projekt & KMA',
  picklists: 'Plocklistor',
  inventory: 'Lager & artiklar',
  transports: 'Transporter',
  economy: 'Ekonomi',
  integrations: 'Integrationer',
}

const SLUG_TO_PAGE = Object.fromEntries(
  Object.entries(PAGE_SLUGS).map(([page, slug]) => [slug, page as AppPage]),
) as Record<string, AppPage>

const LOW_STOCK_FLAG = 'lagt-saldo'

export function parseHash(hash: string): AppRoute {
  const raw = hash.replace(/^#\/?/, '')
  const [path, query = ''] = raw.split('?')
  const [slug = '', idPart] = path.split('/').filter(Boolean)
  const page = SLUG_TO_PAGE[decodeURIComponent(slug).toLowerCase()] ?? 'dashboard'

  const route: AppRoute = { page }
  if (idPart && (page === 'projects' || page === 'picklists')) {
    const id = Number.parseInt(idPart, 10)
    if (Number.isFinite(id) && id > 0) route.id = id
  }
  if (page === 'inventory' && query.split('&').includes(LOW_STOCK_FLAG)) {
    route.lowStock = true
  }
  return route
}

export function buildHash(route: AppRoute): string {
  let hash = `#/${PAGE_SLUGS[route.page]}`
  if (route.id !== undefined && (route.page === 'projects' || route.page === 'picklists')) {
    hash += `/${route.id}`
  }
  if (route.page === 'inventory' && route.lowStock) {
    hash += `?${LOW_STOCK_FLAG}`
  }
  return hash
}

export function routesEqual(a: AppRoute, b: AppRoute): boolean {
  return buildHash(a) === buildHash(b)
}
