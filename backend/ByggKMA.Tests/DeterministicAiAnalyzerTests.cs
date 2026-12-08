using ByggKMA.Application.Services;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Tests;

public class DeterministicAiAnalyzerTests
{
    private readonly DeterministicPicklistAnalyzer _analyzer = new();

    [Fact]
    public void Analyze_MissingRequiredAccessory_CalculatesRatioQuantityAccurately()
    {
        var drywall = new Article
        {
            Id = 1, Sku = "GIPS-STD-13", Name = "Gipsskiva Standard 13mm", Category = "Skivmaterial",
            Unit = "st", UnitPriceSek = 119m, WeightKg = 20.5m, StockQuantity = 200m,
            EnvironmentClass = ArticleEnvironmentClass.Inomhus, DimensionMm = "13mm", EcoCertification = EcoCertification.BASTA
        };
        var screws = new Article
        {
            Id = 2, Sku = "SKR-GIPS-32", Name = "Gipsskruv 3,9x32mm (1000-pack)", Category = "Fästelement",
            Unit = "fpk", UnitPriceSek = 165m, WeightKg = 1.8m, StockQuantity = 50m,
            EnvironmentClass = ArticleEnvironmentClass.Inomhus, DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };

        var rule = new AccessoryRule
        {
            Id = 1, SourceArticleId = 1, SourceArticle = drywall,
            RequiredArticleId = 2, RequiredArticle = screws,
            RuleType = AccessoryRuleType.ObligatorisktTillbehör,
            QuantityRatio = 0.05m, MinQuantity = 1m,
            Description = "1 fpk per 20 skivor.", IsActive = true
        };

        var project = new Project
        {
            Id = 1, Code = "PRJ-1", Name = "Kontor", EnvironmentType = EnvironmentType.Inomhus,
            KmaStatus = KmaStatus.Godkänd, BudgetSek = 500000m
        };

        var picklist = new Picklist
        {
            Id = 1, PicklistNumber = "PL-TEST-1", ProjectId = 1, Project = project,
            Status = PicklistStatus.Utkast, TotalCostSek = 5950m,
            Items =
            {
                new PicklistItem { Id = 1, ArticleId = 1, Article = drywall, RequestedQuantity = 50m, UnitPriceSnapshotSek = 119m }
            }
        };

        var economy = new ProjectEconomyMetrics(1, 500000m, 0, 0, 0, 0, 500000m, 0, false, 1);

        var output = _analyzer.Analyze(picklist, project, [rule], [drywall, screws], economy);

        var finding = Assert.Single(output.Findings, f => f.Category == FindingCategory.SaknatTillbehör);
        Assert.Equal(FindingSeverity.Kritisk, finding.Severity);
        Assert.Equal(SuggestedActionType.ADD_ARTICLE, finding.SuggestedActionType);
        Assert.Equal(2, finding.TargetArticleId);
        // Math.Ceiling(50 * 0.05) = 3
        Assert.Equal(3m, finding.SuggestedQuantity);
    }

    [Fact]
    public void Analyze_DimensionMismatch32mmVs25mm_FlagsReplaceArticleWithMatching32mmFitting()
    {
        var pem32 = new Article
        {
            Id = 10, Sku = "PEM-SLANG-32", Name = "PEM-slang 32mm PN10", Category = "VA & Mark",
            Unit = "rulle", UnitPriceSek = 1390m, WeightKg = 16.5m, StockQuantity = 20m,
            EnvironmentClass = ArticleEnvironmentClass.Utomhus, DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };
        var prk25 = new Article
        {
            Id = 11, Sku = "PRK-KOP-25", Name = "PRK-koppling Rak 25mm", Category = "VA & Mark",
            Unit = "st", UnitPriceSek = 145m, WeightKg = 0.32m, StockQuantity = 50m,
            EnvironmentClass = ArticleEnvironmentClass.Alla, DimensionMm = "25mm", EcoCertification = EcoCertification.BASTA
        };
        var prk32 = new Article
        {
            Id = 12, Sku = "PRK-KOP-32", Name = "PRK-koppling Rak 32mm", Category = "VA & Mark",
            Unit = "st", UnitPriceSek = 185m, WeightKg = 0.45m, StockQuantity = 50m,
            EnvironmentClass = ArticleEnvironmentClass.Alla, DimensionMm = "32mm", EcoCertification = EcoCertification.BASTA
        };

        var project = new Project
        {
            Id = 2, Code = "PRJ-2", Name = "VA-schakt", EnvironmentType = EnvironmentType.MarkAnlaggning,
            KmaStatus = KmaStatus.Godkänd, BudgetSek = 500000m
        };

        var picklist = new Picklist
        {
            Id = 2, PicklistNumber = "PL-TEST-2", ProjectId = 2, Project = project,
            Status = PicklistStatus.Utkast, TotalCostSek = 4230m,
            Items =
            {
                new PicklistItem { Id = 1, ArticleId = 10, Article = pem32, RequestedQuantity = 2m, UnitPriceSnapshotSek = 1390m },
                new PicklistItem { Id = 2, ArticleId = 11, Article = prk25, RequestedQuantity = 10m, UnitPriceSnapshotSek = 145m }
            }
        };

        var economy = new ProjectEconomyMetrics(2, 500000m, 0, 0, 0, 0, 500000m, 0, false, 1);

        // Even with NO accessory rules configured, the dimension heuristic catches 32mm vs 25mm!
        var output = _analyzer.Analyze(picklist, project, [], [pem32, prk25, prk32], economy);

        var finding = Assert.Single(output.Findings, f => f.Category == FindingCategory.Dimensionskrock);
        Assert.Equal(FindingSeverity.Kritisk, finding.Severity);
        Assert.Equal(SuggestedActionType.REPLACE_ARTICLE, finding.SuggestedActionType);
        Assert.Equal(prk25.Id, finding.TargetArticleId);
        Assert.Equal(prk32.Id, finding.ReplacementArticleId);
        Assert.Equal(10m, finding.SuggestedQuantity);
    }

    [Fact]
    public void Analyze_IndoorArticleOnOutdoorProject_AndMissingPpeSdb_AndLowStock_AndBudget_AllDetected()
    {
        var indoorDrywall = new Article
        {
            Id = 1, Sku = "GIPS-STD-13", Name = "Gipsskiva Standard 13mm", Category = "Skivmaterial",
            Unit = "st", UnitPriceSek = 119m, WeightKg = 20.5m, StockQuantity = 5m, ReservedQuantity = 0m,
            EnvironmentClass = ArticleEnvironmentClass.Inomhus, DimensionMm = "13mm", EcoCertification = EcoCertification.BASTA
        };
        var outdoorDrywall = new Article
        {
            Id = 2, Sku = "GIPS-UTE-13", Name = "Utomhusgips Vindskydd 13mm", Category = "Skivmaterial",
            Unit = "st", UnitPriceSek = 189m, WeightKg = 24.0m, StockQuantity = 80m,
            EnvironmentClass = ArticleEnvironmentClass.Utomhus, DimensionMm = "13mm", EcoCertification = EcoCertification.BASTA
        };
        var epoxy = new Article
        {
            Id = 3, Sku = "EPOXI-BRUK-5", Name = "2K Epoxibruk 5kg", Category = "Tätskikt & Kemi",
            Unit = "fpk", UnitPriceSek = 10000m, WeightKg = 5.4m, StockQuantity = 20m,
            EnvironmentClass = ArticleEnvironmentClass.Alla, EcoCertification = EcoCertification.BASTA,
            RequiresSafetyDataSheet = true, SafetyDataSheetCode = "SDB-2026-EPX",
            RequiresPpe = true, RecommendedPpeSku = "PPE-MASK-P3"
        };
        var ppeMask = new Article
        {
            Id = 4, Sku = "PPE-MASK-P3", Name = "Andningsskydd P3", Category = "Skyddsutrustning (PPE)",
            Unit = "st", UnitPriceSek = 425m, WeightKg = 0.35m, StockQuantity = 10m,
            EnvironmentClass = ArticleEnvironmentClass.Alla, EcoCertification = EcoCertification.EjKrav
        };

        var project = new Project
        {
            Id = 3, Code = "PRJ-3", Name = "Fasad & Mark", EnvironmentType = EnvironmentType.Utomhus,
            KmaStatus = KmaStatus.ÅtgärdKrävs, BudgetSek = 50000m,
            KmaChecks =
            {
                new KmaCheckItem { Id = 1, Category = KmaCategory.Arbetsmiljö, Title = "SDB-2026-EPX kontroll", Status = KmaCheckStatus.ÅtgärdKrävs }
            }
        };

        var picklist = new Picklist
        {
            Id = 3, PicklistNumber = "PL-TEST-3", ProjectId = 3, Project = project,
            Status = PicklistStatus.Utkast, TotalCostSek = 61190m,
            Items =
            {
                new PicklistItem { Id = 1, ArticleId = 1, Article = indoorDrywall, RequestedQuantity = 10m, UnitPriceSnapshotSek = 119m },
                new PicklistItem { Id = 2, ArticleId = 3, Article = epoxy, RequestedQuantity = 6m, UnitPriceSnapshotSek = 10000m }
            }
        };

        var economy = new ProjectEconomyMetrics(3, 50000m, 0, 0, 0, 0, 50000m, 0, false, 1);

        var output = _analyzer.Analyze(picklist, project, [], [indoorDrywall, outdoorDrywall, epoxy, ppeMask], economy);

        // 1. Indoor on outdoor -> Miljöklassning REPLACE_ARTICLE
        var envFinding = Assert.Single(output.Findings, f => f.Category == FindingCategory.Miljöklassning);
        Assert.Equal(SuggestedActionType.REPLACE_ARTICLE, envFinding.SuggestedActionType);
        Assert.Equal(outdoorDrywall.Id, envFinding.ReplacementArticleId);

        // 2. Missing PPE -> KmaSäkerhet ADD_ARTICLE
        var ppeFinding = Assert.Single(output.Findings, f =>
            f.Category == FindingCategory.KmaSäkerhet && f.SuggestedActionType == SuggestedActionType.ADD_ARTICLE);
        Assert.Equal(ppeMask.Id, ppeFinding.TargetArticleId);

        // 3. Unapproved SDB -> KmaSäkerhet INFO_ONLY
        Assert.Contains(output.Findings, f =>
            f.Category == FindingCategory.KmaSäkerhet &&
            f.SuggestedActionType == SuggestedActionType.INFO_ONLY &&
            f.Title.Contains("SDB-2026-EPX"));

        // 4. Low stock (requested 10 > stock 5) -> Lagersaldo ADJUST_QTY to 5
        var stockFinding = Assert.Single(output.Findings, f => f.Category == FindingCategory.Lagersaldo);
        Assert.Equal(SuggestedActionType.ADJUST_QTY, stockFinding.SuggestedActionType);
        Assert.Equal(5m, stockFinding.SuggestedQuantity);

        // 5. Budget overrun (61 190 > 50 000) -> Budget Kritisk
        var budgetFinding = Assert.Single(output.Findings, f => f.Category == FindingCategory.Budget);
        Assert.Equal(FindingSeverity.Kritisk, budgetFinding.Severity);
    }
}
