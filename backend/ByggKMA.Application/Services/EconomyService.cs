using System.Globalization;
using System.Text;
using System.Text.Json;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class EconomyService : IEconomyService
{
    private readonly IByggKmaDbContext _db;
    private readonly ProjectEconomyCalculator _economyCalculator;

    public EconomyService(IByggKmaDbContext db, ProjectEconomyCalculator economyCalculator)
    {
        _db = db;
        _economyCalculator = economyCalculator;
    }

    public async Task<EconomySummaryDto> GetSummaryAsync(
        int? projectId,
        CancellationToken cancellationToken = default)
    {
        var projectsQuery = _db.Projects.AsNoTracking();
        if (projectId.HasValue)
        {
            projectsQuery = projectsQuery.Where(p => p.Id == projectId.Value);
        }

        var projects = await projectsQuery
            .OrderBy(p => p.Code)
            .ToListAsync(cancellationToken);

        var economyMap = await _economyCalculator.ComputeAllAsync(projectId, cancellationToken);

        // Fetch last Fortnox sync timestamps per project or its picklists
        var projectIds = projects.Select(p => p.Id).ToHashSet();
        var projectPicklists = await _db.Picklists
            .AsNoTracking()
            .Where(pl => projectIds.Contains(pl.ProjectId))
            .Select(pl => new { pl.Id, pl.ProjectId, pl.PicklistNumber })
            .ToListAsync(cancellationToken);

        var fortnoxLogs = await _db.IntegrationSyncLogs
            .AsNoTracking()
            .Where(l => l.SystemName == IntegrationSystemName.FortnoxEkonomi &&
                        l.Status == IntegrationSyncStatus.Synkad)
            .ToListAsync(cancellationToken);

        var projectDtos = new List<ProjectEconomyDetailDto>(projects.Count);
        foreach (var project in projects)
        {
            var econ = economyMap.GetValueOrDefault(project.Id)
                ?? new ProjectEconomyMetrics(project.Id, project.BudgetSek, 0, 0, 0, 0, project.BudgetSek, 0, false, 0);

            var refSet = projectPicklists
                .Where(pl => pl.ProjectId == project.Id)
                .Select(pl => pl.PicklistNumber)
                .Append(project.Code)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            var lastFortnoxSync = fortnoxLogs
                .Where(l => refSet.Contains(l.ReferenceId))
                .Select(l => l.LastAttemptAt ?? l.CreatedAt)
                .OrderByDescending(d => d)
                .FirstOrDefault();

            var lastSummarySync = fortnoxLogs
                .Where(l => l.EventType == ProjectEconomySyncEvent &&
                            string.Equals(l.ReferenceId, project.Code, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(l => l.LastAttemptAt ?? l.CreatedAt)
                .ThenByDescending(l => l.Id)
                .FirstOrDefault();

            var hasUnsyncedChanges = lastSummarySync is null
                ? econ.SpentSek != 0m || econ.ReturnedSek != 0m || econ.ReservedSek != 0m
                : !SyncedPayloadMatches(lastSummarySync.PayloadJson, econ);

            projectDtos.Add(new ProjectEconomyDetailDto(
                project.Id,
                project.Code,
                project.Name,
                project.Customer,
                project.Status,
                project.KmaStatus,
                econ.BudgetSek,
                econ.ReservedSek,
                econ.SpentSek,
                econ.ReturnedSek,
                econ.NetCostSek,
                econ.RemainingBudgetSek,
                econ.UtilizationPercent,
                econ.IsOverBudget,
                econ.PicklistCount,
                lastFortnoxSync == default ? null : lastFortnoxSync,
                lastSummarySync is null ? null : lastSummarySync.LastAttemptAt ?? lastSummarySync.CreatedAt,
                hasUnsyncedChanges));
        }

        var totalBudget = projectDtos.Sum(p => p.BudgetSek);
        var totalReserved = projectDtos.Sum(p => p.ReservedSek);
        var totalSpent = projectDtos.Sum(p => p.SpentSek);
        var totalReturned = projectDtos.Sum(p => p.ReturnedSek);
        var totalNet = Math.Round(totalSpent - totalReturned, 2);
        var totalRemaining = Math.Round(totalBudget - totalNet - totalReserved, 2);
        var overallUtilization = totalBudget > 0m
            ? Math.Round(((totalNet + totalReserved) / totalBudget) * 100m, 1)
            : 0m;

        var totals = new EconomyTotalsDto(
            totalBudget,
            totalReserved,
            totalSpent,
            totalReturned,
            totalNet,
            totalRemaining,
            overallUtilization);

        // Cost by category & recent financial movements (Uttag & Retur)
        var movementsQuery = _db.StockMovements
            .AsNoTracking()
            .Include(m => m.Article)
            .Include(m => m.Picklist)
                .ThenInclude(pl => pl!.Project)
            .Where(m => m.PicklistId != null &&
                        (m.MovementType == StockMovementType.Uttag || m.MovementType == StockMovementType.Retur));

        if (projectId.HasValue)
        {
            movementsQuery = movementsQuery.Where(m => m.Picklist != null && m.Picklist.ProjectId == projectId.Value);
        }

        var movements = await movementsQuery
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .ToListAsync(cancellationToken);

        var categoryGroups = movements
            .Where(m => m.Article is not null)
            .GroupBy(m => m.Article!.Category)
            .Select(g =>
            {
                var spent = Math.Round(
                    g.Where(m => m.MovementType == StockMovementType.Uttag)
                        .Sum(m => Math.Abs(m.QuantityDelta) * m.UnitCostSek),
                    2);
                var returned = Math.Round(
                    g.Where(m => m.MovementType == StockMovementType.Retur)
                        .Sum(m => Math.Abs(m.QuantityDelta) * m.UnitCostSek),
                    2);
                var net = Math.Round(spent - returned, 2);
                return new { Category = g.Key, Spent = spent, Returned = returned, Net = net };
            })
            .OrderByDescending(x => x.Net)
            .ToList();

        var totalCategoryNet = categoryGroups.Sum(x => Math.Max(0m, x.Net));
        var costByCategory = categoryGroups
            .Select(x => new CategoryCostDto(
                x.Category,
                x.Spent,
                x.Returned,
                x.Net,
                totalCategoryNet > 0m ? Math.Round((Math.Max(0m, x.Net) / totalCategoryNet) * 100m, 1) : 0m))
            .ToList();

        var recentTransactions = movements
            .Take(50)
            .Select(m =>
            {
                var grossAmount = Math.Round(Math.Abs(m.QuantityDelta) * m.UnitCostSek, 2);
                var signedAmount = m.MovementType == StockMovementType.Retur ? -grossAmount : grossAmount;
                return new EconomyTransactionDto(
                    m.Id,
                    m.CreatedAt,
                    m.Picklist?.Project?.Code ?? string.Empty,
                    m.Picklist?.Project?.Name ?? string.Empty,
                    m.Picklist?.PicklistNumber,
                    m.Article?.Sku ?? string.Empty,
                    m.Article?.Name ?? string.Empty,
                    m.MovementType,
                    m.QuantityDelta,
                    signedAmount,
                    m.PerformedBy);
            })
            .ToList();

        return new EconomySummaryDto(totals, projectDtos, costByCategory, recentTransactions);
    }

    public async Task<byte[]> ExportCsvAsync(
        int? projectId,
        CancellationToken cancellationToken = default)
    {
        var summary = await GetSummaryAsync(projectId, cancellationToken);
        // Swedish decimal comma, but ASCII hyphen-minus: the sv-SE culture uses U+2212 for
        // negative numbers, which Excel does not parse as a number (e.g. over-budget projects).
        var sv = (CultureInfo)CultureInfo.GetCultureInfo("sv-SE").Clone();
        sv.NumberFormat.NegativeSign = "-";
        var sb = new StringBuilder();

        sb.AppendLine("Projektkod;Projektnamn;Kund;Status;KMA-status;Budget (SEK);Reserverat (SEK);Förbrukat (SEK);Returer (SEK);Nettokostnad (SEK);Återstående budget (SEK);Utnyttjandegrad (%);Antal plocklistor");

        foreach (var p in summary.Projects)
        {
            sb.Append(EscapeCsv(p.Code)).Append(';')
              .Append(EscapeCsv(p.Name)).Append(';')
              .Append(EscapeCsv(p.Customer)).Append(';')
              .Append(EscapeCsv(p.Status.ToString())).Append(';')
              .Append(EscapeCsv(KmaStatusLabel(p.KmaStatus))).Append(';')
              .Append(p.BudgetSek.ToString("0.00", sv)).Append(';')
              .Append(p.ReservedSek.ToString("0.00", sv)).Append(';')
              .Append(p.SpentSek.ToString("0.00", sv)).Append(';')
              .Append(p.ReturnedSek.ToString("0.00", sv)).Append(';')
              .Append(p.NetCostSek.ToString("0.00", sv)).Append(';')
              .Append(p.RemainingBudgetSek.ToString("0.00", sv)).Append(';')
              .Append(p.UtilizationPercent.ToString("0.0", sv)).Append(';')
              .AppendLine(p.PicklistCount.ToString(sv));
        }

        sb.Append("TOTALT;;;;;")
          .Append(summary.Totals.TotalBudgetSek.ToString("0.00", sv)).Append(';')
          .Append(summary.Totals.TotalReservedSek.ToString("0.00", sv)).Append(';')
          .Append(summary.Totals.TotalSpentSek.ToString("0.00", sv)).Append(';')
          .Append(summary.Totals.TotalReturnedSek.ToString("0.00", sv)).Append(';')
          .Append(summary.Totals.NetCostSek.ToString("0.00", sv)).Append(';')
          .Append(summary.Totals.RemainingBudgetSek.ToString("0.00", sv)).Append(';')
          .Append(summary.Totals.OverallUtilizationPercent.ToString("0.0", sv)).Append(';')
          .AppendLine(summary.Projects.Sum(p => p.PicklistCount).ToString(sv));

        var preamble = Encoding.UTF8.GetPreamble();
        var bodyBytes = Encoding.UTF8.GetBytes(sb.ToString());
        var result = new byte[preamble.Length + bodyBytes.Length];
        Buffer.BlockCopy(preamble, 0, result, 0, preamble.Length);
        Buffer.BlockCopy(bodyBytes, 0, result, preamble.Length, bodyBytes.Length);
        return result;
    }

    private const string ProjectEconomySyncEvent = "ProjectEconomySync";

    private static string KmaStatusLabel(KmaStatus status) => status switch
    {
        KmaStatus.ÅtgärdKrävs => "Åtgärd krävs",
        _ => status.ToString()
    };

    /// <summary>
    /// Compares the figures last sent to Fortnox (ProjectEconomySync payload) with the current figures.
    /// </summary>
    private static bool SyncedPayloadMatches(string payloadJson, ProjectEconomyMetrics econ)
    {
        try
        {
            using var doc = JsonDocument.Parse(payloadJson);
            var root = doc.RootElement;
            return Matches(root, "budgetSek", econ.BudgetSek) &&
                   Matches(root, "reservedSek", econ.ReservedSek) &&
                   Matches(root, "spentSek", econ.SpentSek) &&
                   Matches(root, "returnedSek", econ.ReturnedSek);
        }
        catch (JsonException)
        {
            return false;
        }

        static bool Matches(JsonElement root, string name, decimal expected) =>
            root.TryGetProperty(name, out var value) &&
            value.ValueKind == JsonValueKind.Number &&
            value.TryGetDecimal(out var actual) &&
            Math.Round(actual, 2) == Math.Round(expected, 2);
    }

    private static string EscapeCsv(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        if (value.Contains(';') || value.Contains('"') || value.Contains('\n') || value.Contains('\r'))
        {
            return $"\"{value.Replace("\"", "\"\"")}\"";
        }

        return value;
    }
}
