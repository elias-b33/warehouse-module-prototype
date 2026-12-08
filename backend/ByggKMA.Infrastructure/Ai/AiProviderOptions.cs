namespace ByggKMA.Infrastructure.Ai;

public class AiProviderOptions
{
    public const string SectionName = "AiProvider";

    public string PresetId { get; set; } = string.Empty;
    public string Mode { get; set; } = "Auto";
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string Endpoint { get; set; } = string.Empty;
    public string BaseUrl { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public int? TimeoutSeconds { get; set; }
}
