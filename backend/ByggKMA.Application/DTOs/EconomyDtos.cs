using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record EconomyTotalsDto(
    decimal TotalBudgetSek,
    decimal TotalReservedSek,
    decimal TotalSpentSek,
    decimal TotalReturnedSek,
    decimal NetCostSek,
    decimal RemainingBudgetSek,
    decimal OverallUtilizationPercent);

public record ProjectEconomyDetailDto(
    int ProjectId,
    string Code,
    string Name,
    string Customer,
    ProjectStatus Status,
    KmaStatus KmaStatus,
    decimal BudgetSek,
    decimal ReservedSek,
    decimal SpentSek,
    decimal ReturnedSek,
    decimal NetCostSek,
    decimal RemainingBudgetSek,
    decimal UtilizationPercent,
    bool IsOverBudget,
    int PicklistCount,
    DateTime? LastFortnoxSyncAt,
    DateTime? LastProjectSummarySyncAt = null,
    bool HasUnsyncedChanges = false);

public record CategoryCostDto(
    string Category,
    decimal SpentSek,
    decimal ReturnedSek,
    decimal NetCostSek,
    decimal SharePercent);

public record EconomyTransactionDto(
    int MovementId,
    DateTime CreatedAt,
    string ProjectCode,
    string ProjectName,
    string? PicklistNumber,
    string ArticleSku,
    string ArticleName,
    StockMovementType MovementType,
    decimal QuantityDelta,
    decimal AmountSek,
    string PerformedBy);

public record EconomySummaryDto(
    EconomyTotalsDto Totals,
    IReadOnlyList<ProjectEconomyDetailDto> Projects,
    IReadOnlyList<CategoryCostDto> CostByCategory,
    IReadOnlyList<EconomyTransactionDto> RecentTransactions);
