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
