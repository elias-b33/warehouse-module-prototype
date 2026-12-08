using System.Net.Http.Json;
using ByggKMA.Application.DTOs;

namespace ByggKMA.Tests;

public class ProjectSafetyArticlesTests
{
    [Fact]
    public async Task ProjectDetail_ListsOnlySafetyArticlesThatAreOnTheProjectsOwnPicklists()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        var projects = await client.GetFromJsonAsync<List<ProjectListItemDto>>("/api/projects", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(projects);

        // PRJ-2026-102 has PL-2026-001 with the epoxy mortar (requires both SDB and PPE).
        var malmslatt = Assert.Single(projects, p => p.Code == "PRJ-2026-102");
        var malmslattDetail = await client.GetFromJsonAsync<ProjectDetailDto>(
            $"/api/projects/{malmslatt.Id}", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(malmslattDetail);

        var epoxy = Assert.Single(malmslattDetail.SafetyArticles, a => a.Sku == "EPOXI-BRUK-5");
        Assert.True(epoxy.RequiresSafetyDataSheet);
        Assert.True(epoxy.RequiresPpe);
        Assert.Contains("PL-2026-001", epoxy.PicklistNumbers);
        Assert.True(epoxy.TotalQuantity > 0);

        // PRJ-2026-101 only orders plasterboard, studs, screws, filler and tape — none of
        // which need an SDB or PPE — so the list must be empty instead of showing the catalogue.
        var ekbacken = Assert.Single(projects, p => p.Code == "PRJ-2026-101");
        var ekbackenDetail = await client.GetFromJsonAsync<ProjectDetailDto>(
            $"/api/projects/{ekbacken.Id}", ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(ekbackenDetail);
        Assert.Empty(ekbackenDetail.SafetyArticles);

        // Every safety article on every project must trace back to one of that project's picklists.
        foreach (var project in projects)
        {
            var detail = await client.GetFromJsonAsync<ProjectDetailDto>(
                $"/api/projects/{project.Id}", ByggKmaApiFactory.JsonOptions);
            Assert.NotNull(detail);
            var ownPicklists = detail.Picklists.Select(p => p.PicklistNumber).ToHashSet();
            Assert.All(detail.SafetyArticles, a =>
            {
                Assert.True(a.RequiresSafetyDataSheet || a.RequiresPpe);
                Assert.NotEmpty(a.PicklistNumbers);
                Assert.All(a.PicklistNumbers, n => Assert.Contains(n, ownPicklists));
            });
        }
    }
}
