using System.Net;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Unicode;
using ByggKMA.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ByggKMA.Tests;

public class ArchitectureSmokeTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public ArchitectureSmokeTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task HealthEndpoint_ReturnsOk()
    {
        var client = _factory.CreateClient();
        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("Healthy", body);
    }

    [Fact]
    public void DomainEnums_SerializeToExactApiContractStrings()
    {
        var options = new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            Encoder = JavaScriptEncoder.Create(UnicodeRanges.BasicLatin, UnicodeRanges.Latin1Supplement)
        };
        options.Converters.Add(new JsonStringEnumConverter());

        Assert.Equal("\"SundaHus A\"", JsonSerializer.Serialize(EcoCertification.SundaHusA, options));
        Assert.Equal("\"SundaHus B\"", JsonSerializer.Serialize(EcoCertification.SundaHusB, options));
        Assert.Equal("\"Ej krav\"", JsonSerializer.Serialize(EcoCertification.EjKrav, options));
        Assert.Equal("\"AI-modell\"", JsonSerializer.Serialize(FindingSource.AiModell, options));
        Assert.Equal("\"Fortnox Ekonomi\"", JsonSerializer.Serialize(IntegrationSystemName.FortnoxEkonomi, options));
        Assert.Equal("\"KMA-plattform\"", JsonSerializer.Serialize(IntegrationSystemName.KmaPlattform, options));
        Assert.Equal("\"Transport-API\"", JsonSerializer.Serialize(IntegrationSystemName.TransportApi, options));
        Assert.Equal("\"AI-tjänst\"", JsonSerializer.Serialize(IntegrationSystemName.AiTjanst, options));
        Assert.Equal("\"ÅtgärdKrävs\"", JsonSerializer.Serialize(KmaCheckStatus.ÅtgärdKrävs, options));
        Assert.Equal("\"ObligatorisktTillbehör\"", JsonSerializer.Serialize(AccessoryRuleType.ObligatorisktTillbehör, options));
        Assert.Equal("\"Öppen\"", JsonSerializer.Serialize(FindingResolutionStatus.Öppen, options));
        Assert.Equal("\"Köad\"", JsonSerializer.Serialize(IntegrationSyncStatus.Köad, options));

        // Round-trip deserialization check
        var parsedSystem = JsonSerializer.Deserialize<IntegrationSystemName>("\"Fortnox Ekonomi\"", options);
        Assert.Equal(IntegrationSystemName.FortnoxEkonomi, parsedSystem);
        var parsedAi = JsonSerializer.Deserialize<IntegrationSystemName>("\"AI-tjänst\"", options);
        Assert.Equal(IntegrationSystemName.AiTjanst, parsedAi);
    }
}
