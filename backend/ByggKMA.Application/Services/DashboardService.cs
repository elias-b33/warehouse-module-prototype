using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class DashboardService : IDashboardService
{
    private readonly IByggKmaDbContext _db;
    private readonly ProjectEconomyCalculator _economyCalculator;

    public DashboardService(IByggKmaDbContext db, ProjectEconomyCalculator economyCalculator)
    {
        _db = db;
        _economyCalculator = economyCalculator;
    }

    public async Task<DashboardDto> GetDashboardAsync(CancellationToken cancellationToken = default)
    {
        var projects = await _db.Projects
            .AsNoTracking()
            .OrderBy(p => p.Code)
            .ToListAsync(cancellationToken);

        var articles = await _db.Articles
            .AsNoTracking()
            .Where(a => a.IsActive)
            .ToListAsync(cancellationToken);

        var picklists = await _db.Picklists
            .AsNoTracking()
            .Include(p => p.Project)
            .Include(p => p.Items)
            .Include(p => p.Findings)
            .OrderByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.Id)
            .ToListAsync(cancellationToken);

        var findings = picklists.SelectMany(p => p.Findings).ToList();

        var transports = await _db.TransportOrders
            .AsNoTracking()
            .Include(t => t.Picklist)
            .Include(t => t.Project)
            .ToListAsync(cancellationToken);

        var syncLogs = await _db.IntegrationSyncLogs
            .AsNoTracking()
            .OrderByDescending(l => l.CreatedAt)
            .ThenByDescending(l => l.Id)
            .ToListAsync(cancellationToken);

        var recentMovements = await _db.StockMovements
            .AsNoTracking()
            .Include(m => m.Article)
            .Include(m => m.Picklist)
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Take(12)
            .ToListAsync(cancellationToken);

        var economyMap = await _economyCalculator.ComputeAllAsync(null, cancellationToken);

        var lowStockAlerts = articles
            .Where(a => a.IsLowStock)
            .OrderBy(a => a.AvailableQuantity - a.MinStockLevel)
            .ThenBy(a => a.Sku)
            .Select(a => new LowStockAlertDto(
                a.Id,
                a.Sku,
                a.Name,
                a.Category,
                a.ShelfLocation,
                a.StockQuantity,
                a.ReservedQuantity,
                a.AvailableQuantity,
                a.MinStockLevel,
                a.Unit))
            .ToList();

        var projectBudgets = projects
            .Select(p =>
            {
                var econ = economyMap.GetValueOrDefault(p.Id)
                    ?? new ProjectEconomyMetrics(p.Id, p.BudgetSek, 0, 0, 0, 0, p.BudgetSek, 0, false, 0);
                return new ProjectBudgetBarDto(
                    p.Id,
                    p.Code,
                    p.Name,
                    econ.BudgetSek,
                    econ.ReservedSek,
                    econ.SpentSek,
                    econ.ReturnedSek,
                    econ.NetCostSek,
                    econ.UtilizationPercent,
                    p.KmaStatus);
            })
            .ToList();

        var kpis = new DashboardKpisDto(
            ActiveProjects: projects.Count(p => p.Status == ProjectStatus.Aktiv),
            OpenPicklists: picklists.Count(p => p.Status != PicklistStatus.Levererad),
            PicklistsAwaitingAiReview: picklists.Count(p =>
                p.AiReviewStatus == AiReviewStatus.EjGranskad &&
                p.Status != PicklistStatus.Levererad),
            OpenCriticalFindings: findings.Count(f =>
                f.ResolutionStatus == FindingResolutionStatus.Öppen &&
                f.Severity == FindingSeverity.Kritisk),
            LowStockArticleCount: lowStockAlerts.Count,
            PlannedTransports: transports.Count(t => t.Status != TransportStatus.Levererad),
            TotalBudgetSek: projectBudgets.Sum(p => p.BudgetSek),
            TotalReservedSek: projectBudgets.Sum(p => p.ReservedSek),
            TotalSpentSek: projectBudgets.Sum(p => p.SpentSek),
            TotalReturnedSek: projectBudgets.Sum(p => p.ReturnedSek),
            PendingSyncJobs: syncLogs.Count(l => l.Status == IntegrationSyncStatus.Köad),
            FailedSyncJobs: syncLogs.Count(l => l.Status == IntegrationSyncStatus.Misslyckad));

        var aiReviewLogsCount = syncLogs.Count(l => l.SystemName == IntegrationSystemName.AiTjanst);
        var distinctReviewRuns = findings
            .Select(f => f.ReviewRunId)
            .Where(r => !string.IsNullOrWhiteSpace(r))
            .Distinct()
            .Count();

        var totalReviewsRun = Math.Max(aiReviewLogsCount, distinctReviewRuns);
        var appliedFindings = findings.Where(f => f.ResolutionStatus == FindingResolutionStatus.Åtgärdad).ToList();
        var dismissedCount = findings.Count(f => f.ResolutionStatus == FindingResolutionStatus.Ignorerad);
        var criticalPrevented = appliedFindings.Count(f => f.Severity == FindingSeverity.Kritisk);
        var preventedSek = PicklistService.EstimateRiskSavingsSek(appliedFindings);
        var savedHours = Math.Round(appliedFindings.Count * 0.75m + totalReviewsRun * 0.4m, 1);

        var aiSavings = new AiSavingsStatsDto(
            totalReviewsRun,
            findings.Count,
            appliedFindings.Count,
            dismissedCount,
            criticalPrevented,
            preventedSek,
            savedHours);

        var activities = new List<ActivityItemDto>();

        foreach (var log in syncLogs.Take(10))
        {
            var isAi = log.SystemName == IntegrationSystemName.AiTjanst;
            FindingSeverity? severity = log.Status == IntegrationSyncStatus.Misslyckad
                ? FindingSeverity.Kritisk
                : isAi
                    ? FindingSeverity.Varning
                    : null;

            activities.Add(new ActivityItemDto(
                $"sync-{log.Id}",
                isAi ? "AiReview" : "IntegrationSync",
                isAi
                    ? $"AI-granskning av {log.ReferenceId}"
                    : $"{log.SystemName.ToApiString()}: {log.EventType}",
                log.ResponseMessage ?? $"Status: {log.Status}",
                log.ReferenceId,
                isAi ? "Hybrid AI-motor" : log.SystemName.ToApiString(),
                log.LastAttemptAt ?? log.CreatedAt,
                severity));
        }

        foreach (var mv in recentMovements.Where(m =>
                     m.MovementType is StockMovementType.Uttag or StockMovementType.Retur or StockMovementType.Inleverans)
                     .Take(6))
        {
            activities.Add(new ActivityItemDto(
                $"mov-{mv.Id}",
                $"Stock{mv.MovementType}",
                $"{mv.MovementType}: {mv.Article?.Sku} ({mv.QuantityDelta:+0.##;-0.##;0} {mv.Article?.Unit})",
                mv.Note ?? mv.Article?.Name ?? string.Empty,
                mv.Picklist?.PicklistNumber ?? mv.Article?.Sku,
                mv.PerformedBy,
                mv.CreatedAt,
                mv.MovementType == StockMovementType.Retur ? FindingSeverity.Förslag : null));
        }

        var recentActivity = activities
            .OrderByDescending(a => a.Timestamp)
            .Take(10)
            .ToList();

        var recentPicklists = picklists
            .Take(6)
            .Select(p => p.ToSummaryDto())
            .ToList();

        return new DashboardDto(
            kpis,
            aiSavings,
            lowStockAlerts,
            projectBudgets,
            recentActivity,
            recentPicklists);
    }
}
