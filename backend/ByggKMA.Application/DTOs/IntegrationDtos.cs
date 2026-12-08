using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record AiEngineStatusDto(
    string ActiveMode,
    string Provider,
    string Model,
    bool IsLiveLlmConfigured,
    int DeterministicRulesCount,
    string Description);

public record IntegrationProviderHealthDto(
    IntegrationSystemName SystemName,
    string Mode,
    string Status,
    string EndpointHint,
    int TotalSynced,
    int QueuedCount,
    int FailedCount,
    DateTime? LastSyncAt,
    bool SimulatedFailureEnabled);

public record IntegrationStatusResponseDto(
    AiEngineStatusDto AiEngine,
    IReadOnlyList<IntegrationProviderHealthDto> Providers);

public record IntegrationSyncLogDto(
    int Id,
    IntegrationSystemName SystemName,
    string EventType,
    string ReferenceId,
    IntegrationSyncStatus Status,
    int Attempts,
    string PayloadJson,
    string? ResponseMessage,
    DateTime CreatedAt,
    DateTime? LastAttemptAt);

public record SimulateIntegrationFailureRequest(
    IntegrationSystemName SystemName,
    string? EventType,
    string? ReferenceId,
    string? ErrorMessage);

public record AiPresetDto(
    string Id,
    string Label,
    string ProviderName,
    string DefaultBaseUrl,
    string DefaultModel,
    IReadOnlyList<string> RecommendedModels,
    bool RequiresApiKey,
    string DataResidency,
    string ComplianceNote);

public record AiConfigResponseDto(
    string PresetId,
    string ProviderName,
    string BaseUrl,
    string Model,
    bool HasApiKey,
    bool RequiresApiKey,
    string DataResidency,
    int TimeoutSeconds,
    bool IsLiveLlmEnabled,
    IReadOnlyList<AiPresetDto> Presets);

public record UpdateAiConfigRequest(
    string PresetId,
    string? ProviderName,
    string? BaseUrl,
    string? Model,
    string? ApiKey,
    bool ClearApiKey = false,
    int? TimeoutSeconds = null);

public record AiConnectionTestResultDto(
    bool Success,
    string Message,
    long LatencyMs,
    IReadOnlyList<string> DiscoveredModels);
