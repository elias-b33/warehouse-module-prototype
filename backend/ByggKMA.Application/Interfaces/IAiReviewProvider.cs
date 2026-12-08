using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.Interfaces;

public record AiFindingCandidate(
    FindingSeverity Severity,
    FindingCategory Category,
    FindingSource Source,
    string Title,
    string Explanation,
    SuggestedActionType SuggestedActionType,
    int? TargetArticleId,
    int? ReplacementArticleId,
    decimal? SuggestedQuantity,
    decimal Confidence);

public record AiReviewContext(
    Picklist Picklist,
    Project Project,
    IReadOnlyList<Article> ActiveCatalog,
    IReadOnlyList<AiFindingCandidate> DeterministicFindings,
    string ForceMode);

public record AiProviderEvaluationResult(
    bool LlmUsed,
    string Mode,
    string ProviderName,
    string ModelName,
    string? FallbackReason,
    IReadOnlyList<AiFindingCandidate> AdditionalFindings,
    IReadOnlySet<string> CorroboratedFindingKeys);

public record AiProviderStatusInfo(
    string ActiveMode,
    string Provider,
    string Model,
    bool IsLiveLlmConfigured,
    string Description,
    string EndpointHint);

public interface IAiReviewProvider
{
    AiProviderStatusInfo GetStatus();

    Task<AiProviderEvaluationResult> AugmentReviewAsync(
        AiReviewContext context,
        CancellationToken cancellationToken = default);

    Task<AiConnectionTestResultDto> TestConnectionAsync(
        CancellationToken cancellationToken = default);
}
