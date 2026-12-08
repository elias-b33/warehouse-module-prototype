using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Tests;

public class ApiErrorResponseTests
{
    [Fact]
    public async Task UnparseableRequest_ReturnsSwedishProblemDetails()
    {
        using var factory = new ByggKmaApiFactory();
        using var client = factory.CreateClient();

        using var body = new StringContent("{\"status\":\"Banan\"}", Encoding.UTF8, "application/json");
        var response = await client.PostAsync("/api/projects/1/kma-checks", body);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);

        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(ByggKmaApiFactory.JsonOptions);
        Assert.NotNull(problem);
        Assert.Equal("Uppgifterna kunde inte tolkas", problem.Title);
        Assert.False(string.IsNullOrWhiteSpace(problem.Detail));
        Assert.NotEmpty(problem.Errors);
    }
}
