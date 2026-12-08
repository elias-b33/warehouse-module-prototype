using System.Net;
using System.Text;
using ByggKMA.Application.DTOs;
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

    [Fact]
    public async Task AugmentReview_WithThinkBlockAndMarkdownJsonFence_ParsesAndValidatesCleanly()
    {
        var wrappedContent = """
            <think>
            Låt mig granska gipsskivor och KMA-krav för projektet.
            Artikel 2 (PPE-MASK-P3) finns i katalogen. Artikel 777 finns inte.
            </think>
            Här är min granskning:
            ```json
            {
              "corroboratedKeys": ["SaknatTillbehör:2:ADD_ARTICLE"],
              "findings": [
                {
                  "severity": "Varning",
                  "category": "KmaSäkerhet",
                  "title": "P3-skydd rekommenderas vid slipning",
                  "explanation": "Gipsdamm kan överskrida hygieniskt gränsvärde vid kapning.",
                  "suggestedActionType": "ADD_ARTICLE",
                  "targetArticleId": 2,
                  "replacementArticleId": null,
                  "suggestedQuantity": 1,
                  "confidence": 0.92
                },
                {
                  "severity": "Förslag",
                  "category": "SaknatTillbehör",
                  "title": "Okänt artikel-ID ska nedgraderas",
                  "explanation": "Bör bli INFO_ONLY.",
                  "suggestedActionType": "ADD_ARTICLE",
                  "targetArticleId": 777,
                  "replacementArticleId": null,
                  "suggestedQuantity": 1,
                  "confidence": 0.80
                }
              ]
            }
            ```
            """;

        var openAiEnvelope = System.Text.Json.JsonSerializer.Serialize(new
        {
            choices = new[] { new { message = new { content = wrappedContent } } }
        });

        using var client = new HttpClient(new StubHttpMessageHandler(_ =>
            new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(openAiEnvelope, Encoding.UTF8, "application/json")
            }));

        var store = new AiRuntimeConfigurationStore(new AiProviderOptions(), readEnvironmentVariables: false);
        store.Update(new UpdateAiConfigRequest(
            PresetId: AiRuntimeConfigurationStore.PresetOllamaLocal,
            ProviderName: null,
            BaseUrl: null,
            Model: "qwen3:8b",
            ApiKey: null));

        var provider = new OpenAiCompatibleAiReviewProvider(
            client, store, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);

        var result = await provider.AugmentReviewAsync(CreateSampleContext());

        Assert.True(result.LlmUsed);
        Assert.Equal("Live LLM", result.Mode);
        Assert.Equal("qwen3:8b", result.ModelName);
        Assert.Equal(2, result.AdditionalFindings.Count);
        Assert.Equal(2, result.AdditionalFindings[0].TargetArticleId);
        Assert.Equal(SuggestedActionType.ADD_ARTICLE, result.AdditionalFindings[0].SuggestedActionType);
        Assert.Null(result.AdditionalFindings[1].TargetArticleId);
        Assert.Equal(SuggestedActionType.INFO_ONLY, result.AdditionalFindings[1].SuggestedActionType);
    }

    [Fact]
    public async Task OllamaLocalPreset_EnablesLiveLlmWithoutApiKey_AndOmitsAuthorizationHeader()
    {
        HttpRequestMessage? capturedRequest = null;

        var openAiEnvelope = System.Text.Json.JsonSerializer.Serialize(new
        {
            choices = new[] { new { message = new { content = "{\"corroboratedKeys\":[],\"findings\":[]}" } } }
        });

        using var client = new HttpClient(new StubHttpMessageHandler(req =>
        {
            capturedRequest = req;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(openAiEnvelope, Encoding.UTF8, "application/json")
            };
        }));

        var store = new AiRuntimeConfigurationStore(new AiProviderOptions(), readEnvironmentVariables: false);
        var updated = store.Update(new UpdateAiConfigRequest(
            PresetId: AiRuntimeConfigurationStore.PresetOllamaLocal,
            ProviderName: null,
            BaseUrl: null,
            Model: null,
            ApiKey: null,
            ClearApiKey: true));

        Assert.True(updated.IsLiveLlmEnabled);
        Assert.False(updated.HasApiKey);
        Assert.False(updated.RequiresApiKey);
        Assert.Equal("http://localhost:11434/v1", updated.BaseUrl);
        Assert.Equal("mistral-small3.1", updated.Model);
        Assert.Equal(60, updated.TimeoutSeconds);

        var provider = new OpenAiCompatibleAiReviewProvider(
            client, store, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);

        var result = await provider.AugmentReviewAsync(CreateSampleContext());

        Assert.True(result.LlmUsed);
        Assert.NotNull(capturedRequest);
        Assert.Equal("http://localhost:11434/v1/chat/completions", capturedRequest!.RequestUri!.ToString());
        Assert.Null(capturedRequest.Headers.Authorization);
    }

    [Fact]
    public async Task MistralEuPreset_TargetsMistralParisEndpoint_WithDefaultModelAndBearerAuth()
    {
        HttpRequestMessage? capturedRequest = null;
        string? capturedBody = null;

        var openAiEnvelope = System.Text.Json.JsonSerializer.Serialize(new
        {
            choices = new[] { new { message = new { content = "{\"corroboratedKeys\":[],\"findings\":[]}" } } }
        });

        using var client = new HttpClient(new StubHttpMessageHandler(req =>
        {
            capturedRequest = req;
            capturedBody = req.Content!.ReadAsStringAsync().GetAwaiter().GetResult();
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(openAiEnvelope, Encoding.UTF8, "application/json")
            };
        }));

        var store = new AiRuntimeConfigurationStore(new AiProviderOptions(), readEnvironmentVariables: false);
        var updated = store.Update(new UpdateAiConfigRequest(
            PresetId: AiRuntimeConfigurationStore.PresetMistralEu,
            ProviderName: null,
            BaseUrl: null,
            Model: null,
            ApiKey: "mistral-eu-secret-123"));

        Assert.True(updated.IsLiveLlmEnabled);
        Assert.True(updated.HasApiKey);
        Assert.Equal("https://api.mistral.ai/v1", updated.BaseUrl);
        Assert.Equal("mistral-small-latest", updated.Model);
        Assert.Equal("EU (Frankrike)", updated.DataResidency);
        Assert.Equal(30, updated.TimeoutSeconds);

        var provider = new OpenAiCompatibleAiReviewProvider(
            client, store, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);

        var result = await provider.AugmentReviewAsync(CreateSampleContext());

        Assert.True(result.LlmUsed);
        Assert.NotNull(capturedRequest);
        Assert.Equal("https://api.mistral.ai/v1/chat/completions", capturedRequest!.RequestUri!.ToString());
        Assert.Equal("Bearer", capturedRequest.Headers.Authorization?.Scheme);
        Assert.Equal("mistral-eu-secret-123", capturedRequest.Headers.Authorization?.Parameter);
        Assert.Contains("\"model\":\"mistral-small-latest\"", capturedBody);
    }

    [Fact]
    public async Task TestConnectionAsync_DiscoversModelsFromOpenAiCompatibleModelsEndpoint()
    {
        var modelsJson = """
        {
          "object": "list",
          "data": [
            { "id": "mistral-small3.1" },
            { "id": "gemma3:12b" },
            { "id": "qwen3:8b" }
          ]
        }
        """;

        using var client = new HttpClient(new StubHttpMessageHandler(req =>
        {
            Assert.Equal(HttpMethod.Get, req.Method);
            Assert.Equal("http://localhost:11434/v1/models", req.RequestUri!.ToString());
            Assert.Null(req.Headers.Authorization);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(modelsJson, Encoding.UTF8, "application/json")
            };
        }));

        var store = new AiRuntimeConfigurationStore(new AiProviderOptions(), readEnvironmentVariables: false);
        store.Update(new UpdateAiConfigRequest(AiRuntimeConfigurationStore.PresetOllamaLocal, null, null, null, null));

        var provider = new OpenAiCompatibleAiReviewProvider(
            client, store, NullLogger<OpenAiCompatibleAiReviewProvider>.Instance);

        var testResult = await provider.TestConnectionAsync();

        Assert.True(testResult.Success);
        Assert.Equal(3, testResult.DiscoveredModels.Count);
        Assert.Contains("mistral-small3.1", testResult.DiscoveredModels);
        Assert.Contains("qwen3:8b", testResult.DiscoveredModels);
    }
}
