using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class AiReviewFinding
{
    public int Id { get; set; }
    public int PicklistId { get; set; }
    public Picklist? Picklist { get; set; }

    public string ReviewRunId { get; set; } = string.Empty;
    public FindingSeverity Severity { get; set; } = FindingSeverity.Varning;
    public FindingCategory Category { get; set; }
    public FindingSource Source { get; set; } = FindingSource.Regelmotor;
    public string Title { get; set; } = string.Empty;
    public string Explanation { get; set; } = string.Empty;
    public SuggestedActionType SuggestedActionType { get; set; } = SuggestedActionType.INFO_ONLY;

    public int? TargetArticleId { get; set; }
    public Article? TargetArticle { get; set; }

    public int? ReplacementArticleId { get; set; }
    public Article? ReplacementArticle { get; set; }

    public decimal? SuggestedQuantity { get; set; }
    public decimal Confidence { get; set; } = 0.95m;
    public FindingResolutionStatus ResolutionStatus { get; set; } = FindingResolutionStatus.Öppen;
    public string? ResolutionNote { get; set; }
    public string? ResolvedBy { get; set; }
    public DateTime? ResolvedAt { get; set; }
}
