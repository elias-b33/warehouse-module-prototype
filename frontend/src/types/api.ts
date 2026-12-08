// ============================================================================
// ByggKMA — Frontend API Types (1:1 match with docs/API_CONTRACT.md)
// ============================================================================

export type EnvironmentType =
  | 'Inomhus'
  | 'Utomhus'
  | 'MarkAnlaggning'
  | 'Blandat'

export type ProjectStatus = 'Planerad' | 'Aktiv' | 'Pausad' | 'Avslutad'

export type KmaStatus = 'Godkänd' | 'Pågår' | 'ÅtgärdKrävs'

export type KmaCategory = 'Kvalitet' | 'Miljö' | 'Arbetsmiljö'

export type KmaCheckStatus = 'Godkänd' | 'Pågår' | 'ÅtgärdKrävs'

export type ArticleEnvironmentClass = 'Inomhus' | 'Utomhus' | 'Alla'

export type EcoCertification =
  | 'BASTA'
  | 'SundaHus A'
  | 'SundaHus B'
  | 'Ej krav'

export type AccessoryRuleType =
  | 'ObligatorisktTillbehör'
  | 'RekommenderatTillbehör'
  | 'Inkompatibel'
  | 'Skyddsutrustning'

export type PicklistStatus =
  | 'Utkast'
  | 'AiGranskad'
  | 'Godkänd'
  | 'UnderPlock'
  | 'Packad'
  | 'Skickad'
  | 'Levererad'

export type AiReviewStatus =
  | 'EjGranskad'
  | 'AvvikelserHittade'
  | 'Godkänd'

export type FindingSeverity = 'Kritisk' | 'Varning' | 'Förslag'

export type FindingCategory =
  | 'SaknatTillbehör'
  | 'Dimensionskrock'
  | 'Miljöklassning'
  | 'KmaSäkerhet'
  | 'Lagersaldo'
  | 'Budget'

export type FindingSource = 'Regelmotor' | 'AI-modell' | 'Hybrid'

export type SuggestedActionType =
  | 'ADD_ARTICLE'
  | 'REPLACE_ARTICLE'
  | 'ADJUST_QTY'
  | 'INFO_ONLY'

export type FindingResolutionStatus = 'Öppen' | 'Åtgärdad' | 'Ignorerad'

export type StockMovementType =
  | 'Inleverans'
  | 'Reservation'
  | 'Uttag'
  | 'Retur'
  | 'Justering'

export type TransportStatus =
  | 'Planerad'
  | 'Lastad'
  | 'UnderTransport'
  | 'Levererad'

export type IntegrationSystemName =
  | 'Fortnox Ekonomi'
  | 'KMA-plattform'
  | 'Transport-API'
  | 'AI-tjänst'

export type IntegrationSyncStatus = 'Köad' | 'Synkad' | 'Misslyckad'

export type AiForceMode = 'Auto' | 'LocalHybrid' | 'LiveLlm'
export type AiActiveMode = 'Hybrid Lokal' | 'Live LLM'
export type IntegrationAdapterMode =
  | 'Simulerad Adapter'
  | 'Live API'
  | 'Hybrid Lokal'
export type IntegrationHealthStatus = 'Aktiv' | 'Störning' | 'Ej konfigurerad'

// ----------------------------------------------------------------------------
// System & Error Types
// ----------------------------------------------------------------------------

export interface ProblemDetails {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  errors?: Record<string, string[]>
}

export interface HealthResponse {
  status: string
  service: string
  timestamp: string
}

// ----------------------------------------------------------------------------
// Dashboard
// ----------------------------------------------------------------------------

export interface DashboardKpisDto {
  activeProjects: number
  openPicklists: number
  picklistsAwaitingAiReview: number
  openCriticalFindings: number
  lowStockArticleCount: number
  plannedTransports: number
  totalBudgetSek: number
  totalReservedSek: number
  totalSpentSek: number
  totalReturnedSek: number
  pendingSyncJobs: number
  failedSyncJobs: number
}

export interface AiSavingsStatsDto {
  totalReviewsRun: number
  totalFindingsDetected: number
  findingsApplied: number
  findingsDismissed: number
  criticalIssuesPrevented: number
  estimatedPreventedErrorsSek: number
  estimatedSavedHours: number
}

export interface LowStockAlertDto {
  articleId: number
  sku: string
  name: string
  category: string
  shelfLocation: string
  stockQuantity: number
  reservedQuantity: number
  availableQuantity: number
  minStockLevel: number
  unit: string
}

export interface ProjectBudgetBarDto {
  projectId: number
  code: string
  name: string
  budgetSek: number
  reservedSek: number
  spentSek: number
  returnedSek: number
  netCostSek: number
  utilizationPercent: number
  kmaStatus: KmaStatus
}

export interface ActivityItemDto {
  id: string
  type: string
  title: string
  description: string
  referenceId: string | null
  actor: string
  timestamp: string
  severity: FindingSeverity | null
}

export interface DashboardDto {
  kpis: DashboardKpisDto
  aiSavings: AiSavingsStatsDto
  lowStockAlerts: LowStockAlertDto[]
  projectBudgets: ProjectBudgetBarDto[]
  recentActivity: ActivityItemDto[]
  recentPicklists: PicklistSummaryDto[]
}

// ----------------------------------------------------------------------------
// Projects & KMA
// ----------------------------------------------------------------------------

export interface KmaCheckItemDto {
  id: number
  projectId: number
  category: KmaCategory
  title: string
  status: KmaCheckStatus
  responsible: string
  updatedAt: string
  linkedSafetyDoc: string | null
}

export interface ProjectListItemDto {
  id: number
  code: string
  name: string
  customer: string
  siteAddress: string
  environmentType: EnvironmentType
  kmaStatus: KmaStatus
  kmaRequirements: string
  budgetSek: number
  status: ProjectStatus
  kmaApprovedCount: number
  kmaTotalCount: number
  kmaActionRequiredCount: number
  picklistCount: number
  reservedCostSek: number
  spentCostSek: number
  returnedCostSek: number
  netCostSek: number
  remainingBudgetSek: number
}

export interface ProjectDetailDto extends ProjectListItemDto {
  kmaChecks: KmaCheckItemDto[]
  picklists: PicklistSummaryDto[]
  transports: TransportOrderDto[]
  /** SDB/PPE-requiring articles that are on this project's own picklists. */
  safetyArticles: ProjectSafetyArticleDto[]
}

export interface ProjectSafetyArticleDto {
  articleId: number
  sku: string
  name: string
  requiresSafetyDataSheet: boolean
  safetyDataSheetCode: string | null
  requiresPpe: boolean
  recommendedPpeSku: string | null
  totalQuantity: number
  unit: string
  picklistNumbers: string[]
}

export interface UpsertKmaCheckRequest {
  kmaCheckItemId?: number | null
  category?: KmaCategory
  title?: string
  status: KmaCheckStatus
  responsible?: string
  linkedSafetyDoc?: string | null
}

export interface KmaCheckMutationResponseDto {
  item: KmaCheckItemDto
  projectKmaStatus: KmaStatus
}

export interface ProjectQueryParams {
  status?: ProjectStatus
  search?: string
}

// ----------------------------------------------------------------------------
// Articles & Stock Movements
// ----------------------------------------------------------------------------

export interface ArticleDto {
  id: number
  sku: string
  name: string
  category: string
  unit: string
  unitPriceSek: number
  weightKg: number
  stockQuantity: number
  reservedQuantity: number
  availableQuantity: number
  minStockLevel: number
  isLowStock: boolean
  shelfLocation: string
  environmentClass: ArticleEnvironmentClass
  dimensionMm: string | null
  ecoCertification: EcoCertification
  requiresSafetyDataSheet: boolean
  safetyDataSheetCode: string | null
  requiresPpe: boolean
  recommendedPpeSku: string | null
  isActive: boolean
}

export interface CreateArticleRequest {
  sku: string
  name: string
  category: string
  unit: string
  unitPriceSek: number
  weightKg: number
  stockQuantity: number
  minStockLevel: number
  shelfLocation: string
  environmentClass: ArticleEnvironmentClass
  dimensionMm?: string | null
  ecoCertification: EcoCertification
  requiresSafetyDataSheet: boolean
  safetyDataSheetCode?: string | null
  requiresPpe: boolean
  recommendedPpeSku?: string | null
  performedBy?: string
}

export interface UpdateArticleRequest {
  sku: string
  name: string
  category: string
  unit: string
  unitPriceSek: number
  weightKg: number
  minStockLevel: number
  shelfLocation: string
  environmentClass: ArticleEnvironmentClass
  dimensionMm?: string | null
  ecoCertification: EcoCertification
  requiresSafetyDataSheet: boolean
  safetyDataSheetCode?: string | null
  requiresPpe: boolean
  recommendedPpeSku?: string | null
  isActive: boolean
  stockAdjustmentDelta?: number | null
  performedBy?: string
  adjustmentNote?: string | null
}

export interface RestockArticleRequest {
  quantity: number
  unitCostSek?: number | null
  performedBy: string
  note?: string | null
}

export interface StockMovementDto {
  id: number
  articleId: number
  articleSku: string
  articleName: string
  unit: string
  picklistId: number | null
  picklistNumber: string | null
  movementType: StockMovementType
  /** Change in physical stock. 0 for reservations. */
  quantityDelta: number
  /** Change in reserved quantity: + when a list is approved, − when it is released at dispatch. */
  reservedDelta: number
  resultingStock: number
  unitCostSek: number
  performedBy: string
  note: string | null
  createdAt: string
}

export interface RestockResponseDto {
  article: ArticleDto
  movement: StockMovementDto
}

export interface ArticleQueryParams {
  search?: string
  category?: string
  environmentClass?: ArticleEnvironmentClass
  lowStockOnly?: boolean
  includeInactive?: boolean
}

export interface StockMovementQueryParams {
  articleId?: number
  picklistId?: number
  movementType?: StockMovementType
  take?: number
}

// ----------------------------------------------------------------------------
// Accessory Rules
// ----------------------------------------------------------------------------

export interface AccessoryRuleDto {
  id: number
  sourceArticleId: number
  sourceArticleSku: string
  sourceArticleName: string
  requiredArticleId: number
  requiredArticleSku: string
  requiredArticleName: string
  ruleType: AccessoryRuleType
  quantityRatio: number
  minQuantity: number
  description: string
  isActive: boolean
}

export interface CreateAccessoryRuleRequest {
  sourceArticleId: number
  requiredArticleId: number
  ruleType: AccessoryRuleType
  quantityRatio: number
  minQuantity: number
  description: string
  isActive?: boolean
}

export interface AccessoryRuleQueryParams {
  sourceArticleId?: number
  activeOnly?: boolean
}

// ----------------------------------------------------------------------------
// Picklists, AI Review, Picking & Returns
// ----------------------------------------------------------------------------

export interface PicklistSummaryDto {
  id: number
  picklistNumber: string
  projectId: number
  projectCode: string
  projectName: string
  title: string
  createdBy: string
  status: PicklistStatus
  neededByDate: string
  totalWeightKg: number
  totalCostSek: number
  aiReviewStatus: AiReviewStatus
  itemCount: number
  openFindingsCount: number
  criticalFindingsCount: number
  lastAiReviewedAt: string | null
  createdAt: string
}

export interface PicklistProjectRefDto {
  id: number
  code: string
  name: string
  siteAddress: string
  environmentType: EnvironmentType
  kmaStatus: KmaStatus
  kmaRequirements: string
  budgetSek: number
  remainingBudgetSek: number
}

export interface PicklistItemDto {
  id: number
  picklistId: number
  articleId: number
  articleSku: string
  articleName: string
  category: string
  unit: string
  requestedQuantity: number
  pickedQuantity: number
  returnedQuantity: number
  unitPriceSnapshotSek: number
  unitWeightKg: number
  lineWeightKg: number
  lineCostSek: number
  shelfLocationSnapshot: string
  stockQuantity: number
  reservedQuantity: number
  availableQuantity: number
  environmentClass: ArticleEnvironmentClass
  dimensionMm: string | null
  ecoCertification: EcoCertification
  requiresSafetyDataSheet: boolean
  safetyDataSheetCode: string | null
  requiresPpe: boolean
  recommendedPpeSku: string | null
  notes: string | null
}

export interface AiReviewFindingDto {
  id: number
  picklistId: number
  reviewRunId: string
  severity: FindingSeverity
  category: FindingCategory
  source: FindingSource
  title: string
  explanation: string
  suggestedActionType: SuggestedActionType
  targetArticleId: number | null
  targetArticleSku: string | null
  targetArticleName: string | null
  replacementArticleId: number | null
  replacementArticleSku: string | null
  replacementArticleName: string | null
  suggestedQuantity: number | null
  confidence: number
  resolutionStatus: FindingResolutionStatus
  resolutionNote: string | null
  resolvedBy: string | null
  resolvedAt: string | null
}

export interface PicklistDetailDto {
  id: number
  picklistNumber: string
  projectId: number
  project: PicklistProjectRefDto
  title: string
  createdBy: string
  status: PicklistStatus
  neededByDate: string
  notes: string | null
  totalWeightKg: number
  totalCostSek: number
  aiReviewStatus: AiReviewStatus
  lastAiReviewedAt: string | null
  createdAt: string
  items: PicklistItemDto[]
  findings: AiReviewFindingDto[]
  transports: TransportOrderDto[]
  movements: StockMovementDto[]
}

export interface CreatePicklistItemRequest {
  articleId: number
  requestedQuantity: number
  notes?: string | null
}

export interface CreatePicklistRequest {
  projectId: number
  title: string
  createdBy: string
  neededByDate: string
  notes?: string | null
  items?: CreatePicklistItemRequest[]
}

export interface UpdatePicklistItemRequest {
  requestedQuantity: number
  notes?: string | null
}

export interface PicklistQueryParams {
  projectId?: number
  status?: PicklistStatus
  aiReviewStatus?: AiReviewStatus
  search?: string
}

export interface RunAiReviewRequest {
  triggeredBy?: string
  forceMode?: AiForceMode
}

export interface AiEngineMetadataDto {
  mode: AiActiveMode
  providerName: string
  modelName: string
  rulesEvaluated: number
  executionTimeMs: number
  llmUsed: boolean
  fallbackReason: string | null
}

export interface AiReviewSummaryDto {
  totalFindings: number
  criticalCount: number
  warningCount: number
  suggestionCount: number
  estimatedRiskSavingsSek: number
}

export interface AiReviewResultDto {
  picklistId: number
  reviewRunId: string
  reviewedAt: string
  aiReviewStatus: AiReviewStatus
  engineMetadata: AiEngineMetadataDto
  summary: AiReviewSummaryDto
  findings: AiReviewFindingDto[]
  picklist: PicklistDetailDto
}

export interface ApplyFindingRequest {
  resolvedBy?: string
  resolutionNote?: string | null
}

export interface DismissFindingRequest {
  resolutionNote: string
  resolvedBy: string
}

export interface FindingResolutionResponseDto {
  finding: AiReviewFindingDto
  picklist: PicklistDetailDto
  actionSummary: string
}

export interface UpdatePicklistStatusRequest {
  targetStatus: PicklistStatus
  performedBy: string
  note?: string | null
  overrideOpenCriticalFindings?: boolean
}

export interface PickProgressItemInput {
  picklistItemId: number
  pickedQuantity: number
  notes?: string | null
}

export interface UpdatePickProgressRequest {
  performedBy: string
  items: PickProgressItemInput[]
}

export interface ReturnItemInput {
  picklistItemId: number
  returnQuantity: number
  note?: string | null
}

export interface ReturnMaterialsRequest {
  performedBy: string
  reason?: string | null
  items: ReturnItemInput[]
}

export interface ReturnMaterialsResponseDto {
  picklist: PicklistDetailDto
  creditedAmountSek: number
  movements: StockMovementDto[]
  syncLog: IntegrationSyncLogDto
}

// ----------------------------------------------------------------------------
// Transport Orders
// ----------------------------------------------------------------------------

export interface TransportOrderDto {
  id: number
  transportNumber: string
  picklistId: number
  picklistNumber: string
  picklistTitle: string
  projectId: number
  projectCode: string
  projectName: string
  vehicleName: string
  vehicleMaxWeightKg: number
  driverName: string
  plannedDate: string
  deliveryAddress: string
  status: TransportStatus
  totalWeightKg: number
  weightUtilizationPercent: number
  isOverweight: boolean
  recipientSignature: string | null
  deliveredAt: string | null
}

export interface CreateTransportOrderRequest {
  picklistId: number
  vehicleName: string
  vehicleMaxWeightKg: number
  driverName: string
  plannedDate: string
  deliveryAddress?: string | null
}

export interface UpdateTransportStatusRequest {
  targetStatus: TransportStatus
  performedBy: string
  recipientSignature?: string | null
  note?: string | null
}

export interface TransportQueryParams {
  status?: TransportStatus
  projectId?: number
}

// ----------------------------------------------------------------------------
// Economy
// ----------------------------------------------------------------------------

export interface EconomyTotalsDto {
  totalBudgetSek: number
  totalReservedSek: number
  totalSpentSek: number
  totalReturnedSek: number
  netCostSek: number
  remainingBudgetSek: number
  overallUtilizationPercent: number
}

export interface ProjectEconomyDetailDto {
  projectId: number
  code: string
  name: string
  customer: string
  status: ProjectStatus
  kmaStatus: KmaStatus
  budgetSek: number
  reservedSek: number
  spentSek: number
  returnedSek: number
  netCostSek: number
  remainingBudgetSek: number
  utilizationPercent: number
  isOverBudget: boolean
  picklistCount: number
  lastFortnoxSyncAt: string | null
  /** Last successful "ProjectEconomySync" (cost summary) sent to Fortnox. */
  lastProjectSummarySyncAt?: string | null
  /** True when current figures differ from what was last sent to Fortnox. */
  hasUnsyncedChanges?: boolean
}

export interface CategoryCostDto {
  category: string
  spentSek: number
  returnedSek: number
  netCostSek: number
  sharePercent: number
}

export interface EconomyTransactionDto {
  movementId: number
  createdAt: string
  projectCode: string
  projectName: string
  picklistNumber: string | null
  articleSku: string
  articleName: string
  movementType: StockMovementType
  quantityDelta: number
  amountSek: number
  performedBy: string
}

export interface EconomySummaryDto {
  totals: EconomyTotalsDto
  projects: ProjectEconomyDetailDto[]
  costByCategory: CategoryCostDto[]
  recentTransactions: EconomyTransactionDto[]
}

export interface EconomyQueryParams {
  projectId?: number
}

// ----------------------------------------------------------------------------
// Integrations & Outbox
// ----------------------------------------------------------------------------

export interface AiEngineStatusDto {
  activeMode: AiActiveMode
  provider: string
  model: string
  isLiveLlmConfigured: boolean
  deterministicRulesCount: number
  description: string
}

export interface IntegrationProviderHealthDto {
  systemName: IntegrationSystemName
  mode: IntegrationAdapterMode
  status: IntegrationHealthStatus
  endpointHint: string
  totalSynced: number
  queuedCount: number
  failedCount: number
  lastSyncAt: string | null
  simulatedFailureEnabled: boolean
}

export interface IntegrationStatusResponseDto {
  aiEngine: AiEngineStatusDto
  providers: IntegrationProviderHealthDto[]
}

export interface IntegrationSyncLogDto {
  id: number
  systemName: IntegrationSystemName
  eventType: string
  referenceId: string
  status: IntegrationSyncStatus
  attempts: number
  payloadJson: string
  responseMessage: string | null
  createdAt: string
  lastAttemptAt: string | null
}

export interface IntegrationLogsQueryParams {
  systemName?: IntegrationSystemName
  status?: IntegrationSyncStatus
  take?: number
}

export interface SimulateIntegrationFailureRequest {
  systemName: IntegrationSystemName
  eventType?: string
  referenceId?: string
  errorMessage?: string
}

export interface AiPresetDto {
  id: string
  label: string
  providerName: string
  defaultBaseUrl: string
  defaultModel: string
  recommendedModels: string[]
  requiresApiKey: boolean
  dataResidency: string
  complianceNote: string
}

export interface AiConfigResponseDto {
  presetId: string
  providerName: string
  baseUrl: string
  model: string
  hasApiKey: boolean
  requiresApiKey: boolean
  dataResidency: string
  timeoutSeconds: number
  isLiveLlmEnabled: boolean
  presets: AiPresetDto[]
}

export interface UpdateAiConfigRequest {
  presetId: string
  providerName?: string | null
  baseUrl?: string | null
  model?: string | null
  apiKey?: string | null
  clearApiKey?: boolean
  timeoutSeconds?: number | null
}

export interface AiConnectionTestResultDto {
  success: boolean
  message: string
  latencyMs: number
  discoveredModels: string[]
}
