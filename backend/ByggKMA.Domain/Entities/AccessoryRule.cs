using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class AccessoryRule
{
    public int Id { get; set; }
    public int SourceArticleId { get; set; }
    public Article? SourceArticle { get; set; }

    public int RequiredArticleId { get; set; }
    public Article? RequiredArticle { get; set; }

    public AccessoryRuleType RuleType { get; set; } = AccessoryRuleType.ObligatorisktTillbehör;
    public decimal QuantityRatio { get; set; } = 1m;
    public decimal MinQuantity { get; set; } = 1m;
    public string Description { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
}
