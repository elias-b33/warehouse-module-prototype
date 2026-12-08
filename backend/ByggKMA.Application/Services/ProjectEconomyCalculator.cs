using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public record ProjectEconomyMetrics(
    int ProjectId,
    decimal BudgetSek,
    decimal ReservedSek,
    decimal SpentSek,
    decimal ReturnedSek,
    decimal NetCostSek,
    decimal RemainingBudgetSek,
    decimal UtilizationPercent,
    bool IsOverBudget,
    int PicklistCount);

public class ProjectEconomyCalculator
{
    private readonly IByggKmaDbContext _db;

    public ProjectEconomyCalculator(IByggKmaDbContext db)
    {
        _db = db;
    }

    public async Task<Dictionary<int, ProjectEconomyMetrics>> ComputeAllAsync(
        int? filterProjectId = null,
        CancellationToken cancellationToken = default)
    {
        var projectsQuery = _db.Projects.AsNoTracking();
        if (filterProjectId.HasValue)
        {
            projectsQuery = projectsQuery.Where(p => p.Id == filterProjectId.Value);
        }

        var projects = await projectsQuery.ToListAsync(cancellationToken);
        var projectIds = projects.Select(p => p.Id).ToHashSet();

        var picklists = await _db.Picklists
            .AsNoTracking()
            .Where(p => projectIds.Contains(p.ProjectId))
            .Select(p => new { p.Id, p.ProjectId, p.Status, p.TotalCostSek })
            .ToListAsync(cancellationToken);

        var movements = await _db.StockMovements
            .AsNoTracking()
            .Where(m => m.PicklistId != null &&
                        (m.MovementType == StockMovementType.Uttag || m.MovementType == StockMovementType.Retur))
            .Join(
                _db.Picklists.AsNoTracking().Where(p => projectIds.Contains(p.ProjectId)),
                m => m.PicklistId,
                p => (int?)p.Id,
                (m, p) => new { p.ProjectId, m.MovementType, m.QuantityDelta, m.UnitCostSek })
            .ToListAsync(cancellationToken);

        var result = new Dictionary<int, ProjectEconomyMetrics>(projects.Count);

        foreach (var project in projects)
        {
            var projectPicklists = picklists.Where(p => p.ProjectId == project.Id).ToList();
            var reservedSek = Math.Round(
                projectPicklists
                    .Where(p => p.Status is PicklistStatus.Godkänd or PicklistStatus.UnderPlock or PicklistStatus.Packad)
                    .Sum(p => p.TotalCostSek),
                2);

            var projectMovements = movements.Where(m => m.ProjectId == project.Id).ToList();
            var spentSek = Math.Round(
                projectMovements
                    .Where(m => m.MovementType == StockMovementType.Uttag)
                    .Sum(m => Math.Abs(m.QuantityDelta) * m.UnitCostSek),
                2);

            var returnedSek = Math.Round(
                projectMovements
                    .Where(m => m.MovementType == StockMovementType.Retur)
                    .Sum(m => Math.Abs(m.QuantityDelta) * m.UnitCostSek),
                2);

            var netCostSek = Math.Round(spentSek - returnedSek, 2);
            var remainingBudgetSek = Math.Round(project.BudgetSek - netCostSek - reservedSek, 2);
            var utilizationPercent = project.BudgetSek > 0m
                ? Math.Round(((netCostSek + reservedSek) / project.BudgetSek) * 100m, 1)
                : 0m;

            result[project.Id] = new ProjectEconomyMetrics(
                project.Id,
                project.BudgetSek,
                reservedSek,
                spentSek,
                returnedSek,
                netCostSek,
                remainingBudgetSek,
                utilizationPercent,
                remainingBudgetSek < 0m,
                projectPicklists.Count);
        }

        return result;
    }

    public async Task<ProjectEconomyMetrics> ComputeForProjectAsync(
        int projectId,
        CancellationToken cancellationToken = default)
    {
        var dict = await ComputeAllAsync(projectId, cancellationToken);
        return dict.TryGetValue(projectId, out var metrics)
            ? metrics
            : new ProjectEconomyMetrics(projectId, 0m, 0m, 0m, 0m, 0m, 0m, 0m, false, 0);
    }
}
