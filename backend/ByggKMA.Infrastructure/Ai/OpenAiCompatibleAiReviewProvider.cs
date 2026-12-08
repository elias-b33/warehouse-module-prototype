using System.Net.Http.Headers;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Unicode;
using ByggKMA.Application.Common;
using ByggKMA.Application.Interfaces;
using ByggKMA.Application.Services;
using ByggKMA.Domain.Enums;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace ByggKMA.Infrastructure.Ai;

public class OpenAiCompatibleAiReviewProvider : IAiReviewProvider
{
    private const string LocalModeLabel = "Hybrid Lokal";
    private const string LiveModeLabel = "Live LLM";
    private const string LocalProviderName = "ByggKMA Deterministisk Regelmotor + Heuristik";
    private const string LocalModelName = "byggkma-rules-v1";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        Encoder = JavaScriptEncoder.Create(UnicodeRanges.BasicLatin, UnicodeRanges.Latin1Supplement)
    };

    private readonly HttpClient _httpClient;
    private readonly AiProviderOptions _options;
    private readonly ILogger<OpenAiCompatibleAiReviewProvider> _logger;

    public OpenAiCompatibleAiReviewProvider(
        HttpClient httpClient,
        IOptions<AiProviderOptions> options,
        ILogger<OpenAiCompatibleAiReviewProvider> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
    }

    public AiProviderStatusInfo GetStatus()
    {
        var configured = _options.IsLiveLlmConfigured;
        var model = _options.ResolveModel();
        var baseUrl = _options.ResolveBaseUrl();

        if (!configured)
        {
            return new AiProviderStatusInfo(
                LocalModeLabel,
                LocalProviderName,
                LocalModelName,
                false,
                "Kör 100 % lokalt utan extern API-nyckel. Ange AiProvider:ApiKey (eller miljövariabel AI_API_KEY) för att aktivera Live LLM.",
                "Lokal hybridmotor (ingen extern nyckel krävs)");
        }

        return new AiProviderStatusInfo(
            LiveModeLabel,
            $"{_options.Provider} (OpenAI-kompatibel) + Deterministisk Regelmotor",
            model,
            true,
            $"Live LLM aktivt konfigurerad mot {baseUrl} med modell {model} och automatisk fallback till lokal regelmotor.",
            NormalizeChatCompletionsUrl(baseUrl));
    }

    public async Task<AiProviderEvaluationResult> AugmentReviewAsync(
        AiReviewContext context,
        CancellationToken cancellationToken = default)
    {
        var apiKey = _options.ResolveApiKey();
        var forceLocal = string.Equals(context.ForceMode, "LocalHybrid", StringComparison.OrdinalIgnoreCase);

        if (forceLocal)
        {
            return CreateLocalResult("Lokalt hybridläge (deterministisk regelmotor) valt för körningen.");
        }

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return CreateLocalResult("Ingen extern LLM API-nyckel konfigurerad — kör deterministisk hybridmotor.");
        }

        var endpoint = NormalizeChatCompletionsUrl(_options.ResolveBaseUrl());
        var model = _options.ResolveModel();

        try
        {
            var payload = BuildChatCompletionPayload(context, model);
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
            request.Content = new StringContent(
                JsonSerializer.Serialize(payload, JsonOptions),
                Encoding.UTF8,
                "application/json");

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(25));

            using var response = await _httpClient.SendAsync(request, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                var statusCode = (int)response.StatusCode;
                _logger.LogWarning(
                    "Live LLM AI-review returnerade HTTP {StatusCode} från {Endpoint}. Faller tillbaka till deterministisk regelmotor.",
                    statusCode,
                    endpoint);

                return CreateLocalResult(
                    $"Extern AI-tjänst svarade HTTP {statusCode} — föll tillbaka till deterministisk hybridmotor.");
            }

            var rawResponse = await response.Content.ReadAsStringAsync(timeoutCts.Token);
            var (additionalFindings, corroboratedKeys) = ParseAndValidateLlmResponse(rawResponse, context);

            return new AiProviderEvaluationResult(
                LlmUsed: true,
                Mode: LiveModeLabel,
                ProviderName: $"{_options.Provider} + ByggKMA Regelmotor",
                ModelName: model,
                FallbackReason: null,
                AdditionalFindings: additionalFindings,
                CorroboratedFindingKeys: corroboratedKeys);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(
                ex,
                "Fel vid anrop mot extern LLM ({Endpoint}). Faller tillbaka till deterministisk hybridmotor.",
                endpoint);

            return CreateLocalResult(
                $"Extern AI-tjänst kunde inte nås ({ex.GetType().Name}) — föll tillbaka till deterministisk hybridmotor.");
        }
    }

    private static AiProviderEvaluationResult CreateLocalResult(string fallbackReason) =>
        new(
            LlmUsed: false,
            Mode: LocalModeLabel,
            ProviderName: LocalProviderName,
            ModelName: LocalModelName,
            FallbackReason: fallbackReason,
            AdditionalFindings: Array.Empty<AiFindingCandidate>(),
            CorroboratedFindingKeys: new HashSet<string>(StringComparer.OrdinalIgnoreCase));

    private static string NormalizeChatCompletionsUrl(string baseUrl)
    {
        var trimmed = baseUrl.TrimEnd('/');
        return trimmed.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase)
            ? trimmed
            : $"{trimmed}/chat/completions";
    }

    private static object BuildChatCompletionPayload(AiReviewContext context, string model)
    {
        var systemPrompt = """
            Du är en svensk bygg- och KMA-expert (Kvalitet, Miljö, Arbetsmiljö) som granskar materialplocklistor för bygg- och anläggningsentreprenad.
            Svara ALLTID med ett giltigt JSON-objekt enligt schemat:
            {
              "corroboratedKeys": ["Category:TargetArticleId:ActionType"],
              "findings": [
                {
                  "severity": "Kritisk" | "Varning" | "Förslag",
                  "category": "SaknatTillbehör" | "Dimensionskrock" | "Miljöklassning" | "KmaSäkerhet" | "Lagersaldo" | "Budget",
                  "title": "Kort tydlig rubrik på svenska",
                  "explanation": "Konkret byggteknisk och KMA-mässig förklaring på svenska",
                  "suggestedActionType": "ADD_ARTICLE" | "REPLACE_ARTICLE" | "ADJUST_QTY" | "INFO_ONLY",
                  "targetArticleId": 123,
                  "replacementArticleId": null,
                  "suggestedQuantity": 2,
                  "confidence": 0.90
                }
              ]
            }
            Använd ENDAST artikel-ID:n som finns i den bifogade artikelkatalogen. Duplicera inte fynd som redan fångats av regelmotorn utan ange hellre deras nycklar i corroboratedKeys och lägg endast till kompletterande insikter.
            """;

        var userPayload = new
        {
            project = new
            {
                context.Project.Code,
                context.Project.Name,
                environmentType = context.Project.EnvironmentType.ToApiString(),
                kmaStatus = context.Project.KmaStatus.ToApiString(),
                context.Project.KmaRequirements,
                context.Project.BudgetSek
            },
            picklist = new
            {
                context.Picklist.PicklistNumber,
                context.Picklist.Title,
                context.Picklist.Notes,
                context.Picklist.TotalCostSek,
                context.Picklist.TotalWeightKg,
                items = context.Picklist.Items.Select(i => new
                {
                    i.ArticleId,
                    sku = i.Article?.Sku,
                    name = i.Article?.Name,
                    category = i.Article?.Category,
                    i.RequestedQuantity,
                    unit = i.Article?.Unit,
                    dimensionMm = i.Article?.DimensionMm,
                    environmentClass = i.Article?.EnvironmentClass.ToApiString(),
                    ecoCertification = i.Article?.EcoCertification.ToApiString(),
                    requiresSdb = i.Article?.RequiresSafetyDataSheet,
                    requiresPpe = i.Article?.RequiresPpe
                })
            },
            alreadyDetectedByRuleEngine = context.DeterministicFindings.Select(f => new
            {
                key = DeterministicPicklistAnalyzer.BuildFindingKey(f.Category, f.TargetArticleId, f.SuggestedActionType),
                severity = f.Severity.ToApiString(),
                category = f.Category.ToApiString(),
                f.Title
            }),
            availableCatalog = context.ActiveCatalog.Select(a => new
            {
                a.Id,
                a.Sku,
                a.Name,
                a.Category,
                a.Unit,
                a.DimensionMm,
                environmentClass = a.EnvironmentClass.ToApiString(),
                ecoCertification = a.EcoCertification.ToApiString(),
                availableQuantity = a.AvailableQuantity
            })
        };

        return new
        {
            model,
            temperature = 0.1,
            response_format = new { type = "json_object" },
            messages = new object[]
            {
                new { role = "system", content = systemPrompt },
                new { role = "user", content = JsonSerializer.Serialize(userPayload, JsonOptions) }
            }
        };
    }

    private static (IReadOnlyList<AiFindingCandidate> Findings, IReadOnlySet<string> CorroboratedKeys) ParseAndValidateLlmResponse(
        string rawResponse,
        AiReviewContext context)
    {
        var validArticleIds = context.ActiveCatalog.Select(a => a.Id).ToHashSet();
        var results = new List<AiFindingCandidate>();
        var corroborated = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        using var outerDoc = JsonDocument.Parse(rawResponse);
        if (!outerDoc.RootElement.TryGetProperty("choices", out var choices) ||
            choices.ValueKind != JsonValueKind.Array ||
            choices.GetArrayLength() == 0)
        {
            return (results, corroborated);
        }

        var content = choices[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString();

        if (string.IsNullOrWhiteSpace(content))
        {
            return (results, corroborated);
        }

        using var innerDoc = JsonDocument.Parse(content);
        var root = innerDoc.RootElement;

        if (root.TryGetProperty("corroboratedKeys", out var corrElem) && corrElem.ValueKind == JsonValueKind.Array)
        {
            foreach (var elem in corrElem.EnumerateArray())
            {
                var key = elem.GetString();
                if (!string.IsNullOrWhiteSpace(key))
                {
                    corroborated.Add(key.Trim());
                }
            }
        }

        if (!root.TryGetProperty("findings", out var findingsElem) || findingsElem.ValueKind != JsonValueKind.Array)
        {
            return (results, corroborated);
        }

        foreach (var item in findingsElem.EnumerateArray())
        {
            var title = item.TryGetProperty("title", out var t) ? t.GetString()?.Trim() : null;
            var explanation = item.TryGetProperty("explanation", out var e) ? e.GetString()?.Trim() : null;
            if (string.IsNullOrWhiteSpace(title) || string.IsNullOrWhiteSpace(explanation))
            {
                continue;
            }

            var severityStr = item.TryGetProperty("severity", out var s) ? s.GetString() : null;
            var categoryStr = item.TryGetProperty("category", out var c) ? c.GetString() : null;
            var actionStr = item.TryGetProperty("suggestedActionType", out var a) ? a.GetString() : null;

            if (!EnumParser.TryParseApiValue<FindingSeverity>(severityStr, out var severity))
                severity = FindingSeverity.Förslag;

            if (!EnumParser.TryParseApiValue<FindingCategory>(categoryStr, out var category))
                category = FindingCategory.SaknatTillbehör;

            if (!EnumParser.TryParseApiValue<SuggestedActionType>(actionStr, out var actionType))
                actionType = SuggestedActionType.INFO_ONLY;

            int? targetArticleId = TryReadNullableInt(item, "targetArticleId");
            int? replacementArticleId = TryReadNullableInt(item, "replacementArticleId");
            decimal? suggestedQty = TryReadNullableDecimal(item, "suggestedQuantity");
            var confidence = TryReadNullableDecimal(item, "confidence") ?? 0.85m;
            confidence = Math.Clamp(confidence, 0.50m, 0.99m);

            // Strict catalog validation — reject hallucinated article IDs!
            if (targetArticleId.HasValue && !validArticleIds.Contains(targetArticleId.Value))
            {
                targetArticleId = null;
                actionType = SuggestedActionType.INFO_ONLY;
            }

            if (replacementArticleId.HasValue && !validArticleIds.Contains(replacementArticleId.Value))
            {
                replacementArticleId = null;
                if (actionType == SuggestedActionType.REPLACE_ARTICLE)
                {
                    actionType = SuggestedActionType.INFO_ONLY;
                }
            }

            if (actionType == SuggestedActionType.ADD_ARTICLE && !targetArticleId.HasValue)
            {
                actionType = SuggestedActionType.INFO_ONLY;
            }

            if (actionType == SuggestedActionType.REPLACE_ARTICLE &&
                (!targetArticleId.HasValue || !replacementArticleId.HasValue))
            {
                actionType = SuggestedActionType.INFO_ONLY;
            }

            if (actionType == SuggestedActionType.ADJUST_QTY &&
                (!targetArticleId.HasValue || suggestedQty is not > 0m))
            {
                actionType = SuggestedActionType.INFO_ONLY;
            }

            results.Add(new AiFindingCandidate(
                severity,
                category,
                FindingSource.AiModell,
                title,
                explanation,
                actionType,
                targetArticleId,
                replacementArticleId,
                suggestedQty is > 0m ? suggestedQty : null,
                confidence));
        }

        return (results, corroborated);
    }

    private static int? TryReadNullableInt(JsonElement elem, string prop)
    {
        if (!elem.TryGetProperty(prop, out var value) || value.ValueKind == JsonValueKind.Null)
            return null;

        return value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var parsed)
            ? parsed
            : null;
    }

    private static decimal? TryReadNullableDecimal(JsonElement elem, string prop)
    {
        if (!elem.TryGetProperty(prop, out var value) || value.ValueKind == JsonValueKind.Null)
            return null;

        return value.ValueKind == JsonValueKind.Number && value.TryGetDecimal(out var parsed)
            ? parsed
            : null;
    }
}
