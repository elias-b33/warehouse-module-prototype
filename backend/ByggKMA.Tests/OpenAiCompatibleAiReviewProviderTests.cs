using System.Net;
using System.Text;
using ByggKMA.Application.Interfaces;
using ByggKMA.Application.Services;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using ByggKMA.Infrastructure.Ai;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace ByggKMA.Tests;

public class OpenAiCompatibleAiReviewProviderTests
{
    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _handler;

        public StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> handler)
        {
            _handler = handler;
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(_handler(request));
    }

    private static AiReviewContext CreateSampleContext()
    {
        var article1 = new Article { Id = 1, Sku = "GIPS-STD-13", Name = "Gipsskiva Standard", Category = "Skivmaterial", Unit = "st" };
        var article2 = new Article { Id = 2, Sku = "PPE-MASK-P3", Name = "Andningsskydd P3", Category = "Skyddsutrustning (PPE)", Unit = "st" };
        var project = new Project { Id = 1, Code = "PRJ-1", Name = "Testprojekt", EnvironmentType = EnvironmentType.Inomhus };
        var picklist = new Picklist
        {
            Id = 1, PicklistNumber = "PL-1", ProjectId = 1, Project = project,
            Items = { new PicklistItem { Id = 1, ArticleId = 1, Article = article1, RequestedQuantity = 10m } }
        };
        var detFinding = new AiFindingCandidate(
            FindingSeverity.Kritisk, FindingCategory.SaknatTillbehör, FindingSource.Regelmotor,
            "Saknad skruv", "Beskrivning", SuggestedActionType.ADD_ARTICLE, 2, null, 1m, 0.98m);

        return new AiReviewContext(picklist, project, [article1, article2], [detFinding], "Auto");
    }

    [Fact]
    public async Task AugmentReview_WithoutApiKey_RunsInLocalHybridModeWithoutErrors()
    {
        var options = Options.Create(new AiProviderOptions { ApiKey = "" });
        using var client = new HttpClient(new StubHttpMessageHandler(_ => throw new InvalidOperationException("Should not call HTTP")));
        var provider = new OpenAiCompatibleAiReviewProvider(client, options, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);

        var result = await provider.AugmentReviewAsync(CreateSampleContext());

        Assert.False(result.LlmUsed);
        Assert.Equal("Hybrid Lokal", result.Mode);
        Assert.Empty(result.AdditionalFindings);
        Assert.NotNull(result.FallbackReason);
    }

    [Fact]
    public async Task AugmentReview_WithValidLlmJson_ParsesCorroborationAndFiltersHallucinatedArticleIds()
    {
        var innerJson = """
        {
          "corroboratedKeys": ["SaknatTillbehör:2:ADD_ARTICLE"],
          "findings": [
            {
              "severity": "Varning",
              "category": "KmaSäkerhet",
              "title": "Dammreducering rekommenderas vid kapning",
              "explanation": "Lägg till P3-skydd vid omfattande gipskapning.",
              "suggestedActionType": "ADD_ARTICLE",
              "targetArticleId": 2,
              "replacementArticleId": null,
              "suggestedQuantity": 2,
              "confidence": 0.91
            },
            {
              "severity": "Förslag",
              "category": "SaknatTillbehör",
              "title": "Hallucinerad artikel-ID nedgraderas säkert till INFO_ONLY",
              "explanation": "Artikel 99999 finns inte i katalogen.",
              "suggestedActionType": "ADD_ARTICLE",
              "targetArticleId": 99999,
              "replacementArticleId": null,
              "suggestedQuantity": 1,
              "confidence": 0.80
            }
          ]
        }
        """;

        var openAiEnvelope = System.Text.Json.JsonSerializer.Serialize(new
        {
            choices = new[]
            {
                new { message = new { content = innerJson } }
            }
        });

        using var client = new HttpClient(new StubHttpMessageHandler(_ =>
            new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(openAiEnvelope, Encoding.UTF8, "application/json")
            }));

        var options = Options.Create(new AiProviderOptions
        {
            ApiKey = "sk-test-key",
            Endpoint = "https://mock.llm.local/v1",
            Model = "gpt-4o-mini"
        });

        var provider = new OpenAiCompatibleAiReviewProvider(client, options, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);
        var result = await provider.AugmentReviewAsync(CreateSampleContext());

        Assert.True(result.LlmUsed);
        Assert.Equal("Live LLM", result.Mode);
        Assert.Contains(DeterministicPicklistAnalyzer.BuildFindingKey(FindingCategory.SaknatTillbehör, 2, SuggestedActionType.ADD_ARTICLE), result.CorroboratedFindingKeys);
        Assert.Equal(2, result.AdditionalFindings.Count);

        var validAdd = result.AdditionalFindings[0];
        Assert.Equal(FindingSource.AiModell, validAdd.Source);
        Assert.Equal(SuggestedActionType.ADD_ARTICLE, validAdd.SuggestedActionType);
        Assert.Equal(2, validAdd.TargetArticleId);

        var hallucinated = result.AdditionalFindings[1];
        Assert.Null(hallucinated.TargetArticleId);
        Assert.Equal(SuggestedActionType.INFO_ONLY, hallucinated.SuggestedActionType);
    }

    [Fact]
    public async Task AugmentReview_WhenExternalLlmReturns503_FallsBackGracefullyToLocalHybrid()
    {
        using var client = new HttpClient(new StubHttpMessageHandler(_ =>
            new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)));

        var options = Options.Create(new AiProviderOptions
        {
            ApiKey = "sk-test-key",
            Endpoint = "https://mock.llm.local/v1",
            Model = "gpt-4o-mini"
        });

        var provider = new OpenAiCompatibleAiReviewProvider(client, options, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);
        var result = await provider.AugmentReviewAsync(CreateSampleContext());

        Assert.False(result.LlmUsed);
        Assert.Equal("Hybrid Lokal", result.Mode);
        Assert.Contains("503", result.FallbackReason);
    }
}
