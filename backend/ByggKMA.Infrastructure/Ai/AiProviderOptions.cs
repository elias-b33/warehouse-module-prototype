namespace ByggKMA.Infrastructure.Ai;

public class AiProviderOptions
{
    public const string SectionName = "AiProvider";

    public string Mode { get; set; } = "Auto";
    public string Provider { get; set; } = "OpenAI";
    public string Model { get; set; } = "gpt-4o-mini";
    public string Endpoint { get; set; } = string.Empty;
    public string BaseUrl { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;

    public string ResolveApiKey()
    {
        if (!string.IsNullOrWhiteSpace(ApiKey))
            return ApiKey.Trim();

        return Environment.GetEnvironmentVariable("AI_API_KEY")?.Trim() ?? string.Empty;
    }

    public string ResolveBaseUrl()
    {
        if (!string.IsNullOrWhiteSpace(Endpoint))
            return Endpoint.Trim();
        if (!string.IsNullOrWhiteSpace(BaseUrl))
            return BaseUrl.Trim();

        var envUrl = Environment.GetEnvironmentVariable("AI_BASE_URL")?.Trim();
        return !string.IsNullOrWhiteSpace(envUrl)
            ? envUrl
            : "https://api.openai.com/v1";
    }

    public string ResolveModel()
    {
        var envModel = Environment.GetEnvironmentVariable("AI_MODEL")?.Trim();
        if (!string.IsNullOrWhiteSpace(envModel))
            return envModel;

        return !string.IsNullOrWhiteSpace(Model) ? Model.Trim() : "gpt-4o-mini";
    }

    public bool IsLiveLlmConfigured => !string.IsNullOrWhiteSpace(ResolveApiKey());
}
