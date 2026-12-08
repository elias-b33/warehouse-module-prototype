using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class ProjectService : IProjectService
{
    private readonly IByggKmaDbContext _db;
    private readonly ProjectEconomyCalculator _economyCalculator;
    private readonly IIntegrationService _integrationService;

    public ProjectService(
        IByggKmaDbContext db,
        ProjectEconomyCalculator economyCalculator,
        IIntegrationService integrationService)
    {
        _db = db;
        _economyCalculator = economyCalculator;
        _integrationService = integrationService;
    }

    public async Task<IReadOnlyList<ProjectListItemDto>> GetProjectsAsync(
        ProjectStatus? status,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var query = _db.Projects
            .AsNoTracking()
            .Include(p => p.KmaChecks)
            .AsQueryable();

        if (status.HasValue)
        {
            query = query.Where(p => p.Status == status.Value);
        }

        var projects = await query
            .OrderBy(p => p.Code)
            .ToListAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            projects = projects
                .Where(p =>
                    p.Code.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    p.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    p.Customer.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    p.SiteAddress.Contains(term, StringComparison.OrdinalIgnoreCase))
                .ToList();
        }

        var economyMap = await _economyCalculator.ComputeAllAsync(null, cancellationToken);

        return projects.Select(p =>
        {
            var econ = economyMap.GetValueOrDefault(p.Id)
                ?? new ProjectEconomyMetrics(p.Id, p.BudgetSek, 0, 0, 0, 0, p.BudgetSek, 0, false, 0);

            return new ProjectListItemDto(
                p.Id,
                p.Code,
                p.Name,
                p.Customer,
                p.SiteAddress,
                p.EnvironmentType,
                p.KmaStatus,
                p.KmaRequirements,
                p.BudgetSek,
                p.Status,
                p.KmaChecks.Count(c => c.Status == KmaCheckStatus.Godkänd),
                p.KmaChecks.Count,
                p.KmaChecks.Count(c => c.Status == KmaCheckStatus.ÅtgärdKrävs),
                econ.PicklistCount,
                econ.ReservedSek,
                econ.SpentSek,
                econ.ReturnedSek,
                econ.NetCostSek,
                econ.RemainingBudgetSek);
        }).ToList();
    }

    public async Task<ProjectDetailDto> GetProjectByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        var project = await _db.Projects
            .AsNoTracking()
            .Include(p => p.KmaChecks)
            .Include(p => p.Picklists)
                .ThenInclude(pl => pl.Items)
                    .ThenInclude(i => i.Article)
            .Include(p => p.Picklists)
                .ThenInclude(pl => pl.Findings)
            .Include(p => p.TransportOrders)
                .ThenInclude(t => t.Picklist)
            .FirstOrDefaultAsync(p => p.Id == id, cancellationToken)
            ?? throw new NotFoundException($"Projekt med ID {id} hittades inte.");

        var econ = await _economyCalculator.ComputeForProjectAsync(id, cancellationToken);

        foreach (var pl in project.Picklists)
        {
            pl.Project = project;
        }

        foreach (var tr in project.TransportOrders)
        {
            tr.Project = project;
        }

        return new ProjectDetailDto(
            project.Id,
            project.Code,
            project.Name,
            project.Customer,
            project.SiteAddress,
            project.EnvironmentType,
            project.KmaStatus,
            project.KmaRequirements,
            project.BudgetSek,
            project.Status,
            project.KmaChecks.Count(c => c.Status == KmaCheckStatus.Godkänd),
            project.KmaChecks.Count,
            project.KmaChecks.Count(c => c.Status == KmaCheckStatus.ÅtgärdKrävs),
            econ.PicklistCount,
            econ.ReservedSek,
            econ.SpentSek,
            econ.ReturnedSek,
            econ.NetCostSek,
            econ.RemainingBudgetSek,
            project.KmaChecks.OrderBy(c => c.Category).ThenBy(c => c.Id).Select(c => c.ToDto()).ToList(),
            project.Picklists.OrderByDescending(pl => pl.CreatedAt).Select(pl => pl.ToSummaryDto()).ToList(),
            project.TransportOrders.OrderByDescending(t => t.PlannedDate).Select(t => t.ToDto()).ToList(),
            BuildSafetyArticles(project));
    }

    /// <summary>
    /// Collects the SDB/PPE-requiring articles that are actually on this project's picklists
    /// (net of returns), so the project page never shows unrelated catalogue items.
    /// </summary>
    private static IReadOnlyList<ProjectSafetyArticleDto> BuildSafetyArticles(Project project)
    {
        return project.Picklists
            .SelectMany(pl => pl.Items.Select(item => (Picklist: pl, Item: item)))
            .Where(x => x.Item.Article is not null &&
                        (x.Item.Article.RequiresSafetyDataSheet || x.Item.Article.RequiresPpe) &&
                        x.Item.RequestedQuantity - x.Item.ReturnedQuantity > 0)
            .GroupBy(x => x.Item.ArticleId)
            .Select(g =>
            {
                var article = g.First().Item.Article!;
                return new ProjectSafetyArticleDto(
                    article.Id,
                    article.Sku,
                    article.Name,
                    article.RequiresSafetyDataSheet,
                    article.SafetyDataSheetCode,
                    article.RequiresPpe,
                    article.RecommendedPpeSku,
                    g.Sum(x => x.Item.RequestedQuantity - x.Item.ReturnedQuantity),
                    article.Unit,
                    g.Select(x => x.Picklist.PicklistNumber).Distinct().OrderBy(n => n).ToList());
            })
            .OrderBy(a => a.Sku, StringComparer.Ordinal)
            .ToList();
    }

    public async Task<KmaCheckMutationResponseDto> UpsertKmaCheckAsync(
        int projectId,
        UpsertKmaCheckRequest request,
        CancellationToken cancellationToken = default)
    {
        var project = await _db.Projects
            .Include(p => p.KmaChecks)
            .FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken)
            ?? throw new NotFoundException($"Projekt med ID {projectId} hittades inte.");

        KmaCheckItem checkItem;
        string eventType;

        if (request.KmaCheckItemId.HasValue)
        {
            checkItem = project.KmaChecks.FirstOrDefault(c => c.Id == request.KmaCheckItemId.Value)
                ?? throw new NotFoundException(
                    $"KMA-kontrollpunkt med ID {request.KmaCheckItemId.Value} hittades inte i projekt {project.Code}.");

            checkItem.Status = request.Status;
            if (request.Category.HasValue) checkItem.Category = request.Category.Value;
            if (!string.IsNullOrWhiteSpace(request.Title)) checkItem.Title = request.Title.Trim();
            if (!string.IsNullOrWhiteSpace(request.Responsible)) checkItem.Responsible = request.Responsible.Trim();
            if (request.LinkedSafetyDoc is not null)
            {
                checkItem.LinkedSafetyDoc = string.IsNullOrWhiteSpace(request.LinkedSafetyDoc)
                    ? null
                    : request.LinkedSafetyDoc.Trim();
            }

            checkItem.UpdatedAt = DateTime.UtcNow;
            eventType = "KmaCheckUpdated";
        }
        else
        {
            if (string.IsNullOrWhiteSpace(request.Title))
            {
                throw new BusinessRuleException("Titel krävs när en ny KMA-kontrollpunkt skapas.");
            }

            checkItem = new KmaCheckItem
            {
                ProjectId = project.Id,
                Category = request.Category ?? KmaCategory.Kvalitet,
                Title = request.Title.Trim(),
                Status = request.Status,
                Responsible = string.IsNullOrWhiteSpace(request.Responsible) ? "KMA-ansvarig" : request.Responsible.Trim(),
                LinkedSafetyDoc = string.IsNullOrWhiteSpace(request.LinkedSafetyDoc) ? null : request.LinkedSafetyDoc.Trim(),
                UpdatedAt = DateTime.UtcNow
            };

            project.KmaChecks.Add(checkItem);
            _db.KmaCheckItems.Add(checkItem);
            eventType = "KmaCheckCreated";
        }

        project.KmaStatus = RecalculateProjectKmaStatus(project.KmaChecks);
        await _db.SaveChangesAsync(cancellationToken);

        await _integrationService.EnqueueAndDispatchAsync(
            IntegrationSystemName.KmaPlattform,
            eventType,
            project.Code,
            new
            {
                projectCode = project.Code,
                checkItemId = checkItem.Id,
                category = checkItem.Category,
                title = checkItem.Title,
                status = checkItem.Status,
                responsible = checkItem.Responsible,
                linkedSafetyDoc = checkItem.LinkedSafetyDoc,
                projectKmaStatus = project.KmaStatus
            },
            cancellationToken);

        return new KmaCheckMutationResponseDto(checkItem.ToDto(), project.KmaStatus);
    }

    public static KmaStatus RecalculateProjectKmaStatus(IEnumerable<KmaCheckItem> checks)
    {
        var list = checks.ToList();
        if (list.Count == 0)
        {
            return KmaStatus.Pågår;
        }

        if (list.Any(c => c.Status == KmaCheckStatus.ÅtgärdKrävs))
        {
            return KmaStatus.ÅtgärdKrävs;
        }

        if (list.Any(c => c.Status == KmaCheckStatus.Pågår))
        {
            return KmaStatus.Pågår;
        }

        return KmaStatus.Godkänd;
    }
}
