using System.Diagnostics;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Text.Unicode;
using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Application.Services;
using ByggKMA.Domain.Enums;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace ByggKMA.Infrastructure.Ai;

public partial class OpenAiCompatibleAiReviewProvider : IAiReviewProvider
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
    private readonly IAiConfigurationStore _configStore;
    private readonly ILogger<OpenAiCompatibleAiReviewProvider> _logger;

    [ActivatorUtilitiesConstructor]
    public OpenAiCompatibleAiReviewProvider(
        HttpClient httpClient,
        IAiConfigurationStore configStore,
        ILogger<OpenAiCompatibleAiReviewProvider> logger)
    {
        _httpClient = httpClient;
        _configStore = configStore;
        _logger = logger;
    }

    /// <summary>
    /// Backwards-compatible constructor for direct unit tests passing <see cref="IOptions{AiProviderOptions}"/>.
    /// </summary>
    public OpenAiCompatibleAiReviewProvider(
        HttpClient httpClient,
        IOptions<AiProviderOptions> options,
        ILogger<OpenAiCompatibleAiReviewProvider> logger)
        : this(
            httpClient,
            new AiRuntimeConfigurationStore(options.Value, readEnvironmentVariables: false),
            logger)
    {
    }

    public AiProviderStatusInfo GetStatus()
    {
        var config = _configStore.GetSnapshot();

        if (!config.IsLiveLlmEnabled)
        {
            var reason = config.PresetId == AiRuntimeConfigurationStore.PresetLocalHybrid
                ? "Kör 100 % lokalt utan extern AI-tjänst. Konfigurera Mistral AI (EU), lokal Ollama eller Azure OpenAI för att aktivera kompletterande LLM-granskning."
                : $"{config.ProviderName} vald men saknar {(config.RequiresApiKey && string.IsNullOrWhiteSpace(config.ApiKey) ? "API-nyckel" : "Base URL")} — kör deterministisk hybridmotor som fallback.";

            return new AiProviderStatusInfo(
                LocalModeLabel,
                LocalProviderName,
                LocalModelName,
                false,
                reason,
                "Lokal hybridmotor (ingen extern nyckel krävs)");
        }

        var chatEndpoint = NormalizeChatCompletionsUrl(config.BaseUrl);
        return new AiProviderStatusInfo(
            LiveModeLabel,
            $"{config.ProviderName} + Deterministisk Regelmotor",
            config.Model,
            true,
            $"Live LLM aktivt konfigurerad mot {config.ProviderName} ({config.DataResidency}) med modell {config.Model} och automatisk fallback till lokal regelmotor.",
            chatEndpoint);
    }

    public async Task<AiProviderEvaluationResult> AugmentReviewAsync(
        AiReviewContext context,
        CancellationToken cancellationToken = default)
    {
        var config = _configStore.GetSnapshot();
        var forceLocal = string.Equals(context.ForceMode, "LocalHybrid", StringComparison.OrdinalIgnoreCase);

        if (forceLocal)
        {
            return CreateLocalResult("Lokalt hybridläge (deterministisk regelmotor) valt för körningen.");
        }

        if (!config.IsLiveLlmEnabled)
        {
            var fallback = config.PresetId == AiRuntimeConfigurationStore.PresetLocalHybrid
                ? "Ingen extern LLM aktiverad — kör deterministisk hybridmotor (100 % lokalt)."
                : $"{config.ProviderName} saknar nödvändig konfiguration (API-nyckel/URL) — kör deterministisk hybridmotor.";

            return CreateLocalResult(fallback);
        }

        var endpoint = NormalizeChatCompletionsUrl(config.BaseUrl);
        var model = config.Model;

        try
        {
            var payload = BuildChatCompletionPayload(context, model);
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);

            // Attach Bearer auth ONLY when an API key is configured (local Ollama / LM Studio needs no auth header)
            if (!string.IsNullOrWhiteSpace(config.ApiKey))
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", config.ApiKey);
            }

            request.Content = new StringContent(
                JsonSerializer.Serialize(payload, JsonOptions),
                Encoding.UTF8,
                "application/json");

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(config.TimeoutSeconds, 5, 300)));

            using var response = await _httpClient.SendAsync(request, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                var statusCode = (int)response.StatusCode;
                _logger.LogWarning(
                    "Live LLM AI-review ({Provider}) returnerade HTTP {StatusCode} från {Endpoint}. Faller tillbaka till deterministisk regelmotor.",
                    config.ProviderName,
                    statusCode,
                    endpoint);

                return CreateLocalResult(
                    $"Extern AI-tjänst ({config.ProviderName}) svarade HTTP {statusCode} — föll tillbaka till deterministisk hybridmotor.");
            }

            var rawResponse = await response.Content.ReadAsStringAsync(timeoutCts.Token);
            var (additionalFindings, corroboratedKeys) = ParseAndValidateLlmResponse(rawResponse, context);

            return new AiProviderEvaluationResult(
                LlmUsed: true,
                Mode: LiveModeLabel,
                ProviderName: $"{config.ProviderName} + ByggKMA Regelmotor",
                ModelName: model,
                FallbackReason: null,
                AdditionalFindings: additionalFindings,
                CorroboratedFindingKeys: corroboratedKeys);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(
                ex,
                "Fel vid anrop mot extern LLM ({Provider} / {Endpoint}). Faller tillbaka till deterministisk hybridmotor.",
                config.ProviderName,
                endpoint);

            return CreateLocalResult(
                $"Extern AI-tjänst ({config.ProviderName}) kunde inte nås ({ex.GetType().Name}) — föll tillbaka till deterministisk hybridmotor.");
        }
    }

    public async Task<AiConnectionTestResultDto> TestConnectionAsync(CancellationToken cancellationToken = default)
    {
        var sw = Stopwatch.StartNew();
        var config = _configStore.GetSnapshot();

        if (string.Equals(config.PresetId, AiRuntimeConfigurationStore.PresetLocalHybrid, StringComparison.OrdinalIgnoreCase))
        {
            sw.Stop();
            return new AiConnectionTestResultDto(
                Success: true,
                Message: "Lokal deterministisk regelmotor är aktiv och redo (100 % offline, inga externa anrop krävs).",
                LatencyMs: Math.Max(1, sw.ElapsedMilliseconds),
                DiscoveredModels: [LocalModelName]);
        }

        if (string.IsNullOrWhiteSpace(config.BaseUrl))
        {
            sw.Stop();
            return new AiConnectionTestResultDto(
                Success: false,
                Message: $"Ingen Base URL konfigurerad för {config.ProviderName}.",
                LatencyMs: Math.Max(1, sw.ElapsedMilliseconds),
                DiscoveredModels: Array.Empty<string>());
        }

        if (config.RequiresApiKey && string.IsNullOrWhiteSpace(config.ApiKey))
        {
            sw.Stop();
            return new AiConnectionTestResultDto(
                Success: false,
                Message: $"{config.ProviderName} kräver en giltig API-nyckel innan anslutningen kan testas.",
                LatencyMs: Math.Max(1, sw.ElapsedMilliseconds),
                DiscoveredModels: Array.Empty<string>());
        }

        var modelsUrl = NormalizeModelsUrl(config.BaseUrl);

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, modelsUrl);
            if (!string.IsNullOrWhiteSpace(config.ApiKey))
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", config.ApiKey);
            }

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(8));

            using var response = await _httpClient.SendAsync(request, timeoutCts.Token);
            sw.Stop();

            if (!response.IsSuccessStatusCode)
            {
                var statusCode = (int)response.StatusCode;
                var errMsg = statusCode is 401 or 403
                    ? $"Autentisering misslyckades (HTTP {statusCode}) mot {config.ProviderName}. Kontrollera API-nyckeln."
                    : $"{config.ProviderName} svarade med HTTP {statusCode} på {modelsUrl}.";

                return new AiConnectionTestResultDto(
                    Success: false,
                    Message: errMsg,
                    LatencyMs: Math.Max(1, sw.ElapsedMilliseconds),
                    DiscoveredModels: Array.Empty<string>());
            }

            var body = await response.Content.ReadAsStringAsync(timeoutCts.Token);
            var discoveredModels = ParseDiscoveredModels(body);
            var configuredModelFound = discoveredModels.Any(m =>
                string.Equals(m, config.Model, StringComparison.OrdinalIgnoreCase));

            var message = discoveredModels.Count > 0
                ? configuredModelFound
                    ? $"Anslutning till {config.ProviderName} lyckades ({sw.ElapsedMilliseconds} ms). Hittade {discoveredModels.Count} modeller och verifierade '{config.Model}'."
                    : $"Anslutning till {config.ProviderName} lyckades ({sw.ElapsedMilliseconds} ms). Hittade {discoveredModels.Count} modeller (vald modell '{config.Model}' kan behöva väljas i listan eller hämtas)."
                : $"Anslutning till {config.ProviderName} lyckades ({sw.ElapsedMilliseconds} ms), men inga modeller returnerades från /models.";

            return new AiConnectionTestResultDto(
                Success: true,
                Message: message,
                LatencyMs: Math.Max(1, sw.ElapsedMilliseconds),
                DiscoveredModels: discoveredModels);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !cancellationToken.IsCancellationRequested)
        {
            sw.Stop();
            var isLocal = AiRuntimeConfigurationStore.IsLocalEndpoint(config.BaseUrl);
            var message = isLocal
                ? $"Kunde inte nå lokal AI-tjänst ({config.ProviderName}) på {modelsUrl}. Kontrollera att Ollama/LM Studio är igång ({ex.GetType().Name})."
                : $"Kunde inte ansluta till {config.ProviderName} ({modelsUrl}): {ex.Message}";

            return new AiConnectionTestResultDto(
                Success: false,
                Message: message,
                LatencyMs: Math.Max(1, sw.ElapsedMilliseconds),
                DiscoveredModels: Array.Empty<string>());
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

    public static string NormalizeChatCompletionsUrl(string baseUrl)
    {
        var trimmed = baseUrl.Trim().TrimEnd('/');
        return trimmed.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase)
            ? trimmed
            : $"{trimmed}/chat/completions";
    }

    public static string NormalizeModelsUrl(string baseUrl)
    {
        var trimmed = baseUrl.Trim().TrimEnd('/');
        if (trimmed.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed[..^"/chat/completions".Length].TrimEnd('/');
        }

        return trimmed.EndsWith("/models", StringComparison.OrdinalIgnoreCase)
            ? trimmed
            : $"{trimmed}/models";
    }

    private static IReadOnlyList<string> ParseDiscoveredModels(string rawJson)
    {
        var models = new List<string>();
        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            var root = doc.RootElement;

            if (root.ValueKind == JsonValueKind.Object &&
                root.TryGetProperty("data", out var dataElem) &&
                dataElem.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in dataElem.EnumerateArray())
                {
                    if (item.ValueKind == JsonValueKind.Object &&
                        item.TryGetProperty("id", out var idElem))
                    {
                        var id = idElem.GetString()?.Trim();
                        if (!string.IsNullOrWhiteSpace(id))
                        {
                            models.Add(id);
                        }
                    }
                }
            }
            else if (root.ValueKind == JsonValueKind.Object &&
                     root.TryGetProperty("models", out var ollamaModels) &&
                     ollamaModels.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in ollamaModels.EnumerateArray())
                {
                    var name = item.TryGetProperty("name", out var n) ? n.GetString()?.Trim()
                        : item.TryGetProperty("id", out var id) ? id.GetString()?.Trim()
                        : null;
                    if (!string.IsNullOrWhiteSpace(name))
                    {
                        models.Add(name);
                    }
                }
            }
        }
        catch (JsonException)
        {
            // Non-standard payload; return empty list gracefully
        }

        return models
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(m => m, StringComparer.OrdinalIgnoreCase)
            .Take(50)
            .ToList();
    }

    private static object BuildChatCompletionPayload(AiReviewContext context, string model)
    {
        var systemPrompt = """
            Du är en svensk bygg- och KMA-expert (Kvalitet, Miljö, Arbetsmiljö) som granskar materialplocklistor för bygg- och anläggningsentreprenad.
            Svara ALLTID med ENDAST ett giltigt JSON-objekt enligt schemat:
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

    public static string ExtractJsonObject(string rawContent)
    {
        if (string.IsNullOrWhiteSpace(rawContent))
        {
            return "{}";
        }

        // 1. Strip <think>...</think> blocks produced by reasoning models (Qwen3, Mistral reasoning, DeepSeek)
        var cleaned = ThinkTagRegex().Replace(rawContent, string.Empty).Trim();

        // 2. Strip markdown code fences (```json ... ``` or ``` ... ```)
        var fenceMatch = MarkdownFenceRegex().Match(cleaned);
        if (fenceMatch.Success)
        {
            cleaned = fenceMatch.Groups["body"].Value.Trim();
        }
        else
        {
            cleaned = cleaned.Replace("```json", string.Empty, StringComparison.OrdinalIgnoreCase)
                             .Replace("```", string.Empty, StringComparison.OrdinalIgnoreCase)
                             .Trim();
        }

        // 3. Extract the balanced top-level JSON object from first '{' to matching '}'
        var startIdx = cleaned.IndexOf('{');
        if (startIdx < 0)
        {
            return cleaned;
        }

        var depth = 0;
        var inString = false;
        var escaped = false;

        for (var i = startIdx; i < cleaned.Length; i++)
        {
            var ch = cleaned[i];
            if (escaped)
            {
                escaped = false;
                continue;
            }

            if (ch == '\\' && inString)
            {
                escaped = true;
                continue;
            }

            if (ch == '"')
            {
                inString = !inString;
                continue;
            }

            if (inString)
            {
                continue;
            }

            if (ch == '{')
            {
                depth++;
            }
            else if (ch == '}')
            {
                depth--;
                if (depth == 0)
                {
                    return cleaned[startIdx..(i + 1)];
                }
            }
        }

        var lastBrace = cleaned.LastIndexOf('}');
        return lastBrace > startIdx ? cleaned[startIdx..(lastBrace + 1)] : cleaned[startIdx..];
    }

    private static (IReadOnlyList<AiFindingCandidate> Findings, IReadOnlySet<string> CorroboratedKeys) ParseAndValidateLlmResponse(
        string rawResponse,
        AiReviewContext context)
    {
        var validArticleIds = context.ActiveCatalog.Select(a => a.Id).ToHashSet();
        var picklistArticleIds = context.Picklist.Items.Select(i => i.ArticleId).ToHashSet();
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

        var jsonPayload = ExtractJsonObject(content);
        using var innerDoc = JsonDocument.Parse(jsonPayload);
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

            // Adjusting or replacing a row only makes sense for an article that is actually on the
            // picklist; otherwise the 1-click action would fail (or silently do nothing) when applied.
            if (actionType is SuggestedActionType.ADJUST_QTY or SuggestedActionType.REPLACE_ARTICLE &&
                !picklistArticleIds.Contains(targetArticleId!.Value))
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

    [GeneratedRegex(@"<think>.*?</think>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex ThinkTagRegex();

    [GeneratedRegex(@"```(?:json)?\s*(?<body>\{.*?\})\s*```", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex MarkdownFenceRegex();
}
