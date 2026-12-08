using ByggKMA.Application.DTOs;

namespace ByggKMA.Application.Interfaces;

public record AiRuntimeConfigSnapshot(
    string PresetId,
    string ProviderName,
    string BaseUrl,
    string Model,
    string ApiKey,
    bool RequiresApiKey,
    string DataResidency,
    int TimeoutSeconds,
    bool IsLiveLlmEnabled);

public interface IAiConfigurationStore
{
    AiRuntimeConfigSnapshot GetSnapshot();

    AiConfigResponseDto GetPublicConfig();

    AiConfigResponseDto Update(UpdateAiConfigRequest request);

    IReadOnlyList<AiPresetDto> GetPresets();
}
