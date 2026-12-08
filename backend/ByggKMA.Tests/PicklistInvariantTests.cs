using System.Net;
using System.Net.Http.Json;
using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Tests;

/// <summary>
/// Lifecycle invariants for picklists: steps cannot be skipped, approval cannot be bypassed,
/// a review is invalidated when rows change, and quantities stay consistent.
/// </summary>
public class PicklistInvariantTests
{
    private static async Task<PicklistDetailDto> CreatePicklistAsync(HttpClient client, params (string Sku, decimal Qty)[] lines)
    {
        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var articles = await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles", ByggKmaApiFactory.JsonOptions);
        // PRJ-2026-101 is an indoor project, so indoor drywall does not trigger environment findings.
        var project = projects!.Single(p => p.Code == "PRJ-2026-101");

        var resp = await client.PostAsJsonAsync(
            "/api/picklists",
            new CreatePicklistRequest(
                project.Id,
                "Invarianttest",
                "Testare",
                DateTime.UtcNow.AddDays(3),
                null,
                lines.Select(l => new CreatePicklistItemRequest(articles!.Single(a => a.Sku == l.Sku).Id, l.Qty, null)).ToList()),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);
        return (await resp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;
    }

    private static Task<HttpResponseMessage> SetStatusAsync(HttpClient client, int id, PicklistStatus status, bool overrideCritical = false, string? note = null) =>
        client.PostAsJsonAsync(
            $"/api/picklists/{id}/status",
            new UpdatePicklistStatusRequest(status, "Testare", note, overrideCritical),
            ByggKmaApiFactory.JsonOptions);

    [Fact]
    public async Task EditingRowsAfterReview_MarksReviewOutdated_AndApplyingFindingsDoesNot()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // GIPS-STD-13 without screws -> mandatory accessory finding
        var pl = await CreatePicklistAsync(client, ("GIPS-STD-13", 20m));

        var reviewResp = await client.PostAsJsonAsync($"/api/picklists/{pl.Id}/ai-review", new RunAiReviewRequest("Testare", "Auto"), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, reviewResp.StatusCode);
        var review = (await reviewResp.Content.ReadFromJsonAsync<AiReviewResultDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(PicklistStatus.AiGranskad, review.Picklist.Status);
        Assert.Equal(AiReviewStatus.AvvikelserHittade, review.AiReviewStatus);

        // Applying a review suggestion keeps the review valid
        var screwFinding = review.Findings.First(f => f.SuggestedActionType == SuggestedActionType.ADD_ARTICLE);
        var applyResp = await client.PostAsJsonAsync($"/api/picklists/{pl.Id}/findings/{screwFinding.Id}/apply", new ApplyFindingRequest("Testare", null), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, applyResp.StatusCode);
        var applied = (await applyResp.Content.ReadFromJsonAsync<FindingResolutionResponseDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(PicklistStatus.AiGranskad, applied.Picklist.Status);
        Assert.NotEqual(AiReviewStatus.EjGranskad, applied.Picklist.AiReviewStatus);

        // A manual quantity change invalidates the review
        var gipsRow = applied.Picklist.Items.Single(i => i.ArticleSku == "GIPS-STD-13");
        var updResp = await client.PutAsJsonAsync($"/api/picklists/{pl.Id}/items/{gipsRow.Id}", new UpdatePicklistItemRequest(80m, null), ByggKmaApiFactory.JsonOptions);
        var updated = (await updResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(PicklistStatus.Utkast, updated.Status);
        Assert.Equal(AiReviewStatus.EjGranskad, updated.AiReviewStatus);
        Assert.NotNull(updated.LastAiReviewedAt);

        // Dismissing an older finding does not silently mark the outdated review as passed
        var open = updated.Findings.FirstOrDefault(f => f.ResolutionStatus == FindingResolutionStatus.Öppen);
        if (open is not null)
        {
            var dismissResp = await client.PostAsJsonAsync($"/api/picklists/{pl.Id}/findings/{open.Id}/dismiss", new DismissFindingRequest("Ok enligt platschef", "Testare"), ByggKmaApiFactory.JsonOptions);
            var dismissed = (await dismissResp.Content.ReadFromJsonAsync<FindingResolutionResponseDto>(ByggKmaApiFactory.JsonOptions))!;
            Assert.Equal(AiReviewStatus.EjGranskad, dismissed.Picklist.AiReviewStatus);
        }
    }

    [Fact]
    public async Task StatusSteps_CannotBeSkipped_AndApprovalIsIdempotent()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var pl = await CreatePicklistAsync(client, ("REG-45X95", 4m));
        var articleBefore = (await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=REG-45X95", ByggKmaApiFactory.JsonOptions))!.Single();

        // Cannot dispatch or deliver a draft
        Assert.Equal(HttpStatusCode.BadRequest, (await SetStatusAsync(client, pl.Id, PicklistStatus.Skickad)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await SetStatusAsync(client, pl.Id, PicklistStatus.Levererad)).StatusCode);

        // Approve twice -> second call is a no-op (reservation only once)
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.Godkänd)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.Godkänd)).StatusCode);
        var articleAfter = (await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=REG-45X95", ByggKmaApiFactory.JsonOptions))!.Single();
        Assert.Equal(articleBefore.ReservedQuantity + 4m, articleAfter.ReservedQuantity);

        // Rows and review are locked after approval
        var detail = (await client.GetFromJsonAsync<PicklistDetailDto>($"/api/picklists/{pl.Id}", ByggKmaApiFactory.JsonOptions))!;
        var row = detail.Items.Single();
        var editResp = await client.PutAsJsonAsync($"/api/picklists/{pl.Id}/items/{row.Id}", new UpdatePicklistItemRequest(10m, null), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, editResp.StatusCode);
        var reviewResp = await client.PostAsJsonAsync($"/api/picklists/{pl.Id}/ai-review", new RunAiReviewRequest("Testare", "Auto"), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, reviewResp.StatusCode);

        // Dispatch requires packing first (no dispatch straight from approved)
        Assert.Equal(HttpStatusCode.BadRequest, (await SetStatusAsync(client, pl.Id, PicklistStatus.Skickad)).StatusCode);

        // Picking more than requested is rejected
        var overPick = await client.PostAsJsonAsync(
            $"/api/picklists/{pl.Id}/pick-progress",
            new UpdatePickProgressRequest("Testare", [new PickProgressItemInput(row.Id, 5m, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, overPick.StatusCode);

        // Partial pick of 3 -> pack -> dispatch deducts only what was picked
        var pickResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl.Id}/pick-progress",
            new UpdatePickProgressRequest("Testare", [new PickProgressItemInput(row.Id, 3m, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, pickResp.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.Packad)).StatusCode);

        // Cannot confirm delivery before dispatch
        Assert.Equal(HttpStatusCode.BadRequest, (await SetStatusAsync(client, pl.Id, PicklistStatus.Levererad)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.Skickad)).StatusCode);
        var afterDispatch = (await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=REG-45X95", ByggKmaApiFactory.JsonOptions))!.Single();
        Assert.Equal(articleBefore.StockQuantity - 3m, afterDispatch.StockQuantity);
        Assert.Equal(articleBefore.ReservedQuantity, afterDispatch.ReservedQuantity);

        // Returning more than was delivered is rejected; returning what was delivered works
        var tooMuch = await client.PostAsJsonAsync(
            $"/api/picklists/{pl.Id}/returns",
            new ReturnMaterialsRequest("Testare", null, [new ReturnItemInput(row.Id, 4m, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, tooMuch.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.Levererad)).StatusCode);
        var okReturn = await client.PostAsJsonAsync(
            $"/api/picklists/{pl.Id}/returns",
            new ReturnMaterialsRequest("Testare", null, [new ReturnItemInput(row.Id, 3m, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, okReturn.StatusCode);
        var afterReturn = (await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles?search=REG-45X95", ByggKmaApiFactory.JsonOptions))!.Single();
        Assert.Equal(articleBefore.StockQuantity, afterReturn.StockQuantity);
    }

    [Fact]
    public async Task ApprovalWithOpenCriticalFindings_RequiresOverrideAndNote()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var pl = await CreatePicklistAsync(client, ("GIPS-STD-13", 20m));
        var reviewResp = await client.PostAsJsonAsync($"/api/picklists/{pl.Id}/ai-review", new RunAiReviewRequest("Testare", "Auto"), ByggKmaApiFactory.JsonOptions);
        var review = (await reviewResp.Content.ReadFromJsonAsync<AiReviewResultDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.True(review.Summary.CriticalCount > 0);

        Assert.Equal(HttpStatusCode.BadRequest, (await SetStatusAsync(client, pl.Id, PicklistStatus.Godkänd)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await SetStatusAsync(client, pl.Id, PicklistStatus.Godkänd, overrideCritical: true, note: "  ")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.Godkänd, overrideCritical: true, note: "Skruv finns redan på plats")).StatusCode);
    }

    [Fact]
    public async Task ReviewOfEmptyPicklist_IsRejectedWithClearMessage()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var pl = await CreatePicklistAsync(client);
        var reviewResp = await client.PostAsJsonAsync($"/api/picklists/{pl.Id}/ai-review", new RunAiReviewRequest("Testare", "Auto"), ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, reviewResp.StatusCode);
        Assert.Contains("artikelrad", await reviewResp.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task DeliveringTransportForUnapprovedPicklist_IsRejected()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var pl = await CreatePicklistAsync(client, ("REG-45X95", 2m));
        var bookResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(pl.Id, "Lastbil", 10000m, "Förare", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);

        // Booking may or may not be allowed for drafts (owned by the transport module), but the
        // delivery receipt must never dispatch stock for a picklist that was never approved.
        if (bookResp.StatusCode != HttpStatusCode.Created)
        {
            return;
        }

        var transport = (await bookResp.Content.ReadFromJsonAsync<TransportOrderDto>(ByggKmaApiFactory.JsonOptions))!;
        var deliverResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Levererad, "Förare", "Mottagare", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, deliverResp.StatusCode);

        var after = (await client.GetFromJsonAsync<PicklistDetailDto>($"/api/picklists/{pl.Id}", ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(PicklistStatus.Utkast, after.Status);
        Assert.DoesNotContain(after.Movements, m => m.MovementType == StockMovementType.Uttag);
    }
}
