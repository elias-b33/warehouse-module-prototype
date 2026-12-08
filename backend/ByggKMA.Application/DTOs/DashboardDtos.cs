using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record DashboardKpisDto(
    int ActiveProjects,
    int OpenPicklists,
    int PicklistsAwaitingAiReview,
    int OpenCriticalFindings,
    int LowStockArticleCount,
    int PlannedTransports,
    decimal TotalBudgetSek,
    decimal TotalReservedSek,
    decimal TotalSpentSek,
    decimal TotalReturnedSek,
    int PendingSyncJobs,
    int FailedSyncJobs);

public record AiSavingsStatsDto(
    int TotalReviewsRun,
    int TotalFindingsDetected,
    int FindingsApplied,
    int FindingsDismissed,
    int CriticalIssuesPrevented,
    decimal EstimatedPreventedErrorsSek,
    decimal EstimatedSavedHours);

public record LowStockAlertDto(
    int ArticleId,
    string Sku,
    string Name,
    string Category,
    string ShelfLocation,
    decimal StockQuantity,
    decimal ReservedQuantity,
    decimal AvailableQuantity,
    decimal MinStockLevel,
    string Unit);

public record ProjectBudgetBarDto(
    int ProjectId,
    string Code,
    string Name,
    decimal BudgetSek,
    decimal ReservedSek,
    decimal SpentSek,
    decimal ReturnedSek,
    decimal NetCostSek,
    decimal UtilizationPercent,
    KmaStatus KmaStatus);

public record ActivityItemDto(
    string Id,
    string Type,
    string Title,
    string Description,
    string? ReferenceId,
    string Actor,
    DateTime Timestamp,
    FindingSeverity? Severity);

public record DashboardDto(
    DashboardKpisDto Kpis,
    AiSavingsStatsDto AiSavings,
    IReadOnlyList<LowStockAlertDto> LowStockAlerts,
    IReadOnlyList<ProjectBudgetBarDto> ProjectBudgets,
    IReadOnlyList<ActivityItemDto> RecentActivity,
    IReadOnlyList<PicklistSummaryDto> RecentPicklists);
