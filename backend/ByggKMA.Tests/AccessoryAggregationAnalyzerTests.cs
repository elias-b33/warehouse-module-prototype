using ByggKMA.Application.Services;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Tests;

/// <summary>
/// Regression tests: when several rows require the same accessory, the suggested quantity
/// must cover all of them (previously only the first row was counted).
/// </summary>
public class AccessoryAggregationAnalyzerTests
{
    private readonly DeterministicPicklistAnalyzer _analyzer = new();

    private static readonly Project Project = new()
    {
        Id = 1, Code = "PRJ-1", Name = "Kontor", EnvironmentType = EnvironmentType.Inomhus,
        KmaStatus = KmaStatus.Godkänd, BudgetSek = 1_000_000m, KmaRequirements = string.Empty
    };

    private static readonly ProjectEconomyMetrics Economy =
        new(1, 1_000_000m, 0, 0, 0, 0, 1_000_000m, 0, false, 1);

    private static Article MakeArticle(int id, string sku, string name, string unit = "st") => new()
    {
        Id = id, Sku = sku, Name = name, Category = "Skivmaterial", Unit = unit, UnitPriceSek = 100m,
        WeightKg = 1m, StockQuantity = 1000m, EnvironmentClass = ArticleEnvironmentClass.Alla,
        EcoCertification = EcoCertification.BASTA, IsActive = true
    };

    private static AccessoryRule Rule(Article source, Article required, AccessoryRuleType type, decimal ratio, decimal min) => new()
    {
        SourceArticleId = source.Id, SourceArticle = source,
        RequiredArticleId = required.Id, RequiredArticle = required,
        RuleType = type, QuantityRatio = ratio, MinQuantity = min,
        Description = "Testregel.", IsActive = true
    };

    [Fact]
    public void TwoRowsRequiringSameAccessory_SuggestsTheSumOfBothRequirements()
    {
        var gipsA = MakeArticle(1, "GIPS-A", "Gipsskiva A");
        var gipsB = MakeArticle(2, "GIPS-B", "Gipsskiva B");
        var screws = MakeArticle(3, "SKR", "Gipsskruv", "fpk");

        var picklist = new Picklist
        {
            Id = 1, PicklistNumber = "PL-T", ProjectId = 1, Project = Project, Status = PicklistStatus.Utkast,
            Items =
            {
                new PicklistItem { Id = 1, ArticleId = 1, Article = gipsA, RequestedQuantity = 40m, UnitPriceSnapshotSek = 100m },
                new PicklistItem { Id = 2, ArticleId = 2, Article = gipsB, RequestedQuantity = 60m, UnitPriceSnapshotSek = 100m }
            }
        };

        var rules = new[]
        {
            Rule(gipsA, screws, AccessoryRuleType.ObligatorisktTillbehör, 0.05m, 1m), // 2 fpk
            Rule(gipsB, screws, AccessoryRuleType.ObligatorisktTillbehör, 0.05m, 1m)  // 3 fpk
        };

        var output = _analyzer.Analyze(picklist, Project, rules, [gipsA, gipsB, screws], Economy);

        var finding = Assert.Single(output.Findings, f => f.TargetArticleId == 3);
        Assert.Equal(SuggestedActionType.ADD_ARTICLE, finding.SuggestedActionType);
        Assert.Equal(FindingSeverity.Kritisk, finding.Severity);
        Assert.Equal(5m, finding.SuggestedQuantity);
    }

    [Fact]
    public void AccessoryAlreadyOnList_ButTooFewForAllRows_SuggestsAdjustingToTheTotal()
    {
        var gipsA = MakeArticle(1, "GIPS-A", "Gipsskiva A");
        var gipsB = MakeArticle(2, "GIPS-B", "Gipsskiva B");
        var screws = MakeArticle(3, "SKR", "Gipsskruv", "fpk");

        var picklist = new Picklist
        {
            Id = 1, PicklistNumber = "PL-T", ProjectId = 1, Project = Project, Status = PicklistStatus.Utkast,
            Items =
            {
                new PicklistItem { Id = 1, ArticleId = 1, Article = gipsA, RequestedQuantity = 40m, UnitPriceSnapshotSek = 100m },
                new PicklistItem { Id = 2, ArticleId = 2, Article = gipsB, RequestedQuantity = 60m, UnitPriceSnapshotSek = 100m },
                // 3 fpk covers each row on its own but not both together (needs 5).
                new PicklistItem { Id = 3, ArticleId = 3, Article = screws, RequestedQuantity = 3m, UnitPriceSnapshotSek = 100m }
            }
        };

        var rules = new[]
        {
            Rule(gipsA, screws, AccessoryRuleType.ObligatorisktTillbehör, 0.05m, 1m),
            Rule(gipsB, screws, AccessoryRuleType.ObligatorisktTillbehör, 0.05m, 1m)
        };

        var output = _analyzer.Analyze(picklist, Project, rules, [gipsA, gipsB, screws], Economy);

        var finding = Assert.Single(output.Findings, f => f.TargetArticleId == 3);
        Assert.Equal(SuggestedActionType.ADJUST_QTY, finding.SuggestedActionType);
        Assert.Equal(5m, finding.SuggestedQuantity);
    }

    [Fact]
    public void SameRowWithMandatoryAndRecommendedRule_IsCountedOnce_WithStrongestSeverity()
    {
        var gips = MakeArticle(1, "GIPS-A", "Gipsskiva A");
        var screws = MakeArticle(3, "SKR", "Gipsskruv", "fpk");

        var picklist = new Picklist
        {
            Id = 1, PicklistNumber = "PL-T", ProjectId = 1, Project = Project, Status = PicklistStatus.Utkast,
            Items = { new PicklistItem { Id = 1, ArticleId = 1, Article = gips, RequestedQuantity = 40m, UnitPriceSnapshotSek = 100m } }
        };

        var rules = new[]
        {
            Rule(gips, screws, AccessoryRuleType.RekommenderatTillbehör, 0.05m, 1m),
            Rule(gips, screws, AccessoryRuleType.ObligatorisktTillbehör, 0.05m, 1m)
        };

        var output = _analyzer.Analyze(picklist, Project, rules, [gips, screws], Economy);

        var finding = Assert.Single(output.Findings, f => f.TargetArticleId == 3);
        Assert.Equal(FindingSeverity.Kritisk, finding.Severity);
        Assert.Equal(2m, finding.SuggestedQuantity);
    }
}
