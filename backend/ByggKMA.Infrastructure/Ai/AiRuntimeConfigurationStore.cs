using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using Microsoft.Extensions.Options;

namespace ByggKMA.Infrastructure.Ai;

public sealed class AiRuntimeConfigurationStore : IAiConfigurationStore
{
    public const string PresetLocalHybrid = "local-hybrid";
    public const string PresetMistralEu = "mistral-eu";
    public const string PresetOllamaLocal = "ollama-local";
    public const string PresetAzureSe = "azure-se";
    public const string PresetOpenAiCompatible = "openai-compatible";

    private static readonly IReadOnlyList<AiPresetDto> BuiltInPresets =
    [
        new AiPresetDto(
            Id: PresetLocalHybrid,
            Label: "Lokal regelmotor (Offline)",
            ProviderName: "ByggKMA Regelmotor",
            DefaultBaseUrl: "",
            DefaultModel: "byggkma-rules-v1",
            RecommendedModels: ["byggkma-rules-v1"],
            RequiresApiKey: false,
            DataResidency: "100 % Lokal",
            ComplianceNote: "Ingen data lämnar maskinen. Deterministiska regler utan extern LLM."),

        new AiPresetDto(
            Id: PresetMistralEu,
            Label: "Mistral AI (EU / Paris)",
            ProviderName: "Mistral AI",
            DefaultBaseUrl: "https://api.mistral.ai/v1",
            DefaultModel: "mistral-small-latest",
            RecommendedModels: ["mistral-small-latest", "mistral-medium-latest", "ministral-8b-latest"],
            RequiresApiKey: true,
            DataResidency: "EU (Frankrike)",
            ComplianceNote: "Europeisk leverantör (GDPR / EU-datalagring). Rekommenderad för svenska entreprenadbolag."),

        new AiPresetDto(
            Id: PresetOllamaLocal,
            Label: "Ollama (Lokal on-prem)",
            ProviderName: "Ollama",
            DefaultBaseUrl: "http://localhost:11434/v1",
            DefaultModel: "mistral-small3.1",
            RecommendedModels: ["mistral-small3.1", "mistral:7b", "ministral-3:8b", "gemma3:12b", "qwen3:8b"],
            RequiresApiKey: false,
            DataResidency: "100 % On-prem (Lokal)",
            ComplianceNote: "Kör öppna modeller (t.ex. Mistral, Gemma, Qwen) helt lokalt utan API-nyckel eller molnöverföring."),

        new AiPresetDto(
            Id: PresetAzureSe,
            Label: "Azure OpenAI (Sweden Central)",
            ProviderName: "Azure OpenAI",
            DefaultBaseUrl: "https://DIN-RESURS.openai.azure.com/openai/v1",
            DefaultModel: "gpt-4.1-mini",
            RecommendedModels: ["gpt-4.1-mini", "gpt-4o-mini"],
            RequiresApiKey: true,
            DataResidency: "EU (Sverige)",
            ComplianceNote: "Svensk molnregion med företagsavtal (DPA) och ingen träning på kunddata."),

        new AiPresetDto(
            Id: PresetOpenAiCompatible,
            Label: "Annan OpenAI-kompatibel (LM Studio / vLLM / OpenAI)",
            ProviderName: "OpenAI-kompatibel",
            DefaultBaseUrl: "http://localhost:1234/v1",
            DefaultModel: "mistral-7b-instruct",
            RecommendedModels: ["gpt-4.1-mini", "gpt-4o-mini", "mistral-7b-instruct", "gemini-2.5-flash"],
            RequiresApiKey: false,
            DataResidency: "Valfri endpoint",
            ComplianceNote: "Stöder valfri OpenAI-kompatibel REST-endpoint via URL, modellnamn och valfri API-nyckel.")
    ];

    private static readonly Dictionary<string, AiPresetDto> PresetsById =
        BuiltInPresets.ToDictionary(p => p.Id, StringComparer.OrdinalIgnoreCase);

    private readonly Lock _sync = new();
    private AiRuntimeConfigSnapshot _current;

    public AiRuntimeConfigurationStore(IOptions<AiProviderOptions> options)
        : this(options.Value, readEnvironmentVariables: true)
    {
    }

    public AiRuntimeConfigurationStore(AiProviderOptions options, bool readEnvironmentVariables)
    {
        _current = BuildInitialSnapshot(options, readEnvironmentVariables);
    }

    public IReadOnlyList<AiPresetDto> GetPresets() => BuiltInPresets;

    public AiRuntimeConfigSnapshot GetSnapshot()
    {
        lock (_sync)
        {
            return _current;
        }
    }

    public AiConfigResponseDto GetPublicConfig()
    {
        var snapshot = GetSnapshot();
        return ToPublicDto(snapshot);
    }

    public AiConfigResponseDto Update(UpdateAiConfigRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PresetId) ||
            !PresetsById.TryGetValue(request.PresetId.Trim(), out var preset))
        {
            var allowed = string.Join(", ", BuiltInPresets.Select(p => p.Id));
            throw new BusinessRuleException(
                $"Okänd AI-preset '{request.PresetId}'. Tillåtna presets: {allowed}.");
        }

        if (request.TimeoutSeconds.HasValue && (request.TimeoutSeconds.Value < 5 || request.TimeoutSeconds.Value > 300))
        {
            throw new BusinessRuleException("TimeoutSeconds måste vara mellan 5 och 300 sekunder.");
        }

        lock (_sync)
        {
            var switchingPreset = !string.Equals(_current.PresetId, preset.Id, StringComparison.OrdinalIgnoreCase);

            var apiKey = request.ClearApiKey
                ? string.Empty
                : !string.IsNullOrWhiteSpace(request.ApiKey)
                    ? request.ApiKey.Trim()
                    : _current.ApiKey;

            string baseUrl;
            if (preset.Id == PresetLocalHybrid)
            {
                baseUrl = string.Empty;
            }
            else if (request.BaseUrl is not null)
            {
                baseUrl = string.IsNullOrWhiteSpace(request.BaseUrl)
                    ? preset.DefaultBaseUrl
                    : request.BaseUrl.Trim();
            }
            else
            {
                baseUrl = switchingPreset || string.IsNullOrWhiteSpace(_current.BaseUrl)
                    ? preset.DefaultBaseUrl
                    : _current.BaseUrl;
            }

            if (!string.IsNullOrWhiteSpace(baseUrl))
            {
                ValidateHttpUrl(baseUrl);
            }

            var model = !string.IsNullOrWhiteSpace(request.Model)
                ? request.Model.Trim()
                : (switchingPreset || string.IsNullOrWhiteSpace(_current.Model) ? preset.DefaultModel : _current.Model);

            var providerName = !string.IsNullOrWhiteSpace(request.ProviderName)
                ? request.ProviderName.Trim()
                : (switchingPreset || string.IsNullOrWhiteSpace(_current.ProviderName)
                    ? preset.ProviderName
                    : _current.ProviderName);

            var timeoutSeconds = request.TimeoutSeconds
                ?? (switchingPreset ? DefaultTimeoutFor(preset.Id, baseUrl) : _current.TimeoutSeconds);

            var isLiveEnabled = ComputeIsLiveLlmEnabled(preset.Id, baseUrl, apiKey, preset.RequiresApiKey);

            _current = new AiRuntimeConfigSnapshot(
                PresetId: preset.Id,
                ProviderName: providerName,
                BaseUrl: baseUrl,
                Model: model,
                ApiKey: apiKey,
                RequiresApiKey: preset.RequiresApiKey,
                DataResidency: preset.DataResidency,
                TimeoutSeconds: timeoutSeconds,
                IsLiveLlmEnabled: isLiveEnabled);

            return ToPublicDto(_current);
        }
    }

    public static bool IsLocalEndpoint(string? baseUrl)
    {
        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            return false;
        }

        if (!Uri.TryCreate(baseUrl.Trim(), UriKind.Absolute, out var uri))
        {
            return false;
        }

        return uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase)
            || uri.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)
            || uri.Host.Equals("::1", StringComparison.OrdinalIgnoreCase);
    }

    private static AiRuntimeConfigSnapshot BuildInitialSnapshot(AiProviderOptions options, bool readEnv)
    {
        string? Env(string name) => readEnv ? Environment.GetEnvironmentVariable(name)?.Trim() : null;

        var envPreset = Env("AI_PRESET");
        var envProvider = Env("AI_PROVIDER");
        var envBaseUrl = Env("AI_BASE_URL");
        var envModel = Env("AI_MODEL");
        var envAiKey = Env("AI_API_KEY");
        var envMistralKey = Env("MISTRAL_API_KEY");
        var envOpenAiKey = Env("OPENAI_API_KEY");

        var usedMistralEnvKey = false;
        var usedOpenAiEnvKey = false;
        var apiKey = !string.IsNullOrWhiteSpace(options.ApiKey)
            ? options.ApiKey.Trim()
            : !string.IsNullOrWhiteSpace(envAiKey)
                ? envAiKey
                : !string.IsNullOrWhiteSpace(envMistralKey)
                    ? (usedMistralEnvKey = true, envMistralKey).Item2
                    : !string.IsNullOrWhiteSpace(envOpenAiKey)
                        ? (usedOpenAiEnvKey = true, envOpenAiKey).Item2
                        : string.Empty;

        var explicitBaseUrl = FirstNonEmpty(envBaseUrl, options.Endpoint, options.BaseUrl);
        var explicitPreset = FirstNonEmpty(envPreset, options.PresetId);

        string presetId;
        if (!string.IsNullOrWhiteSpace(explicitPreset) && PresetsById.ContainsKey(explicitPreset))
        {
            presetId = PresetsById[explicitPreset].Id;
        }
        else if (usedMistralEnvKey)
        {
            presetId = PresetMistralEu;
        }
        else if (!string.IsNullOrWhiteSpace(explicitBaseUrl) &&
                 explicitBaseUrl.Contains("api.mistral.ai", StringComparison.OrdinalIgnoreCase))
        {
            presetId = PresetMistralEu;
        }
        else if (!string.IsNullOrWhiteSpace(explicitBaseUrl) &&
                 explicitBaseUrl.Contains(":11434", StringComparison.OrdinalIgnoreCase))
        {
            presetId = PresetOllamaLocal;
        }
        else if (!string.IsNullOrWhiteSpace(explicitBaseUrl) &&
                 explicitBaseUrl.Contains(".openai.azure.com", StringComparison.OrdinalIgnoreCase))
        {
            presetId = PresetAzureSe;
        }
        else if (!string.IsNullOrWhiteSpace(apiKey) || !string.IsNullOrWhiteSpace(explicitBaseUrl))
        {
            presetId = PresetOpenAiCompatible;
        }
        else
        {
            presetId = PresetLocalHybrid;
        }

        var preset = PresetsById[presetId];

        var baseUrl = preset.Id == PresetLocalHybrid
            ? string.Empty
            : !string.IsNullOrWhiteSpace(explicitBaseUrl)
                ? explicitBaseUrl
                : usedOpenAiEnvKey
                    ? "https://api.openai.com/v1"
                    : preset.DefaultBaseUrl;

        var model = preset.Id == PresetLocalHybrid
            ? preset.DefaultModel
            : (usedMistralEnvKey || !string.IsNullOrWhiteSpace(envPreset))
                ? FirstNonEmpty(envModel, preset.DefaultModel)
                : FirstNonEmpty(envModel, options.Model, preset.DefaultModel);

        var providerName = preset.Id == PresetLocalHybrid
            ? preset.ProviderName
            : (usedMistralEnvKey || !string.IsNullOrWhiteSpace(envPreset))
                ? FirstNonEmpty(envProvider, preset.ProviderName)
                : FirstNonEmpty(envProvider, options.Provider, preset.ProviderName);

        var timeoutSeconds = options.TimeoutSeconds is >= 5 and <= 300
            ? options.TimeoutSeconds.Value
            : DefaultTimeoutFor(preset.Id, baseUrl);

        var isLiveEnabled = ComputeIsLiveLlmEnabled(preset.Id, baseUrl, apiKey, preset.RequiresApiKey);

        return new AiRuntimeConfigSnapshot(
            PresetId: preset.Id,
            ProviderName: providerName,
            BaseUrl: baseUrl,
            Model: model,
            ApiKey: apiKey,
            RequiresApiKey: preset.RequiresApiKey,
            DataResidency: preset.DataResidency,
            TimeoutSeconds: timeoutSeconds,
            IsLiveLlmEnabled: isLiveEnabled);
    }

    private static int DefaultTimeoutFor(string presetId, string baseUrl)
    {
        return presetId == PresetOllamaLocal || IsLocalEndpoint(baseUrl) ? 60 : 30;
    }

    private static bool ComputeIsLiveLlmEnabled(
        string presetId,
        string baseUrl,
        string apiKey,
        bool requiresApiKey)
    {
        if (string.Equals(presetId, PresetLocalHybrid, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            return false;
        }

        // Local Ollama or localhost/127.0.0.1 works without requiring an API key
        if (string.Equals(presetId, PresetOllamaLocal, StringComparison.OrdinalIgnoreCase) ||
            IsLocalEndpoint(baseUrl))
        {
            return true;
        }

        if (!requiresApiKey)
        {
            return true;
        }

        return !string.IsNullOrWhiteSpace(apiKey);
    }

    private static void ValidateHttpUrl(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            throw new BusinessRuleException(
                $"Ogiltig Base URL '{url}'. Ange en giltig http:// eller https://-adress.");
        }
    }

    private static string FirstNonEmpty(params string?[] candidates)
    {
        foreach (var candidate in candidates)
        {
            if (!string.IsNullOrWhiteSpace(candidate))
            {
                return candidate.Trim();
            }
        }

        return string.Empty;
    }

    private static AiConfigResponseDto ToPublicDto(AiRuntimeConfigSnapshot snapshot) =>
        new(
            PresetId: snapshot.PresetId,
            ProviderName: snapshot.ProviderName,
            BaseUrl: snapshot.BaseUrl,
            Model: snapshot.Model,
            HasApiKey: !string.IsNullOrWhiteSpace(snapshot.ApiKey),
            RequiresApiKey: snapshot.RequiresApiKey,
            DataResidency: snapshot.DataResidency,
            TimeoutSeconds: snapshot.TimeoutSeconds,
            IsLiveLlmEnabled: snapshot.IsLiveLlmEnabled,
            Presets: BuiltInPresets);
}
