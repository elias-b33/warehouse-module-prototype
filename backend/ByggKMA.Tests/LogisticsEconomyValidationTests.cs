using System.Net;
using System.Net.Http.Json;
using System.Text;
using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Enums;
using ByggKMA.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;

namespace ByggKMA.Tests;

/// <summary>
/// Validation and calculation rules for warehouse articles, accessory rules, transports,
/// economy and the integration outbox.
/// </summary>
public class LogisticsEconomyValidationTests
{
    private static async Task<List<PicklistSummaryDto>> GetPicklistsAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<List<PicklistSummaryDto>>("/api/picklists", ByggKmaApiFactory.JsonOptions))!;

    private static async Task<ArticleDto> GetArticleAsync(HttpClient client, string sku)
    {
        var articles = await client.GetFromJsonAsync<List<ArticleDto>>(
            $"/api/articles?search={sku}&includeInactive=true", ByggKmaApiFactory.JsonOptions);
        return Assert.Single(articles!, a => a.Sku == sku);
    }

    private static UpdateArticleRequest ToUpdate(ArticleDto a, bool isActive = true, decimal? delta = null) =>
        new(a.Sku, a.Name, a.Category, a.Unit, a.UnitPriceSek, a.WeightKg, a.MinStockLevel, a.ShelfLocation,
            a.EnvironmentClass, a.DimensionMm, a.EcoCertification, a.RequiresSafetyDataSheet, a.SafetyDataSheetCode,
            a.RequiresPpe, a.RecommendedPpeSku, isActive, delta, "Testare", null);

    private static async Task<PicklistDetailDto> CreateApprovedPicklistAsync(HttpClient client, string sku, decimal qty)
    {
        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var article = await GetArticleAsync(client, sku);

        var createResp = await client.PostAsJsonAsync(
            "/api/picklists",
            new CreatePicklistRequest(
                projects![0].Id, "Transporttest", "Testare", DateTime.UtcNow.AddDays(3), null,
                [new CreatePicklistItemRequest(article.Id, qty, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = (await createResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;

        var approveResp = await client.PostAsJsonAsync(
            $"/api/picklists/{created.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Godkänd, "Testare", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, approveResp.StatusCode);
        return (await approveResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;
    }

    [Fact]
    public async Task TransportBooking_RejectsUnapprovedDeliveredAndPastDatedPicklists()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();
        var picklists = await GetPicklistsAsync(client);

        var draft = Assert.Single(picklists, p => p.Status == PicklistStatus.Utkast);
        var draftResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(draft.Id, "Kranbil", 12000m, "Per Svensson", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, draftResp.StatusCode);
        Assert.Contains("inte godkänd", await draftResp.Content.ReadAsStringAsync());

        var delivered = Assert.Single(picklists, p => p.Status == PicklistStatus.Levererad);
        var deliveredResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(delivered.Id, "Kranbil", 12000m, "Per Svensson", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, deliveredResp.StatusCode);

        var approved = await CreateApprovedPicklistAsync(client, "REG-45X95", 10m);
        var pastResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(approved.Id, "Kranbil", 12000m, "Per Svensson", DateTime.UtcNow.AddDays(-3), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, pastResp.StatusCode);

        var transports = await client.GetFromJsonAsync<List<TransportOrderDto>>("/api/transports", ByggKmaApiFactory.JsonOptions);
        Assert.Equal(2, transports!.Count);
    }

    [Fact]
    public async Task TransportStatus_RequiresPackedPicklist_AndOnlyMovesForward()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();
        var approved = await CreateApprovedPicklistAsync(client, "REG-45X95", 10m);

        var bookResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(approved.Id, "Flakbil", 1800m, "Erik Nyström", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, bookResp.StatusCode);
        var transport = (await bookResp.Content.ReadFromJsonAsync<TransportOrderDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(92m, transport.TotalWeightKg);

        var loadBeforePacked = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Lastad, "Erik Nyström", null, null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, loadBeforePacked.StatusCode);
        Assert.Contains("inte packad", await loadBeforePacked.Content.ReadAsStringAsync());

        var packResp = await client.PostAsJsonAsync(
            $"/api/picklists/{approved.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Packad, "Marcus Ek", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, packResp.StatusCode);

        var loadResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Lastad, "Erik Nyström", null, null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, loadResp.StatusCode);

        var loadAgain = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Lastad, "Erik Nyström", null, null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, loadAgain.StatusCode);

        var backwards = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Planerad, "Erik Nyström", null, null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, backwards.StatusCode);

        var deliverResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Levererad, "Erik Nyström", "Johan Lindqvist", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, deliverResp.StatusCode);

        // After delivery the picklist can be booked again only if it is not delivered — it is, so 400
        var rebook = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(approved.Id, "Flakbil", 1800m, "Erik Nyström", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, rebook.StatusCode);
    }

    [Fact]
    public async Task Articles_RejectNegativeOrInactiveRestock_AndUnsafeDeactivationOrAdjustment()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var gips = await GetArticleAsync(client, "GIPS-STD-13");
        Assert.True(gips.ReservedQuantity > 0m);

        foreach (var qty in new[] { 0m, -5m })
        {
            var resp = await client.PostAsJsonAsync(
                $"/api/articles/{gips.Id}/restock",
                new RestockArticleRequest(qty, null, "Testare", null),
                ByggKmaApiFactory.JsonOptions);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        // Cannot deactivate an article that has stock reserved on approved picklists
        var deactivateReserved = await client.PutAsJsonAsync(
            $"/api/articles/{gips.Id}", ToUpdate(gips, isActive: false), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, deactivateReserved.StatusCode);

        // Cannot adjust stock below what is reserved
        var tooLow = await client.PutAsJsonAsync(
            $"/api/articles/{gips.Id}",
            ToUpdate(gips, delta: -(gips.StockQuantity - gips.ReservedQuantity + 1m)),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, tooLow.StatusCode);

        // Deactivate an unreserved article, then restocking it is rejected
        var screws = await GetArticleAsync(client, "SKR-UTE-A4");
        Assert.Equal(0m, screws.ReservedQuantity);
        var deactivate = await client.PutAsJsonAsync(
            $"/api/articles/{screws.Id}", ToUpdate(screws, isActive: false), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, deactivate.StatusCode);

        var restockInactive = await client.PostAsJsonAsync(
            $"/api/articles/{screws.Id}/restock",
            new RestockArticleRequest(5m, null, "Testare", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, restockInactive.StatusCode);

        var after = await GetArticleAsync(client, "SKR-UTE-A4");
        Assert.Equal(screws.StockQuantity, after.StockQuantity);
        Assert.False(after.IsActive);
    }

    [Fact]
    public async Task AccessoryRules_RejectDuplicatesSelfReferenceAndRulesThatNeverTrigger()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var rules = await client.GetFromJsonAsync<List<AccessoryRuleDto>>("/api/accessory-rules", ByggKmaApiFactory.JsonOptions);
        var existing = rules!.First(r => r.IsActive);

        var duplicate = await client.PostAsJsonAsync(
            "/api/accessory-rules",
            new CreateAccessoryRuleRequest(existing.SourceArticleId, existing.RequiredArticleId, existing.RuleType, 0.5m, 1m, "Dubblett", true),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var self = await client.PostAsJsonAsync(
            "/api/accessory-rules",
            new CreateAccessoryRuleRequest(existing.SourceArticleId, existing.SourceArticleId, AccessoryRuleType.RekommenderatTillbehör, 0.5m, 1m, "Själv", true),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);

        var neverTriggers = await client.PostAsJsonAsync(
            "/api/accessory-rules",
            new CreateAccessoryRuleRequest(existing.SourceArticleId, existing.RequiredArticleId, AccessoryRuleType.RekommenderatTillbehör, 0m, 0m, "Noll", true),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, neverTriggers.StatusCode);
    }

    [Fact]
    public async Task IntegrationRetry_RejectsAlreadySyncedJobs()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var synced = await client.GetFromJsonAsync<List<IntegrationSyncLogDto>>(
            "/api/integrations/logs?status=Synkad", ByggKmaApiFactory.JsonOptions);
        var log = synced!.First();

        var retry = await client.PostAsync($"/api/integrations/logs/{log.Id}/retry", null);
        Assert.Equal(HttpStatusCode.BadRequest, retry.StatusCode);

        var after = await client.GetFromJsonAsync<List<IntegrationSyncLogDto>>(
            "/api/integrations/logs?status=Synkad", ByggKmaApiFactory.JsonOptions);
        Assert.Equal(log.Attempts, Assert.Single(after!, l => l.Id == log.Id).Attempts);
    }

    [Fact]
    public async Task RetryingFailedProjectSummary_SendsCurrentFigures()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var failResp = await client.PostAsJsonAsync(
            "/api/integrations/simulate-failure",
            new SimulateIntegrationFailureRequest(IntegrationSystemName.FortnoxEkonomi, "ProjectEconomySync", "PRJ-2026-103", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, failResp.StatusCode);
        var failed = (await failResp.Content.ReadFromJsonAsync<IntegrationSyncLogDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.DoesNotContain("spentSek", failed.PayloadJson);

        var retryResp = await client.PostAsync($"/api/integrations/logs/{failed.Id}/retry", null);
        Assert.Equal(HttpStatusCode.OK, retryResp.StatusCode);
        var retried = (await retryResp.Content.ReadFromJsonAsync<IntegrationSyncLogDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(IntegrationSyncStatus.Synkad, retried.Status);
        Assert.Contains("\"spentSek\"", retried.PayloadJson);

        var summary = (await client.GetFromJsonAsync<EconomySummaryDto>("/api/economy/summary", ByggKmaApiFactory.JsonOptions))!;
        var tornby = Assert.Single(summary.Projects, p => p.Code == "PRJ-2026-103");
        Assert.False(tornby.HasUnsyncedChanges);
        Assert.NotNull(tornby.LastProjectSummarySyncAt);
    }

    [Fact]
    public async Task EconomySummary_MathIsConsistent_AndFortnoxSyncStateIsTracked()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var summary = (await client.GetFromJsonAsync<EconomySummaryDto>("/api/economy/summary", ByggKmaApiFactory.JsonOptions))!;
        foreach (var p in summary.Projects)
        {
            Assert.Equal(p.SpentSek - p.ReturnedSek, p.NetCostSek);
            Assert.Equal(p.BudgetSek - p.NetCostSek - p.ReservedSek, p.RemainingBudgetSek);
            Assert.Equal(Math.Round((p.NetCostSek + p.ReservedSek) / p.BudgetSek * 100m, 1), p.UtilizationPercent);
            Assert.Equal(p.RemainingBudgetSek < 0m, p.IsOverBudget);
        }

        Assert.Equal(summary.Projects.Sum(p => p.BudgetSek), summary.Totals.TotalBudgetSek);
        Assert.Equal(summary.Projects.Sum(p => p.NetCostSek), summary.Totals.NetCostSek);
        Assert.Equal(summary.Projects.Sum(p => p.ReservedSek), summary.Totals.TotalReservedSek);
        Assert.Equal(summary.Projects.Sum(p => p.RemainingBudgetSek), summary.Totals.RemainingBudgetSek);

        // PRJ-2026-103 has dispatched material but its cost summary was never sent to Fortnox
        var tornby = Assert.Single(summary.Projects, p => p.Code == "PRJ-2026-103");
        Assert.True(tornby.SpentSek > 0m);
        Assert.True(tornby.HasUnsyncedChanges);
        Assert.Null(tornby.LastProjectSummarySyncAt);

        var syncResp = await client.PostAsync($"/api/integrations/sync-economy/{tornby.ProjectId}", null);
        Assert.Equal(HttpStatusCode.OK, syncResp.StatusCode);

        var afterSync = (await client.GetFromJsonAsync<EconomySummaryDto>("/api/economy/summary", ByggKmaApiFactory.JsonOptions))!;
        var tornbyAfter = Assert.Single(afterSync.Projects, p => p.Code == "PRJ-2026-103");
        Assert.False(tornbyAfter.HasUnsyncedChanges);
        Assert.NotNull(tornbyAfter.LastProjectSummarySyncAt);

        // A project with no costs at all has nothing to sync
        var empty = Assert.Single(afterSync.Projects, p => p.Code == "PRJ-2026-104");
        Assert.False(empty.HasUnsyncedChanges);
    }

    [Fact]
    public async Task EconomyCsv_UsesExcelFriendlyMinusSignAndReadableKmaStatus()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // Warm up (seeds the database), then push one project over budget
        await client.GetAsync("/api/economy/summary");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ByggKmaDbContext>();
            var project = db.Projects.Single(p => p.Code == "PRJ-2026-103");
            project.BudgetSek = 1000m;
            await db.SaveChangesAsync();
        }

        var bytes = await client.GetByteArrayAsync("/api/economy/summary?format=csv");
        var text = Encoding.UTF8.GetString(bytes, 3, bytes.Length - 3);
        var row = text.Split('\n').Single(l => l.StartsWith("PRJ-2026-103;"));
        var columns = row.TrimEnd('\r').Split(';');

        Assert.StartsWith("-", columns[10]);
        Assert.DoesNotContain('−', text);
        Assert.Contains(',', columns[10]);
        Assert.Contains("Åtgärd krävs", text);
        Assert.DoesNotContain("ÅtgärdKrävs", text);
    }
}
