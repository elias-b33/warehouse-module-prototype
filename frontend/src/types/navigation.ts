export type AppPage =
  | 'dashboard'
  | 'projects'
  | 'picklists'
  | 'inventory'
  | 'transports'
  | 'economy'
  | 'integrations'

export interface NavigationIntent {
  page: AppPage
  picklistId?: number
  projectId?: number
  openCreatePicklist?: boolean
  /** With openCreatePicklist: preselect this project in the create form. */
  createForProjectId?: number
  lowStockOnly?: boolean
  bookTransportPicklistId?: number
}

export interface SidebarBadges {
  openCriticalFindings: number
  openPicklists: number
  lowStockArticleCount: number
  plannedTransports: number
  failedSyncJobs: number
}
