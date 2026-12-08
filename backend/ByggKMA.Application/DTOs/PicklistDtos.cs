using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record PicklistSummaryDto(
    int Id,
    string PicklistNumber,
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    string Title,
    string CreatedBy,
    PicklistStatus Status,
    DateTime NeededByDate,
    decimal TotalWeightKg,
    decimal TotalCostSek,
    AiReviewStatus AiReviewStatus,
    int ItemCount,
    int OpenFindingsCount,
    int CriticalFindingsCount,
    DateTime? LastAiReviewedAt,
    DateTime CreatedAt);

public record PicklistProjectRefDto(
    int Id,
    string Code,
    string Name,
    string SiteAddress,
    EnvironmentType EnvironmentType,
    KmaStatus KmaStatus,
    string KmaRequirements,
    decimal BudgetSek,
    decimal RemainingBudgetSek);

public record PicklistItemDto(
    int Id,
    int PicklistId,
    int ArticleId,
    string ArticleSku,
    string ArticleName,
    string Category,
    string Unit,
    decimal RequestedQuantity,
    decimal PickedQuantity,
    decimal ReturnedQuantity,
    decimal UnitPriceSnapshotSek,
    decimal UnitWeightKg,
    decimal LineWeightKg,
    decimal LineCostSek,
    string ShelfLocationSnapshot,
    decimal StockQuantity,
    decimal ReservedQuantity,
    decimal AvailableQuantity,
    ArticleEnvironmentClass EnvironmentClass,
    string? DimensionMm,
    EcoCertification EcoCertification,
    bool RequiresSafetyDataSheet,
    string? SafetyDataSheetCode,
    bool RequiresPpe,
    string? RecommendedPpeSku,
    string? Notes);

public record AiReviewFindingDto(
    int Id,
    int PicklistId,
    string ReviewRunId,
    FindingSeverity Severity,
    FindingCategory Category,
    FindingSource Source,
    string Title,
    string Explanation,
    SuggestedActionType SuggestedActionType,
    int? TargetArticleId,
    string? TargetArticleSku,
    string? TargetArticleName,
    int? ReplacementArticleId,
    string? ReplacementArticleSku,
    string? ReplacementArticleName,
    decimal? SuggestedQuantity,
    decimal Confidence,
    FindingResolutionStatus ResolutionStatus,
    string? ResolutionNote,
    string? ResolvedBy,
    DateTime? ResolvedAt);

public record PicklistDetailDto(
    int Id,
    string PicklistNumber,
    int ProjectId,
    PicklistProjectRefDto Project,
    string Title,
    string CreatedBy,
    PicklistStatus Status,
    DateTime NeededByDate,
    string? Notes,
    decimal TotalWeightKg,
    decimal TotalCostSek,
    AiReviewStatus AiReviewStatus,
    DateTime? LastAiReviewedAt,
    DateTime CreatedAt,
    IReadOnlyList<PicklistItemDto> Items,
    IReadOnlyList<AiReviewFindingDto> Findings,
    IReadOnlyList<TransportOrderDto> Transports,
    IReadOnlyList<StockMovementDto> Movements);

public record CreatePicklistItemRequest(
    int ArticleId,
    decimal RequestedQuantity,
    string? Notes);

public record CreatePicklistRequest(
    int ProjectId,
    string Title,
    string CreatedBy,
    DateTime NeededByDate,
    string? Notes,
    IReadOnlyList<CreatePicklistItemRequest>? Items);

public record UpdatePicklistItemRequest(
    decimal RequestedQuantity,
    string? Notes);

public record UpdatePicklistStatusRequest(
    PicklistStatus TargetStatus,
    string PerformedBy,
    string? Note,
    bool OverrideOpenCriticalFindings = false);

public record PickProgressItemInput(
    int PicklistItemId,
    decimal PickedQuantity,
    string? Notes);

public record UpdatePickProgressRequest(
    string PerformedBy,
    IReadOnlyList<PickProgressItemInput> Items);

public record ReturnItemInput(
    int PicklistItemId,
    decimal ReturnQuantity,
    string? Note);

public record ReturnMaterialsRequest(
    string PerformedBy,
    string? Reason,
    IReadOnlyList<ReturnItemInput> Items);

public record ReturnMaterialsResponseDto(
    PicklistDetailDto Picklist,
    decimal CreditedAmountSek,
    IReadOnlyList<StockMovementDto> Movements,
    IntegrationSyncLogDto SyncLog);
