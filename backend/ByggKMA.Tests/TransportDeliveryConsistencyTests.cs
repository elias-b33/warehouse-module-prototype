using System.Net;
using System.Net.Http.Json;
using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Enums;
using ByggKMA.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;

namespace ByggKMA.Tests;

/// <summary>
/// Signing for a delivery dispatches the linked picklist. If that dispatch is rejected,
/// the transport must not be left saved as delivered while the picklist is not.
/// </summary>
public class TransportDeliveryConsistencyTests
{
    [Fact]
    public async Task RejectedDispatch_LeavesTransportUndelivered()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        var articles = await client.GetFromJsonAsync<List<ArticleDto>>(
            "/api/articles?search=REG-45X95&includeInactive=true", ByggKmaApiFactory.JsonOptions);
        var article = Assert.Single(articles!, a => a.Sku == "REG-45X95");

        var createResp = await client.PostAsJsonAsync(
            "/api/picklists",
            new CreatePicklistRequest(
                projects![0].Id, "Leveranstest", "Testare", DateTime.UtcNow.AddDays(3), null,
                [new CreatePicklistItemRequest(article.Id, 10m, null)]),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var picklist = (await createResp.Content.ReadFromJsonAsync<PicklistDetailDto>(ByggKmaApiFactory.JsonOptions))!;

        foreach (var status in new[] { PicklistStatus.Godkänd, PicklistStatus.Packad })
        {
            var resp = await client.PostAsJsonAsync(
                $"/api/picklists/{picklist.Id}/status",
                new UpdatePicklistStatusRequest(status, "Testare", null),
                ByggKmaApiFactory.JsonOptions);
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
        }

        var bookResp = await client.PostAsJsonAsync(
            "/api/transports",
            new CreateTransportOrderRequest(picklist.Id, "Flakbil", 1800m, "Erik Nyström", DateTime.UtcNow.AddDays(1), null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.Created, bookResp.StatusCode);
        var transport = (await bookResp.Content.ReadFromJsonAsync<TransportOrderDto>(ByggKmaApiFactory.JsonOptions))!;

        // Physical stock disappears before the truck arrives (e.g. counted wrong), so dispatch must fail.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ByggKmaDbContext>();
            var entity = db.Articles.Single(a => a.Id == article.Id);
            entity.StockQuantity = 0m;
            await db.SaveChangesAsync();
        }

        var deliverResp = await client.PostAsJsonAsync(
            $"/api/transports/{transport.Id}/status",
            new UpdateTransportStatusRequest(TransportStatus.Levererad, "Erik Nyström", "Johan Lindqvist", null),
            ByggKmaApiFactory.JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, deliverResp.StatusCode);

        var transports = await client.GetFromJsonAsync<List<TransportOrderDto>>("/api/transports", ByggKmaApiFactory.JsonOptions);
        var after = Assert.Single(transports!, t => t.Id == transport.Id);
        Assert.NotEqual(TransportStatus.Levererad, after.Status);
        Assert.Null(after.DeliveredAt);

        var picklistAfter = await client.GetFromJsonAsync<PicklistDetailDto>(
            $"/api/picklists/{picklist.Id}", ByggKmaApiFactory.JsonOptions);
        Assert.Equal(PicklistStatus.Packad, picklistAfter!.Status);
    }
}
