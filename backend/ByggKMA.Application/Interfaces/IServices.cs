using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.Interfaces;

public interface IDashboardService
{
    Task<DashboardDto> GetDashboardAsync(CancellationToken cancellationToken = default);
}

public interface IProjectService
{
    Task<IReadOnlyList<ProjectListItemDto>> GetProjectsAsync(
        ProjectStatus? status,
        string? search,
        CancellationToken cancellationToken = default);

    Task<ProjectDetailDto> GetProjectByIdAsync(int id, CancellationToken cancellationToken = default);

    Task<KmaCheckMutationResponseDto> UpsertKmaCheckAsync(
        int projectId,
        UpsertKmaCheckRequest request,
        CancellationToken cancellationToken = default);
}

public interface IArticleService
{
    Task<IReadOnlyList<ArticleDto>> GetArticlesAsync(
        string? search,
        string? category,
        ArticleEnvironmentClass? environmentClass,
        bool? lowStockOnly,
        bool? includeInactive,
        CancellationToken cancellationToken = default);

    Task<ArticleDto> CreateArticleAsync(CreateArticleRequest request, CancellationToken cancellationToken = default);

    Task<ArticleDto> UpdateArticleAsync(int id, UpdateArticleRequest request, CancellationToken cancellationToken = default);

    Task<RestockResponseDto> RestockArticleAsync(
        int id,
        RestockArticleRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StockMovementDto>> GetMovementsAsync(
        int? articleId,
        int? picklistId,
        StockMovementType? movementType,
        int take = 50,
        CancellationToken cancellationToken = default);
}

public interface IAccessoryRuleService
{
    Task<IReadOnlyList<AccessoryRuleDto>> GetRulesAsync(
        int? sourceArticleId,
        bool? activeOnly,
        CancellationToken cancellationToken = default);

    Task<AccessoryRuleDto> CreateRuleAsync(
        CreateAccessoryRuleRequest request,
        CancellationToken cancellationToken = default);

    Task DeleteRuleAsync(int id, CancellationToken cancellationToken = default);
}

public interface IPicklistService
{
    Task<IReadOnlyList<PicklistSummaryDto>> GetPicklistsAsync(
        int? projectId,
        PicklistStatus? status,
        AiReviewStatus? aiReviewStatus,
        string? search,
        CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> GetPicklistByIdAsync(int id, CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> CreatePicklistAsync(
        CreatePicklistRequest request,
        CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> AddItemAsync(
        int picklistId,
        CreatePicklistItemRequest request,
        CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> UpdateItemAsync(
        int picklistId,
        int itemId,
        UpdatePicklistItemRequest request,
        CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> DeleteItemAsync(
        int picklistId,
        int itemId,
        CancellationToken cancellationToken = default);

    Task<AiReviewResultDto> RunAiReviewAsync(
        int picklistId,
        RunAiReviewRequest? request,
        CancellationToken cancellationToken = default);

    Task<FindingResolutionResponseDto> ApplyFindingAsync(
        int picklistId,
        int findingId,
        ApplyFindingRequest? request,
        CancellationToken cancellationToken = default);

    Task<FindingResolutionResponseDto> DismissFindingAsync(
        int picklistId,
        int findingId,
        DismissFindingRequest request,
        CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> UpdateStatusAsync(
        int picklistId,
        UpdatePicklistStatusRequest request,
        CancellationToken cancellationToken = default);

    Task<PicklistDetailDto> UpdatePickProgressAsync(
        int picklistId,
        UpdatePickProgressRequest request,
        CancellationToken cancellationToken = default);

    Task<ReturnMaterialsResponseDto> ReturnMaterialsAsync(
        int picklistId,
        ReturnMaterialsRequest request,
        CancellationToken cancellationToken = default);

    Task EnsureDispatchedForDeliveryAsync(
        int picklistId,
        string performedBy,
        string? note,
        CancellationToken cancellationToken = default);
}

public interface ITransportService
{
    Task<IReadOnlyList<TransportOrderDto>> GetTransportsAsync(
        TransportStatus? status,
        int? projectId,
        CancellationToken cancellationToken = default);

    Task<TransportOrderDto> CreateTransportAsync(
        CreateTransportOrderRequest request,
        CancellationToken cancellationToken = default);

    Task<TransportOrderDto> UpdateStatusAsync(
        int id,
        UpdateTransportStatusRequest request,
        CancellationToken cancellationToken = default);
}

public interface IEconomyService
{
    Task<EconomySummaryDto> GetSummaryAsync(
        int? projectId,
        CancellationToken cancellationToken = default);

    Task<byte[]> ExportCsvAsync(
        int? projectId,
        CancellationToken cancellationToken = default);
}

public interface IIntegrationService
{
    Task<IntegrationStatusResponseDto> GetStatusAsync(CancellationToken cancellationToken = default);

    Task<IReadOnlyList<IntegrationSyncLogDto>> GetLogsAsync(
        IntegrationSystemName? systemName,
        IntegrationSyncStatus? status,
        int take = 100,
        CancellationToken cancellationToken = default);

    Task<IntegrationSyncLogDto> EnqueueAndDispatchAsync(
        IntegrationSystemName systemName,
        string eventType,
        string referenceId,
        object payload,
        CancellationToken cancellationToken = default);

    Task<IntegrationSyncLogDto> LogDirectSyncAsync(
        IntegrationSystemName systemName,
        string eventType,
        string referenceId,
        object payload,
        IntegrationSyncStatus status,
        string responseMessage,
        CancellationToken cancellationToken = default);

    Task<IntegrationSyncLogDto> SimulateFailureAsync(
        SimulateIntegrationFailureRequest request,
        CancellationToken cancellationToken = default);

    Task<IntegrationSyncLogDto> RetryLogAsync(
        int logId,
        CancellationToken cancellationToken = default);

    Task<IntegrationSyncLogDto> SyncProjectEconomyAsync(
        int projectId,
        CancellationToken cancellationToken = default);

    AiConfigResponseDto GetAiConfig();

    Task<AiConfigResponseDto> UpdateAiConfigAsync(
        UpdateAiConfigRequest request,
        CancellationToken cancellationToken = default);

    Task<AiConnectionTestResultDto> TestAiConnectionAsync(
        CancellationToken cancellationToken = default);
}
