import type {
  AccessoryRuleDto,
  AccessoryRuleQueryParams,
  AiConfigResponseDto,
  AiConnectionTestResultDto,
  AiReviewResultDto,
  ApplyFindingRequest,
  ArticleDto,
  ArticleQueryParams,
  CreateAccessoryRuleRequest,
  CreateArticleRequest,
  CreatePicklistItemRequest,
  CreatePicklistRequest,
  CreateTransportOrderRequest,
  DashboardDto,
  DismissFindingRequest,
  EconomyQueryParams,
  EconomySummaryDto,
  FindingResolutionResponseDto,
  HealthResponse,
  IntegrationLogsQueryParams,
  IntegrationStatusResponseDto,
  IntegrationSyncLogDto,
  KmaCheckMutationResponseDto,
  PicklistDetailDto,
  PicklistQueryParams,
  PicklistSummaryDto,
  ProblemDetails,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectQueryParams,
  RestockArticleRequest,
  RestockResponseDto,
  ReturnMaterialsRequest,
  ReturnMaterialsResponseDto,
  RunAiReviewRequest,
  SimulateIntegrationFailureRequest,
  StockMovementDto,
  StockMovementQueryParams,
  TransportOrderDto,
  TransportQueryParams,
  UpdateAiConfigRequest,
  UpdateArticleRequest,
  UpdatePicklistItemRequest,
  UpdatePicklistStatusRequest,
  UpdatePickProgressRequest,
  UpdateTransportStatusRequest,
  UpsertKmaCheckRequest,
} from '../types/api'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''

export class ApiError extends Error {
  public readonly status: number
  public readonly problem?: ProblemDetails

  constructor(message: string, status: number, problem?: ProblemDetails) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }
}

function buildQueryString(params?: object): string {
  if (!params) return ''
  const searchParams = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value))
    }
  }
  const serialized = searchParams.toString()
  return serialized ? `?${serialized}` : ''
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`
  const headers = new Headers(init?.headers)

  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }

  const response = await fetch(url, {
    ...init,
    headers,
  })

  if (!response.ok) {
    let problem: ProblemDetails | undefined
    let message = `API-fel (${response.status} ${response.statusText})`
    try {
      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('json')) {
        problem = (await response.json()) as ProblemDetails
        message = problem.detail ?? problem.title ?? message
      } else {
        const text = await response.text()
        if (text) message = text
      }
    } catch {
      // Fall back to HTTP status message
    }
    if (!problem && response.status >= 500) {
      // No structured answer: the server (or the proxy in front of it) is down or overloaded.
      message = 'Servern svarar inte just nu. Försök igen om en liten stund.'
    }
    throw new ApiError(message, response.status, problem)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export const api = {
  // System
  getHealth: () => request<HealthResponse>('/health'),

  // Dashboard
  getDashboard: () => request<DashboardDto>('/api/dashboard'),

  // Projects & KMA
  getProjects: (params?: ProjectQueryParams) =>
    request<ProjectListItemDto[]>(`/api/projects${buildQueryString(params)}`),

  getProject: (id: number) => request<ProjectDetailDto>(`/api/projects/${id}`),

  upsertProjectKmaCheck: (projectId: number, body: UpsertKmaCheckRequest) =>
    request<KmaCheckMutationResponseDto>(
      `/api/projects/${projectId}/kma-checks`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  // Articles & Stock Movements
  getArticles: (params?: ArticleQueryParams) =>
    request<ArticleDto[]>(`/api/articles${buildQueryString(params)}`),

  createArticle: (body: CreateArticleRequest) =>
    request<ArticleDto>('/api/articles', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateArticle: (id: number, body: UpdateArticleRequest) =>
    request<ArticleDto>(`/api/articles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  restockArticle: (id: number, body: RestockArticleRequest) =>
    request<RestockResponseDto>(`/api/articles/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getStockMovements: (params?: StockMovementQueryParams) =>
    request<StockMovementDto[]>(
      `/api/articles/movements${buildQueryString(params)}`,
    ),

  // Accessory Rules
  getAccessoryRules: (params?: AccessoryRuleQueryParams) =>
    request<AccessoryRuleDto[]>(
      `/api/accessory-rules${buildQueryString(params)}`,
    ),

  createAccessoryRule: (body: CreateAccessoryRuleRequest) =>
    request<AccessoryRuleDto>('/api/accessory-rules', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deleteAccessoryRule: (id: number) =>
    request<void>(`/api/accessory-rules/${id}`, {
      method: 'DELETE',
    }),

  // Picklists & Line Items
  getPicklists: (params?: PicklistQueryParams) =>
    request<PicklistSummaryDto[]>(`/api/picklists${buildQueryString(params)}`),

  getPicklist: (id: number) =>
    request<PicklistDetailDto>(`/api/picklists/${id}`),

  createPicklist: (body: CreatePicklistRequest) =>
    request<PicklistDetailDto>('/api/picklists', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  addPicklistItem: (picklistId: number, body: CreatePicklistItemRequest) =>
    request<PicklistDetailDto>(`/api/picklists/${picklistId}/items`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updatePicklistItem: (
    picklistId: number,
    itemId: number,
    body: UpdatePicklistItemRequest,
  ) =>
    request<PicklistDetailDto>(`/api/picklists/${picklistId}/items/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deletePicklistItem: (picklistId: number, itemId: number) =>
    request<PicklistDetailDto>(`/api/picklists/${picklistId}/items/${itemId}`, {
      method: 'DELETE',
    }),

  // Hybrid AI Review & Human-in-the-Loop Resolutions
  runPicklistAiReview: (picklistId: number, body?: RunAiReviewRequest) =>
    request<AiReviewResultDto>(`/api/picklists/${picklistId}/ai-review`, {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),

  applyPicklistFinding: (
    picklistId: number,
    findingId: number,
    body?: ApplyFindingRequest,
  ) =>
    request<FindingResolutionResponseDto>(
      `/api/picklists/${picklistId}/findings/${findingId}/apply`,
      {
        method: 'POST',
        body: JSON.stringify(body ?? {}),
      },
    ),

  dismissPicklistFinding: (
    picklistId: number,
    findingId: number,
    body: DismissFindingRequest,
  ) =>
    request<FindingResolutionResponseDto>(
      `/api/picklists/${picklistId}/findings/${findingId}/dismiss`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  // Workflow, Warehouse Floor Picking & Site Returns
  updatePicklistStatus: (
    picklistId: number,
    body: UpdatePicklistStatusRequest,
  ) =>
    request<PicklistDetailDto>(`/api/picklists/${picklistId}/status`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updatePickProgress: (
    picklistId: number,
    body: UpdatePickProgressRequest,
  ) =>
    request<PicklistDetailDto>(`/api/picklists/${picklistId}/pick-progress`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  returnPicklistMaterials: (
    picklistId: number,
    body: ReturnMaterialsRequest,
  ) =>
    request<ReturnMaterialsResponseDto>(
      `/api/picklists/${picklistId}/returns`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  // Transports
  getTransports: (params?: TransportQueryParams) =>
    request<TransportOrderDto[]>(`/api/transports${buildQueryString(params)}`),

  createTransport: (body: CreateTransportOrderRequest) =>
    request<TransportOrderDto>('/api/transports', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateTransportStatus: (id: number, body: UpdateTransportStatusRequest) =>
    request<TransportOrderDto>(`/api/transports/${id}/status`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Economy & CSV Export
  getEconomySummary: (params?: EconomyQueryParams) =>
    request<EconomySummaryDto>(
      `/api/economy/summary${buildQueryString({ ...params, format: 'json' })}`,
    ),

  getEconomyCsvUrl: (params?: EconomyQueryParams) =>
    `${API_BASE_URL}/api/economy/summary${buildQueryString({ ...params, format: 'csv' })}`,

  exportEconomyCsv: async (params?: EconomyQueryParams): Promise<Blob> => {
    const url = `${API_BASE_URL}/api/economy/summary${buildQueryString({ ...params, format: 'csv' })}`
    const response = await fetch(url, {
      headers: { Accept: 'text/csv' },
    })
    if (!response.ok) {
      throw new ApiError(
        `Kunde inte exportera CSV (${response.status})`,
        response.status,
      )
    }
    return response.blob()
  },

  // External Integrations & Outbox
  getIntegrationsStatus: () =>
    request<IntegrationStatusResponseDto>('/api/integrations/status'),

  getIntegrationLogs: (params?: IntegrationLogsQueryParams) =>
    request<IntegrationSyncLogDto[]>(
      `/api/integrations/logs${buildQueryString(params)}`,
    ),

  simulateIntegrationFailure: (body: SimulateIntegrationFailureRequest) =>
    request<IntegrationSyncLogDto>('/api/integrations/simulate-failure', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  retryIntegrationLog: (id: number) =>
    request<IntegrationSyncLogDto>(`/api/integrations/logs/${id}/retry`, {
      method: 'POST',
    }),

  syncProjectEconomy: (projectId: number) =>
    request<IntegrationSyncLogDto>(
      `/api/integrations/sync-economy/${projectId}`,
      {
        method: 'POST',
      },
    ),

  // Pluggable EU / Local AI Configuration
  getAiConfig: () =>
    request<AiConfigResponseDto>('/api/integrations/ai-config'),

  updateAiConfig: (body: UpdateAiConfigRequest) =>
    request<AiConfigResponseDto>('/api/integrations/ai-config', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  testAiConfig: () =>
    request<AiConnectionTestResultDto>('/api/integrations/ai-config/test', {
      method: 'POST',
    }),
}
