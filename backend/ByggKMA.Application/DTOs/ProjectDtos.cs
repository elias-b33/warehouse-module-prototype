using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record KmaCheckItemDto(
    int Id,
    int ProjectId,
    KmaCategory Category,
    string Title,
    KmaCheckStatus Status,
    string Responsible,
    DateTime UpdatedAt,
    string? LinkedSafetyDoc);

public record ProjectListItemDto(
    int Id,
    string Code,
    string Name,
    string Customer,
    string SiteAddress,
    EnvironmentType EnvironmentType,
    KmaStatus KmaStatus,
    string KmaRequirements,
    decimal BudgetSek,
    ProjectStatus Status,
    int KmaApprovedCount,
    int KmaTotalCount,
    int KmaActionRequiredCount,
    int PicklistCount,
    decimal ReservedCostSek,
    decimal SpentCostSek,
    decimal ReturnedCostSek,
    decimal NetCostSek,
    decimal RemainingBudgetSek);

public record ProjectDetailDto(
    int Id,
    string Code,
    string Name,
    string Customer,
    string SiteAddress,
    EnvironmentType EnvironmentType,
    KmaStatus KmaStatus,
    string KmaRequirements,
    decimal BudgetSek,
    ProjectStatus Status,
    int KmaApprovedCount,
    int KmaTotalCount,
    int KmaActionRequiredCount,
    int PicklistCount,
    decimal ReservedCostSek,
    decimal SpentCostSek,
    decimal ReturnedCostSek,
    decimal NetCostSek,
    decimal RemainingBudgetSek,
    IReadOnlyList<KmaCheckItemDto> KmaChecks,
    IReadOnlyList<PicklistSummaryDto> Picklists,
    IReadOnlyList<TransportOrderDto> Transports,
    IReadOnlyList<ProjectSafetyArticleDto> SafetyArticles);

/// <summary>
/// An article on one of the project's picklists that requires a safety data sheet (SDB)
/// and/or personal protective equipment (PPE). Lets the site see exactly which
/// documents and protection the delivered material demands.
/// </summary>
public record ProjectSafetyArticleDto(
    int ArticleId,
    string Sku,
    string Name,
    bool RequiresSafetyDataSheet,
    string? SafetyDataSheetCode,
    bool RequiresPpe,
    string? RecommendedPpeSku,
    decimal TotalQuantity,
    string Unit,
    IReadOnlyList<string> PicklistNumbers);

public record UpsertKmaCheckRequest(
    int? KmaCheckItemId,
    KmaCategory? Category,
    string? Title,
    KmaCheckStatus Status,
    string? Responsible,
    string? LinkedSafetyDoc);

public record KmaCheckMutationResponseDto(
    KmaCheckItemDto Item,
    KmaStatus ProjectKmaStatus);
