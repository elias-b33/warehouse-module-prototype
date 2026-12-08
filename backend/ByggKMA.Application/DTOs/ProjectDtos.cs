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
    IReadOnlyList<TransportOrderDto> Transports);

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
