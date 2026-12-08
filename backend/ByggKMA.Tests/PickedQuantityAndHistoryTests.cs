using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Enums;
using ByggKMA.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Tests;

/// <summary>
/// What is picked is what ships and what is costed; a row left at 0 is not picked;
/// reservations show up in the stock history without pretending stock left the shelf;
/// timestamps are always sent as UTC.
/// </summary>
public class PickedQuantityAndHistoryTests
{
    private static Task<HttpResponseMessage> SetStatusAsync(HttpClient client, int id, PicklistStatus status) =>
        client.PostAsJsonAsync(
            $"/api/picklists/{id}/status",
            new UpdatePicklistStatusRequest(status, "Testare", null),
            ByggKmaApiFactory.JsonOptions);

    private static async Task<ArticleDto> GetArticleAsync(HttpClient client, string sku) =>
        (await client.GetFromJsonAsync<List<ArticleDto>>($"/api/articles?search={sku}", ByggKmaApiFactory.JsonOptions))!
            .Single(a => a.Sku == sku);

    private static async Task<PicklistDetailDto> CreateApprovedPicklistAsync(HttpClient client, params (string Sku, decimal Qty)[] lines)
    {
        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var articles = await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles", ByggKmaApiFactory.JsonOptions);
        var project = projects!.Single(p => p.Code == "PRJ-2026-101");

        var resp = await client.PostAsJsonAsync(
            "/api/picklists",
            new CreatePicklistRequest(
                project.Id,
                "Plocktest",
                "Testare",
                DateTime.UtcNow.AddDays(3),
                null,
                lines.Select(l => new CreatePicklistItemRequest(articles!.Single(a => a.Sku == l.Sku).Id, l.Qty, null)).ToList()),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);
        var created = (await resp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;

        var approve = await client.PostAsJsonAsync(
            $"/api/picklists/{created.Id}/status",
            new UpdatePicklistStatusRequest(PicklistStatus.Godkänd, "Testare", "Test", OverrideOpenCriticalFindings: true),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);
        return (await approve.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;
    }

    [Fact]
    public async Task PartiallyPickedList_ShipsAndCostsOnlyWhatWasPicked_AndReleasesTheWholeReservation()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // Seeded PL-2026-003 is being picked: 20/20 gips, 15/30 reglar, 4/4 skruv, 0/3 spackel, 0/2 fogremsa.
        var summaries = await client.GetFromJsonAsync<List<PicklistSummaryDto>>("/api/picklists", ByggKmaApiFactory.JsonOptions);
        var pl3 = summaries!.Single(p => p.PicklistNumber == "PL-2026-003");
        var before = (await client.GetFromJsonAsync<PicklistDetailDto>($"/api/picklists/{pl3.Id}", ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(PicklistStatus.UnderPlock, before.Status);
        var requestedCost = before.Items.Sum(i => i.RequestedQuantity * i.UnitPriceSnapshotSek);
        Assert.Equal(requestedCost, before.TotalCostSek);

        var regBefore = await GetArticleAsync(client, "REG-45X95");
        var spackBefore = await GetArticleAsync(client, "SPACK-GIPS-10");

        // Packing keeps the recorded quantities: the unpicked rows stay at 0.
        var packResp = await SetStatusAsync(client, pl3.Id, PicklistStatus.Packad);
        Assert.Equal(HttpStatusCode.OK, packResp.StatusCode);
        var packed = (await packResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(0m, packed.Items.Single(i => i.ArticleSku == "SPACK-GIPS-10").PickedQuantity);
        Assert.Equal(15m, packed.Items.Single(i => i.ArticleSku == "REG-45X95").PickedQuantity);

        var pickedCost = before.Items.Sum(i => i.PickedQuantity * i.UnitPriceSnapshotSek);
        Assert.True(pickedCost < requestedCost);
        Assert.Equal(pickedCost, packed.TotalCostSek);
        Assert.Equal(15m * packed.Items.Single(i => i.ArticleSku == "REG-45X95").UnitPriceSnapshotSek,
            packed.Items.Single(i => i.ArticleSku == "REG-45X95").LineCostSek);
        Assert.Equal(0m, packed.Items.Single(i => i.ArticleSku == "SPACK-GIPS-10").LineCostSek);

        // Dispatch deducts what was picked and releases the whole reservation.
        var dispatchResp = await SetStatusAsync(client, pl3.Id, PicklistStatus.Skickad);
        Assert.Equal(HttpStatusCode.OK, dispatchResp.StatusCode);
        var dispatched = (await dispatchResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(pickedCost, dispatched.TotalCostSek);

        var regAfter = await GetArticleAsync(client, "REG-45X95");
        Assert.Equal(regBefore.StockQuantity - 15m, regAfter.StockQuantity);
        Assert.Equal(regBefore.ReservedQuantity - 30m, regAfter.ReservedQuantity);

        var spackAfter = await GetArticleAsync(client, "SPACK-GIPS-10");
        Assert.Equal(spackBefore.StockQuantity, spackAfter.StockQuantity);
        Assert.Equal(spackBefore.ReservedQuantity - 3m, spackAfter.ReservedQuantity);

        // No withdrawal for the unpicked row, only a released reservation.
        Assert.DoesNotContain(dispatched.Movements, m => m.ArticleSku == "SPACK-GIPS-10" && m.MovementType == StockMovementType.Uttag);
        var release = Assert.Single(dispatched.Movements, m => m.ArticleSku == "SPACK-GIPS-10" && m.ReservedDelta < 0m);
        Assert.Equal(StockMovementType.Reservation, release.MovementType);
        Assert.Equal(0m, release.QuantityDelta);
        Assert.Equal(-3m, release.ReservedDelta);

        var regWithdrawal = Assert.Single(dispatched.Movements, m => m.ArticleSku == "REG-45X95" && m.MovementType == StockMovementType.Uttag);
        Assert.Equal(-15m, regWithdrawal.QuantityDelta);
        Assert.Equal(-30m, regWithdrawal.ReservedDelta);

        // A row that was never picked cannot be returned.
        var spackItem = dispatched.Items.Single(i => i.ArticleSku == "SPACK-GIPS-10");
        var returnResp = await client.PostAsJsonAsync(
            $"/api/picklists/{pl3.Id}/returns",
            new ReturnMaterialsRequest("Testare", "Test", [new ReturnItemInput(spackItem.Id, 1m, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, returnResp.StatusCode);
    }

    [Fact]
    public async Task PackingAfterPickingStarted_WithNothingPicked_IsRejected()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var pl = await CreateApprovedPicklistAsync(client, ("REG-45X95", 4m), ("GIPS-STD-13", 2m));
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, pl.Id, PicklistStatus.UnderPlock)).StatusCode);

        var packResp = await SetStatusAsync(client, pl.Id, PicklistStatus.Packad);
        Assert.Equal(HttpStatusCode.BadRequest, packResp.StatusCode);
        Assert.Contains("Inget är plockat", await packResp.Content.ReadAsStringAsync());

        // Nothing was silently filled in.
        var detail = (await client.GetFromJsonAsync<PicklistDetailDto>($"/api/picklists/{pl.Id}", ByggKmaApiFactory.JsonOptions))!;
        Assert.Equal(PicklistStatus.UnderPlock, detail.Status);
        Assert.All(detail.Items, i => Assert.Equal(0m, i.PickedQuantity));
    }

    [Fact]
    public async Task Approval_RecordsReservationAsReservedChange_NotAsStockLeaving()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var regBefore = await GetArticleAsync(client, "REG-45X95");
        var approved = await CreateApprovedPicklistAsync(client, ("REG-45X95", 4m));

        var reservation = Assert.Single(approved.Movements, m => m.MovementType == StockMovementType.Reservation);
        Assert.Equal(0m, reservation.QuantityDelta);
        Assert.Equal(4m, reservation.ReservedDelta);
        Assert.Equal(regBefore.StockQuantity, reservation.ResultingStock);

        // Packed straight from "approved" (without pick mode) ships as ordered.
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(client, approved.Id, PicklistStatus.Packad)).StatusCode);
        var dispatchResp = await SetStatusAsync(client, approved.Id, PicklistStatus.Skickad);
        Assert.Equal(HttpStatusCode.OK, dispatchResp.StatusCode);
        var dispatched = (await dispatchResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;

        var withdrawal = Assert.Single(dispatched.Movements, m => m.MovementType == StockMovementType.Uttag);
        Assert.Equal(-4m, withdrawal.QuantityDelta);
        Assert.Equal(-4m, withdrawal.ReservedDelta);

        // The history adds up to the article's balances.
        var regAfter = await GetArticleAsync(client, "REG-45X95");
        Assert.Equal(regAfter.StockQuantity - regBefore.StockQuantity, dispatched.Movements.Sum(m => m.QuantityDelta));
        Assert.Equal(regAfter.ReservedQuantity - regBefore.ReservedQuantity, dispatched.Movements.Sum(m => m.ReservedDelta));
    }

    [Fact]
    public async Task Timestamps_AreSentAsUtc_AndOffsetlessInputIsReadAsUtc()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        // Values read back from SQLite have no DateTimeKind; they must still carry a "Z".
        using (var list = JsonDocument.Parse(await client.GetStringAsync("/api/picklists")))
        {
            Assert.NotEmpty(list.RootElement.EnumerateArray());
            foreach (var pl in list.RootElement.EnumerateArray())
            {
                Assert.EndsWith("Z", pl.GetProperty("createdAt").GetString());
                Assert.EndsWith("Z", pl.GetProperty("neededByDate").GetString());
            }
        }

        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var articles = await client.GetFromJsonAsync<List<ArticleDto>>("/api/articles", ByggKmaApiFactory.JsonOptions);
        var resp = await client.PostAsJsonAsync("/api/picklists", new
        {
            projectId = projects!.Single(p => p.Code == "PRJ-2026-101").Id,
            title = "Tidszontest",
            createdBy = "Testare",
            neededByDate = "2027-01-15T06:00:00",
            items = new[] { new { articleId = articles!.Single(a => a.Sku == "REG-45X95").Id, requestedQuantity = 1m } }
        });
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);
        using var created = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
        Assert.Equal("2027-01-15T06:00:00Z", created.RootElement.GetProperty("neededByDate").GetString());
    }

    [Fact]
    public async Task ExistingDatabase_GetsReservedDeltaColumn_AndOldReservationRowsAreConverted()
    {
        using var connection = new SqliteConnection("DataSource=:memory:");
        connection.Open();
        var options = new DbContextOptionsBuilder<ByggKmaDbContext>().UseSqlite(connection).Options;

        await using (var db = new ByggKmaDbContext(options))
        {
            await new ByggKmaSeeder(db).SeedAsync();
        }

        // Turn it into a database from before ReservedDelta: reservations stored as negative
        // stock changes, plus a dispatch of 15 of the 30 reserved studs on PL-2026-003.
        using (var command = connection.CreateCommand())
        {
            command.CommandText =
                """
                UPDATE "StockMovements" SET "QuantityDelta" = CAST(-CAST("ReservedDelta" AS REAL) AS TEXT)
                WHERE "MovementType" = 'Reservation';
                ALTER TABLE "StockMovements" DROP COLUMN "ReservedDelta";
                INSERT INTO "StockMovements" ("ArticleId", "PicklistId", "MovementType", "QuantityDelta", "ResultingStock", "UnitCostSek", "PerformedBy", "Note", "CreatedAt")
                SELECT "ArticleId", "PicklistId", 'Uttag', '-15.0', "ResultingStock", "UnitCostSek", 'Testare', 'Gammalt uttag', "CreatedAt"
                FROM "StockMovements" WHERE "MovementType" = 'Reservation' AND CAST("QuantityDelta" AS REAL) = -30;
                """;
            command.ExecuteNonQuery();
        }

        await using (var db = new ByggKmaDbContext(options))
        {
            await new ByggKmaSeeder(db).SeedAsync();

            var reservations = await db.StockMovements.Where(m => m.MovementType == StockMovementType.Reservation).ToListAsync();
            Assert.Equal(5, reservations.Count);
            Assert.All(reservations, m =>
            {
                Assert.Equal(0m, m.QuantityDelta);
                Assert.True(m.ReservedDelta > 0m);
            });

            var oldWithdrawal = await db.StockMovements.SingleAsync(m => m.Note == "Gammalt uttag");
            Assert.Equal(-15m, oldWithdrawal.QuantityDelta);
            Assert.Equal(-30m, oldWithdrawal.ReservedDelta);

            // Seeded withdrawals without a recorded reservation are left alone.
            var seededWithdrawals = await db.StockMovements
                .Where(m => m.MovementType == StockMovementType.Uttag && m.Note != "Gammalt uttag")
                .ToListAsync();
            Assert.NotEmpty(seededWithdrawals);
            Assert.All(seededWithdrawals, m => Assert.Equal(0m, m.ReservedDelta));
        }
    }
}
