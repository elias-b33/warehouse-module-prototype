using System.Net;
using System.Net.Http.Json;
using System.Text;
using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Tests;

public class PicklistLifecycleIntegrationTests
{
    [Fact]
    public async Task ShowcaseDemoPicklist_FullEndToEndLifecycle_AiReview_Apply_Reserve_Pick_Dispatch_Return()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // 1. Locate seeded showcase demo picklist PL-2026-001 (Utkast, EjGranskad)
        var picklists = await client.GetFromJsonAsync<List<PicklistSummaryDto>>("/api/picklists", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(picklists);
        var pl1 = Assert.Single(picklists, p => p.PicklistNumber == "PL-2026-001");
        Assert.Equal(PicklistStatus.Utkast, pl1.Status);
        Assert.Equal(AiReviewStatus.EjGranskad, pl1.AiReviewStatus);

        // 2. Run Hybrid AI Review on PL-2026-001
        var reviewResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/ai-review",
            new RunAiReviewRequest("Johan Lindqvist", "Auto"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, reviewResp.StatusCode);

        var review = await reviewResp.Content.ReadFromJsonAsync<AiReviewResultDto>(ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(review);
        Assert.Equal(AiReviewStatus.AvvikelserHittade, review.AiReviewStatus);
        Assert.Equal(PicklistStatus.AiGranskad, review.Picklist.Status);
        Assert.True(review.Summary.TotalFindings >= 4);
        Assert.True(review.Summary.CriticalCount >= 4);

        // Verify all key categories caught on showcase picklist
        Assert.Contains(review.Findings, f =>
            f.Category == FindingCategory.Dimensionskrock &&
            f.SuggestedActionType == SuggestedActionType.REPLACE_ARTICLE &&
            f.TargetArticleSku == "PRK-KOP-25" &&
            f.ReplacementArticleSku == "PRK-KOP-32");
        Assert.Contains(review.Findings, f =>
            f.Category == FindingCategory.SaknatTillbehör &&
            f.SuggestedActionType == SuggestedActionType.ADD_ARTICLE &&
            f.TargetArticleSku == "STODHYLSA-32" &&
            f.SuggestedQuantity == 12m);
        Assert.Contains(review.Findings, f =>
            f.Category == FindingCategory.Miljöklassning &&
            f.SuggestedActionType == SuggestedActionType.REPLACE_ARTICLE &&
            f.TargetArticleSku == "GIPS-STD-13" &&
            f.ReplacementArticleSku == "GIPS-UTE-13");
        Assert.Contains(review.Findings, f =>
            f.Category == FindingCategory.KmaSäkerhet &&
            f.SuggestedActionType == SuggestedActionType.ADD_ARTICLE &&
            f.TargetArticleSku == "PPE-MASK-P3");

        // 3. Approving while critical findings remain open MUST fail with 400 ProblemDetails
        var blockedApprove = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Godkänd, "Anna Bergström", null, false),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, blockedApprove.StatusCode);

        // 4. 1-click Apply all critical findings & dismiss remaining warnings/suggestions
        foreach (var finding in review.Findings.Where(f => f.Severity == FindingSeverity.Kritisk))
        {
            var applyResp = await client.PostAsJsonAsync(
                $"/api/picklists/{pl1.Id}/findings/{finding.Id}/apply",
                new ApplyFindingRequest("Johan Lindqvist", "Accepterad 1-klick i test"),
                ByggKmaApiFactory.JsonOptions);
            Assert.Equal(HttpStatusCode.OK, applyResp.StatusCode);
            var applied = await applyResp.Content.ReadFromJsonAsync<FindingResolutionResponseDto>(ByggKmaApiFactory.JsonOptions);
            Assert.NotNull(applied);
            Assert.Equal(FindingResolutionStatus.Åtgärdad, applied.Finding.ResolutionStatus);
        }

        // Dismiss with empty motivation must fail with 400
        var openNonCritical = review.Findings.Where(f => f.Severity != FindingSeverity.Kritisk).ToList();
        Assert.NotEmpty(openNonCritical);
        var badDismiss = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/findings/{openNonCritical[0].Id}/dismiss",
            new DismissFindingRequest("   ", "Johan Lindqvist"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, badDismiss.StatusCode);

        foreach (var finding in openNonCritical)
        {
            var dismissResp = await client.PostAsJsonAsync(
                $"/api/picklists/{pl1.Id}/findings/{finding.Id}/dismiss",
                new DismissFindingRequest("Verifierad av KMA-ansvarig på plats.", "Johan Lindqvist"),
                ByggKmaApiFactory.JsonOptions);
            Assert.Equal(HttpStatusCode.OK, dismissResp.StatusCode);
        }

        // Verify picklist now has replaced/added articles & AiReviewStatus == Godkänd
        var afterFixes = await client.GetFromJsonAsync<PicklistDetailDto>($"/api/picklists/{pl1.Id}", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(afterFixes);
        Assert.Equal(AiReviewStatus.Godkänd, afterFixes.AiReviewStatus);
        Assert.DoesNotContain(afterFixes.Items, i => i.ArticleSku == "PRK-KOP-25");
        Assert.Contains(afterFixes.Items, i => i.ArticleSku == "PRK-KOP-32" && i.RequestedQuantity == 12m);
        Assert.Contains(afterFixes.Items, i => i.ArticleSku == "STODHYLSA-32" && i.RequestedQuantity == 12m);
        Assert.Contains(afterFixes.Items, i => i.ArticleSku == "GIPS-UTE-13" && i.RequestedQuantity == 10m);
        Assert.Contains(afterFixes.Items, i => i.ArticleSku == "PPE-MASK-P3");

        // Record PEM-SLANG-32 stock before approval
        var articlesBefore = await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=PEM-SLANG-32", ByggKmaApiFactory.JsonOptions);
        var pemBefore = Assert.Single(articlesBefore!);

        // 5. Approve (Godkänd) -> Reserves stock & creates Reservation movements
        var approveResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Godkänd, "Anna Bergström", "Godkänd efter AI-åtgärder"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, approveResp.StatusCode);
        var approved = await approveResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(PicklistStatus.Godkänd, approved!.Status);
        Assert.Contains(approved.Movements, m => m.MovementType == StockMovementType.Reservation);

        var pemAfterApprove = Assert.Single((await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=PEM-SLANG-32", ByggKmaApiFactory.JsonOptions))!);
        Assert.Equal(pemBefore.ReservedQuantity + 3m, pemAfterApprove.ReservedQuantity);
        Assert.Equal(pemBefore.StockQuantity, pemAfterApprove.StockQuantity);

        // 6. Warehouse floor pick-progress -> auto-transitions to UnderPlock
        var pemItem = Assert.Single(approved.Items, i => i.ArticleSku == "PEM-SLANG-32");
        var pickResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/pick-progress",
            new UpdatePickProgressRequest("Marcus Ek", [new PickProgressItemInput(pemItem.Id, 3m, "Plockad från UTE-02")]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, pickResp.StatusCode);
        var picking = await pickResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(PicklistStatus.UnderPlock, picking!.Status);

        // 7. Packad -> keeps the recorded quantities: only PEM was picked, the other rows stay at 0
        var packResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Packad, "Marcus Ek", "Packad på 2 EU-pallar"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, packResp.StatusCode);
        var packed = await packResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(PicklistStatus.Packad, packed!.Status);
        Assert.Equal(3m, Assert.Single(packed.Items, i => i.ArticleSku == "PEM-SLANG-32").PickedQuantity);
        Assert.All(packed.Items.Where(i => i.ArticleSku != "PEM-SLANG-32"), i => Assert.Equal(0m, i.PickedQuantity));

        // 8. Skickad -> deducts StockQuantity, releases reservation, writes Uttag & queues Fortnox + KMA sync
        var dispatchResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Skickad, "Marcus Ek", "Lastad på bil"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, dispatchResp.StatusCode);
        var dispatched = await dispatchResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(PicklistStatus.Skickad, dispatched!.Status);
        Assert.Contains(dispatched.Movements, m => m.MovementType == StockMovementType.Uttag);

        var pemAfterDispatch = Assert.Single((await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=PEM-SLANG-32", ByggKmaApiFactory.JsonOptions))!);
        Assert.Equal(pemBefore.StockQuantity - 3m, pemAfterDispatch.StockQuantity);
        Assert.Equal(pemBefore.ReservedQuantity, pemAfterDispatch.ReservedQuantity);

        var fortnoxLogs = await client.GetFromJsonAsync<List<IntegrationSyncLogDto>>(
            "/api/integrations/logs?systemName=Fortnox%20Ekonomi", ByggKmaApiFactory.JsonOptions);
        Assert.Contains(fortnoxLogs!, l => l.EventType == "PicklistDispatched" && l.ReferenceId == "PL-2026-001");

        // 9. Site material return -> restores StockQuantity, logs Retur, credits Fortnox & updates Economy
        var returnResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl1.Id}/returns",
            new ReturnMaterialsRequest(
                "Johan Lindqvist",
                "1 obruten PEM-rulle över efter schakt",
                [new ReturnItemInput(pemItem.Id, 1m, "Obruten förpackning")]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, returnResp.StatusCode);

        var returnResult = await returnResp.Content.ReadFromJsonAsync<ReturnMaterialsResponseDto>(ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(returnResult);
        Assert.Equal(1390m, returnResult.CreditedAmountSek);
        Assert.Equal(IntegrationSystemName.FortnoxEkonomi, returnResult.SyncLog.SystemName);
        Assert.Equal("MaterialReturnCredit", returnResult.SyncLog.EventType);

        var pemAfterReturn = Assert.Single((await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=PEM-SLANG-32", ByggKmaApiFactory.JsonOptions))!);
        Assert.Equal(pemBefore.StockQuantity - 2m, pemAfterReturn.StockQuantity);

        var economyAfterReturn = await client.GetFromJsonAsync<EconomySummaryDto>(
            $"/api/economy/summary?projectId={pl1.ProjectId}&format=json", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(economyAfterReturn);
        Assert.True(economyAfterReturn.Totals.TotalSpentSek > 0m);
        Assert.Equal(1390m, economyAfterReturn.Totals.TotalReturnedSek);
    }

    [Fact]
    public async Task TransportBooking_RejectsOverweight_AndDeliverySigningCompletesPicklist()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // PL-2026-003 is UnderPlock (~737.5 kg) and already booked on the seeded transport TR-2026-002
        var picklists = await client.GetFromJsonAsync<List<PicklistSummaryDto>>("/api/picklists", ByggKmaApiFactory.JsonOptions);
        var pl3 = Assert.Single(picklists!, p => p.PicklistNumber == "PL-2026-003");
        var transports = await client.GetFromJsonAsync<List<TransportOrderDto>>("/api/transports", ByggKmaApiFactory.JsonOptions);
        var transport = Assert.Single(transports!, t => t.PicklistId == pl3.Id);
        Assert.Equal(TransportStatus.Planerad, transport.Status);

        // Overweight booking must return 400 (checked before the double-booking rule)
        var overweightResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(pl3.Id, "Liten Skåpbil", 200m, "Testförare", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, overweightResp.StatusCode);

        // A second booking for the same picklist is a conflict (double booking)
        var doubleBookResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(pl3.Id, "Kranbil Scania R500", 10000m, "Per Svensson", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Conflict, doubleBookResp.StatusCode);

        // Delivering before the picklist is packed must fail 400
        var notPackedResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Levererad, "Per Svensson", "Anna Bergström (Platschef)", "Test"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, notPackedResp.StatusCode);

        var packResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl3.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Packad, "Marcus Ek", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, packResp.StatusCode);

        // Delivering without recipientSignature must fail 400
        var noSigResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Levererad, "Per Svensson", "", "Test"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, noSigResp.StatusCode);

        // Delivering WITH signature marks both transport & picklist Levererad and deducts stock
        var deliverResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Levererad, "Per Svensson", "Anna Bergström (Platschef)", "Lossat oskadat"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, deliverResp.StatusCode);
        var delivered = await deliverResp.Content.ReadFromJsonAsync<TransportOrderDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(TransportStatus.Levererad, delivered!.Status);
        Assert.Equal("Anna Bergström (Platschef)", delivered.RecipientSignature);
        Assert.NotNull(delivered.DeliveredAt);

        var pl3After = await client.GetFromJsonAsync<PicklistDetailDto>($"/api/picklists/{pl3.Id}", ByggKmaApiFactory.JsonOptions);
        Assert.Equal(PicklistStatus.Levererad, pl3After!.Status);
        Assert.Contains(pl3After.Movements, m => m.MovementType == StockMovementType.Uttag);
    }

    [Fact]
    public async Task Integrations_SimulateFailure_AndRetry_AndEconomySync_WorkEndToEnd()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // Status check
        var status = await client.GetFromJsonAsync<IntegrationStatusResponseDto>("/api/integrations/status", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(status);
        Assert.Equal("Hybrid Lokal", status.AiEngine.ActiveMode);
        Assert.Equal(4, status.Providers.Count);

        // Query seeded failed Fortnox log via string enum with spaces
        var failedFortnox = await client.GetFromJsonAsync<List<IntegrationSyncLogDto>>(
            "/api/integrations/logs?systemName=Fortnox%20Ekonomi&status=Misslyckad", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(failedFortnox);
        Assert.NotEmpty(failedFortnox);

        // Simulate new failure
        var simResp = await client.PostAsJsonAsync(
            "/api/integrations/simulate-failure",
            new SimulateIntegrationFailureRequest(
                IntegrationSystemName.FortnoxEkonomi,
                "ProjectEconomySync",
                "PRJ-2026-101",
                "Simulerat fel: HTTP 503 Service Unavailable"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, simResp.StatusCode);
        var failedLog = await simResp.Content.ReadFromJsonAsync<IntegrationSyncLogDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(IntegrationSyncStatus.Misslyckad, failedLog!.Status);
        Assert.Equal(1, failedLog.Attempts);

        // Retry -> succeeds with attempts == 2 & status == Synkad
        var retryResp = await client.PostAsync($"/api/integrations/logs/{failedLog.Id}/retry", null);
        Assert.Equal(HttpStatusCode.OK, retryResp.StatusCode);
        var retried = await retryResp.Content.ReadFromJsonAsync<IntegrationSyncLogDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(IntegrationSyncStatus.Synkad, retried!.Status);
        Assert.Equal(2, retried.Attempts);
        Assert.NotNull(retried.LastAttemptAt);
        Assert.Contains("Återförsök lyckades", retried.ResponseMessage);

        // Manual project economy sync
        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var syncResp = await client.PostAsync($"/api/integrations/sync-economy/{projects![0].Id}", null);
        Assert.Equal(HttpStatusCode.OK, syncResp.StatusCode);
        var syncLog = await syncResp.Content.ReadFromJsonAsync<IntegrationSyncLogDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(IntegrationSystemName.FortnoxEkonomi, syncLog!.SystemName);
        Assert.Equal(IntegrationSyncStatus.Synkad, syncLog.Status);
    }

    [Fact]
    public async Task Dashboard_ProjectsKma_Articles_Rules_AndEconomyCsvExport_MatchApiContract()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // Dashboard
        var dashboard = await client.GetFromJsonAsync<DashboardDto>("/api/dashboard", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(dashboard);
        Assert.Equal(4, dashboard.Kpis.ActiveProjects);
        Assert.Equal(3, dashboard.Kpis.LowStockArticleCount);
        Assert.True(dashboard.AiSavings.EstimatedPreventedErrorsSek > 0m);
        Assert.NotEmpty(dashboard.RecentActivity);
        Assert.Equal(4, dashboard.RecentPicklists.Count);

        // Projects & KMA status recalculation
        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var malmslatt = Assert.Single(projects!, p => p.Code == "PRJ-2026-102");
        Assert.Equal(KmaStatus.ÅtgärdKrävs, malmslatt.KmaStatus);

        var detail = await client.GetFromJsonAsync<ProjectDetailDto>($"/api/projects/{malmslatt.Id}", ByggKmaApiFactory.JsonOptions);
        var actionCheck = Assert.Single(detail!.KmaChecks, c => c.Status == KmaCheckStatus.ÅtgärdKrävs);

        var kmaUpdateResp = await client.PostAsJsonAsync(
            $"/api/projects/{malmslatt.Id}/kma-checks",
            new UpsertKmaCheckRequest(actionCheck.Id, null, null, KmaCheckStatus.Godkänd, null, null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, kmaUpdateResp.StatusCode);
        var kmaMutation = await kmaUpdateResp.Content.ReadFromJsonAsync<KmaCheckMutationResponseDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(KmaStatus.Pågår, kmaMutation!.ProjectKmaStatus);

        // Articles: create + restock + movements
        var createArticleResp = await client.PostAsJsonAsync(
            "/api/articles",
            new CreateArticleRequest(
                "TEST-SKRUV-99", "Testskruv 5x80mm", "Fästelement", "fpk", 199m, 1.2m, 10m, 5m,
                "Z-01-01", ArticleEnvironmentClass.Alla, "80mm", EcoCertification.BASTA,
                false, null, false, null, "Lagerchef"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, createArticleResp.StatusCode);
        var newArticle = await createArticleResp.Content.ReadFromJsonAsync<ArticleDto>(ByggKmaApiFactory.JsonOptions);

        var restockResp = await client.PostAsJsonAsync(
            $"/api/articles/{newArticle!.Id}/restock",
            new RestockArticleRequest(25m, 195m, "Marcus Ek", "Följesedel #991"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, restockResp.StatusCode);
        var restock = await restockResp.Content.ReadFromJsonAsync<RestockResponseDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(35m, restock!.Article.StockQuantity);
        Assert.Equal(StockMovementType.Inleverans, restock.Movement.MovementType);

        // Accessory rules: create + delete
        var allArticles = await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles", ByggKmaApiFactory.JsonOptions);
        var createRuleResp = await client.PostAsJsonAsync(
            "/api/accessory-rules",
            new CreateAccessoryRuleRequest(allArticles![0].Id, newArticle.Id, AccessoryRuleType.RekommenderatTillbehör, 0.1m, 1m, "Testregel", true),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, createRuleResp.StatusCode);
        var createdRule = await createRuleResp.Content.ReadFromJsonAsync<AccessoryRuleDto>(ByggKmaApiFactory.JsonOptions);
        var deleteRuleResp = await client.DeleteAsync($"/api/accessory-rules/{createdRule!.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteRuleResp.StatusCode);

        // Economy CSV Export with UTF-8 BOM & semicolon delimiter
        var csvResp = await client.GetAsync("/api/economy/summary?format=csv");
        Assert.Equal(HttpStatusCode.OK, csvResp.StatusCode);
        Assert.Equal("text/csv", csvResp.Content.Headers.ContentType?.MediaType);
        Assert.Contains("byggkma-ekonomi.csv", csvResp.Content.Headers.ContentDisposition?.ToString());

        var csvBytes = await csvResp.Content.ReadAsByteArrayAsync();
        Assert.True(csvBytes.Length > 10);
        // UTF-8 BOM check (0xEF, 0xBB, 0xBF)
        Assert.Equal(0xEF, csvBytes[0]);
        Assert.Equal(0xBB, csvBytes[1]);
        Assert.Equal(0xBF, csvBytes[2]);

        var csvText = Encoding.UTF8.GetString(csvBytes, 3, csvBytes.Length - 3);
        Assert.Contains("Projektkod;Projektnamn;", csvText);
        Assert.Contains("PRJ-2026-101", csvText);
        Assert.Contains("PRJ-2026-103", csvText);
    }

    [Fact]
    public async Task PicklistCrud_ArticleUpdateAdjustment_TransportsList_AndCorsHeaders_WorkCorrectly()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // Verify CORS header for Vite frontend origin
        using var corsRequest = new HttpRequestMessage(HttpMethod.Get, "/api/dashboard");
        corsRequest.Headers.Add("Origin", "http://localhost:5173");
        var corsResponse = await client.SendAsync(corsRequest);
        Assert.Equal(HttpStatusCode.OK, corsResponse.StatusCode);
        Assert.True(corsResponse.Headers.TryGetValues("Access-Control-Allow-Origin", out var origins));
        Assert.Contains("http://localhost:5173", origins);

        // Verify all primary GET endpoints respond 200 with seeded data
        var transports = await client.GetFromJsonAsync<List<TransportOrderDto>>("/api/transports", ByggKmaApiFactory.JsonOptions);
        Assert.Equal(2, transports!.Count);

        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var articles = await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles", ByggKmaApiFactory.JsonOptions);
        Assert.True(articles!.Count >= 20);

        // Create a new picklist with 1 item, add item, update item, delete item
        var createResp = await client.PostAsJsonAsync(
            "/api/picklists",
            new CreatePicklistRequest(
                projects![0].Id,
                "Kompletteringsbeställning test",
                "Anna Bergström",
                DateTime.UtcNow.AddDays(4),
                "Testnotering",
                [new CreatePicklistItemRequest(articles[0].Id, 5m, "Startrad")]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Single(created!.Items);

        // Add second item
        var addResp = await client.PostAsJsonAsync(
            $"/api/picklists/{created.Id}/items",
            new CreatePicklistItemRequest(articles[1].Id, 2m, null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, addResp.StatusCode);
        var afterAdd = await addResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(2, afterAdd!.Items.Count);

        // Update quantity on first item
        var firstItem = afterAdd.Items.First(i => i.ArticleId == articles[0].Id);
        var updResp = await client.PutAsJsonAsync(
            $"/api/picklists/{created.Id}/items/{firstItem.Id}",
            new UpdatePicklistItemRequest(8m, "Uppdaterad kvantitet"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, updResp.StatusCode);
        var afterUpd = await updResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(8m, afterUpd!.Items.First(i => i.Id == firstItem.Id).RequestedQuantity);

        // Delete second item
        var secondItem = afterUpd.Items.First(i => i.ArticleId == articles[1].Id);
        var delResp = await client.DeleteAsync($"/api/picklists/{created.Id}/items/{secondItem.Id}");
        Assert.Equal(HttpStatusCode.OK, delResp.StatusCode);
        var afterDel = await delResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Single(afterDel!.Items);

        // Update article with stock adjustment delta -> creates Justering movement
        var artToUpdate = articles.First(a => a.Sku == "ANK-BULT-12");
        var putArtResp = await client.PutAsJsonAsync(
            $"/api/articles/{artToUpdate.Id}",
            new UpdateArticleRequest(
                artToUpdate.Sku, artToUpdate.Name, artToUpdate.Category, artToUpdate.Unit,
                artToUpdate.UnitPriceSek, artToUpdate.WeightKg, artToUpdate.MinStockLevel,
                artToUpdate.ShelfLocation, artToUpdate.EnvironmentClass, artToUpdate.DimensionMm,
                artToUpdate.EcoCertification, artToUpdate.RequiresSafetyDataSheet, artToUpdate.SafetyDataSheetCode,
                artToUpdate.RequiresPpe, artToUpdate.RecommendedPpeSku, true,
                3m, "Lagerchef", "Inventeringsjustering +3"),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, putArtResp.StatusCode);
        var updatedArt = await putArtResp.Content.ReadFromJsonAsync<ArticleDto>(ByggKmaApiFactory.JsonOptions);
        Assert.Equal(artToUpdate.StockQuantity + 3m, updatedArt!.StockQuantity);

        var movements = await client.GetFromJsonAsync<List<StockMovementDto>>(
            $"/api/articles/movements?articleId={artToUpdate.Id}&movementType=Justering", ByggKmaApiFactory.JsonOptions);
        Assert.Contains(movements!, m => m.MovementType == StockMovementType.Justering && m.QuantityDelta == 3m);
    }

    [Fact]
    public async Task AiConfigEndpoints_GetUpdateSwitchMistralAndOllama_AndTestLocalHybrid_NeverLeakApiKey()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // 1. GET /api/integrations/ai-config -> defaults to local-hybrid with 5 presets
        var initial = await client.GetFromJsonAsync<AiConfigResponseDto>(
            "/api/integrations/ai-config", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(initial);
        Assert.Equal("local-hybrid", initial.PresetId);
        Assert.False(initial.IsLiveLlmEnabled);
        Assert.False(initial.HasApiKey);
        Assert.Equal(5, initial.Presets.Count);
        Assert.Contains(initial.Presets, p => p.Id == "mistral-eu" && p.DefaultBaseUrl == "https://api.mistral.ai/v1");
        Assert.Contains(initial.Presets, p => p.Id == "ollama-local" && p.DefaultBaseUrl == "http://localhost:11434/v1" && !p.RequiresApiKey);
        Assert.Contains(initial.Presets, p => p.Id == "azure-se");
        Assert.Contains(initial.Presets, p => p.Id == "openai-compatible");

        // 2. POST /api/integrations/ai-config/test in local-hybrid mode -> immediate success
        var localTestResp = await client.PostAsync("/api/integrations/ai-config/test", null);
        Assert.Equal(HttpStatusCode.OK, localTestResp.StatusCode);
        var localTest = await localTestResp.Content.ReadFromJsonAsync<AiConnectionTestResultDto>(ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(localTest);
        Assert.True(localTest.Success);
        Assert.Contains("byggkma-rules-v1", localTest.DiscoveredModels);

        // 3. PUT /api/integrations/ai-config -> switch to Mistral AI (EU) with API key (must never leak raw key!)
        const string secretKey = "mistral-super-secret-value-999";
        var mistralResp = await client.PutAsJsonAsync(
            "/api/integrations/ai-config",
            new UpdateAiConfigRequest("mistral-eu", null, null, null, secretKey),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, mistralResp.StatusCode);
        var mistralBody = await mistralResp.Content.ReadAsStringAsync();
        Assert.DoesNotContain(secretKey, mistralBody);

        var mistralConfig = System.Text.Json.JsonSerializer.Deserialize<AiConfigResponseDto>(
            mistralBody, ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(mistralConfig);
        Assert.Equal("mistral-eu", mistralConfig.PresetId);
        Assert.Equal("Mistral AI", mistralConfig.ProviderName);
        Assert.Equal("https://api.mistral.ai/v1", mistralConfig.BaseUrl);
        Assert.Equal("mistral-small-latest", mistralConfig.Model);
        Assert.True(mistralConfig.HasApiKey);
        Assert.True(mistralConfig.IsLiveLlmEnabled);

        // Saving again without ApiKey preserves stored key
        var tweakResp = await client.PutAsJsonAsync(
            "/api/integrations/ai-config",
            new UpdateAiConfigRequest("mistral-eu", null, null, "mistral-medium-latest", null, ClearApiKey: false),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, tweakResp.StatusCode);
        var tweaked = await tweakResp.Content.ReadFromJsonAsync<AiConfigResponseDto>(ByggKmaApiFactory.JsonOptions);
        Assert.True(tweaked!.HasApiKey);
        Assert.Equal("mistral-medium-latest", tweaked.Model);

        // Verify /api/integrations/status reflects Live LLM immediately
        var statusAfterMistral = await client.GetFromJsonAsync<IntegrationStatusResponseDto>(
            "/api/integrations/status", ByggKmaApiFactory.JsonOptions);
        Assert.Equal("Live LLM", statusAfterMistral!.AiEngine.ActiveMode);
        Assert.True(statusAfterMistral.AiEngine.IsLiveLlmConfigured);

        // 4. PUT /api/integrations/ai-config -> switch to Ollama Local without API key
        var ollamaResp = await client.PutAsJsonAsync(
            "/api/integrations/ai-config",
            new UpdateAiConfigRequest("ollama-local", null, null, null, null, ClearApiKey: true),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, ollamaResp.StatusCode);
        var ollamaConfig = await ollamaResp.Content.ReadFromJsonAsync<AiConfigResponseDto>(ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(ollamaConfig);
        Assert.Equal("ollama-local", ollamaConfig.PresetId);
        Assert.Equal("http://localhost:11434/v1", ollamaConfig.BaseUrl);
        Assert.Equal("mistral-small3.1", ollamaConfig.Model);
        Assert.False(ollamaConfig.HasApiKey);
        Assert.True(ollamaConfig.IsLiveLlmEnabled);
        Assert.Equal(60, ollamaConfig.TimeoutSeconds);

        // Audit log recorded for AiConfigUpdated without leaking key
        var aiLogs = await client.GetFromJsonAsync<List<IntegrationSyncLogDto>>(
            "/api/integrations/logs?systemName=AI-tj%C3%A4nst", ByggKmaApiFactory.JsonOptions);
        Assert.Contains(aiLogs!, l => l.EventType == "AiConfigUpdated" && l.ReferenceId == "ollama-local");
        Assert.All(aiLogs!, l => Assert.DoesNotContain(secretKey, l.PayloadJson));
    }
}
