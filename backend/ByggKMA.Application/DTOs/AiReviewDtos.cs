using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record RunAiReviewRequest(
    string? TriggeredBy = null,
    string? ForceMode = "Auto");

public record AiEngineMetadataDto(
    string Mode,
    string ProviderName,
    string ModelName,
    int RulesEvaluated,
    long ExecutionTimeMs,
    bool LlmUsed,
    string? FallbackReason);

public record AiReviewSummaryDto(
    int TotalFindings,
    int CriticalCount,
    int WarningCount,
    int SuggestionCount,
    decimal EstimatedRiskSavingsSek);

public record AiReviewResultDto(
    int PicklistId,
    string ReviewRunId,
    DateTime ReviewedAt,
    AiReviewStatus AiReviewStatus,
    AiEngineMetadataDto EngineMetadata,
    AiReviewSummaryDto Summary,
    IReadOnlyList<AiReviewFindingDto> Findings,
    PicklistDetailDto Picklist);

public record ApplyFindingRequest(
    string? ResolvedBy = null,
    string? ResolutionNote = null);

public record DismissFindingRequest(
    string ResolutionNote,
    string ResolvedBy);

public record FindingResolutionResponseDto(
    AiReviewFindingDto Finding,
    PicklistDetailDto Picklist,
    string ActionSummary);
