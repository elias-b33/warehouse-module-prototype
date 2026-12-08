using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.Services;

public record DeterministicAnalysisOutput(
    IReadOnlyList<AiFindingCandidate> Findings,
    int RulesEvaluated);

public class DeterministicPicklistAnalyzer
{
    private static readonly string[] PipeKeywords = ["pem", "rör", "slang", "ledning", "avlopp"];
    private static readonly string[] FittingKeywords = ["koppling", "prk", "stödhylsa", "muff", "böj", "t-rör", "manschett", "skarv"];

    public DeterministicAnalysisOutput Analyze(
        Picklist picklist,
        Project project,
        IReadOnlyList<AccessoryRule> activeRules,
        IReadOnlyList<Article> activeCatalog,
        ProjectEconomyMetrics projectEconomy)
    {
        var findings = new List<AiFindingCandidate>();
        var emittedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var proposedReplacementIds = new HashSet<int>();
        var rulesEvaluated = 0;

        var items = picklist.Items
            .Where(i => i.Article is not null)
            .ToList();

        var itemByArticleId = items.ToDictionary(i => i.ArticleId);
        var catalogById = activeCatalog.ToDictionary(a => a.Id);
        var catalogBySku = activeCatalog
            .GroupBy(a => a.Sku, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        void AddCandidate(AiFindingCandidate candidate)
        {
            var key = BuildFindingKey(candidate.Category, candidate.TargetArticleId, candidate.SuggestedActionType);
            if (emittedKeys.Add(key))
            {
                findings.Add(candidate);
                if (candidate.ReplacementArticleId.HasValue)
                {
                    proposedReplacementIds.Add(candidate.ReplacementArticleId.Value);
                }
            }
        }

        // ---------------------------------------------------------------------
        // 1. Evaluate Incompatible AccessoryRules FIRST (so replacements are known)
        // ---------------------------------------------------------------------
        foreach (var item in items)
        {
            var incompatibleRules = activeRules
                .Where(r => r.SourceArticleId == item.ArticleId && r.RuleType == AccessoryRuleType.Inkompatibel)
                .ToList();

            foreach (var rule in incompatibleRules)
            {
                rulesEvaluated++;
                if (!itemByArticleId.TryGetValue(rule.RequiredArticleId, out var incompatibleItem))
                {
                    continue;
                }

                var sourceArticle = item.Article!;
                var badArticle = incompatibleItem.Article!;
                var isDimensionConflict = !string.IsNullOrWhiteSpace(sourceArticle.DimensionMm)
                    && !string.IsNullOrWhiteSpace(badArticle.DimensionMm)
                    && !string.Equals(sourceArticle.DimensionMm, badArticle.DimensionMm, StringComparison.OrdinalIgnoreCase);

                Article? replacement = null;
                if (isDimensionConflict)
                {
                    replacement = FindDimensionReplacement(badArticle, sourceArticle.DimensionMm!, activeCatalog);
                }

                var category = isDimensionConflict ? FindingCategory.Dimensionskrock : FindingCategory.SaknatTillbehör;
                var title = isDimensionConflict
                    ? $"Dimensionskrock: {sourceArticle.DimensionMm} {sourceArticle.Name} mot {badArticle.DimensionMm} {badArticle.Name}"
                    : $"Inkompatibel kombination: {sourceArticle.Sku} och {badArticle.Sku}";

                var explanation = replacement is not null
                    ? $"{rule.Description} Plocklistan kombinerar {sourceArticle.Name} ({sourceArticle.DimensionMm}) med {badArticle.Name} ({badArticle.DimensionMm}). Byt till {replacement.Name} ({replacement.DimensionMm}) för att undvika driftstopp på arbetsplatsen."
                    : $"{rule.Description} Kontrollera kompatibilitet mellan {sourceArticle.Name} och {badArticle.Name} före plock.";

                AddCandidate(new AiFindingCandidate(
                    FindingSeverity.Kritisk,
                    category,
                    FindingSource.Regelmotor,
                    title,
                    explanation,
                    replacement is not null ? SuggestedActionType.REPLACE_ARTICLE : SuggestedActionType.INFO_ONLY,
                    badArticle.Id,
                    replacement?.Id,
                    incompatibleItem.RequestedQuantity,
                    0.99m));
            }
        }

        // ---------------------------------------------------------------------
        // 2. General Dimension Compatibility Check across items (pipes vs fittings)
        // ---------------------------------------------------------------------
        var pipeItems = items
            .Where(i => !string.IsNullOrWhiteSpace(i.Article!.DimensionMm) && IsPipeArticle(i.Article!))
            .ToList();
        var fittingItems = items
            .Where(i => !string.IsNullOrWhiteSpace(i.Article!.DimensionMm) && IsFittingArticle(i.Article!))
            .ToList();

        foreach (var pipe in pipeItems)
        {
            var pipeDim = pipe.Article!.DimensionMm!.Trim();
            foreach (var fitting in fittingItems)
            {
                if (fitting.ArticleId == pipe.ArticleId)
                {
                    continue;
                }

                rulesEvaluated++;
                var fittingDim = fitting.Article!.DimensionMm!.Trim();
                if (string.Equals(pipeDim, fittingDim, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                // Only flag when fitting belongs to the same category or VA/Mark pipe family
                var sameFamily = string.Equals(pipe.Article.Category, fitting.Article.Category, StringComparison.OrdinalIgnoreCase)
                    || (pipe.Article.Category.Contains("VA", StringComparison.OrdinalIgnoreCase) &&
                        fitting.Article.Category.Contains("VA", StringComparison.OrdinalIgnoreCase));

                if (!sameFamily)
                {
                    continue;
                }

                // If another pipe on the picklist already matches this fitting's dimension, it may be intentional
                var hasMatchingPipe = pipeItems.Any(p =>
                    string.Equals(p.Article!.DimensionMm?.Trim(), fittingDim, StringComparison.OrdinalIgnoreCase));
                if (hasMatchingPipe)
                {
                    continue;
                }

                var replacement = FindDimensionReplacement(fitting.Article, pipeDim, activeCatalog);
                AddCandidate(new AiFindingCandidate(
                    FindingSeverity.Kritisk,
                    FindingCategory.Dimensionskrock,
                    FindingSource.Regelmotor,
                    $"Dimensionskrock: {pipeDim} ({pipe.Article.Sku}) mot {fittingDim} ({fitting.Article.Sku})",
                    $"Plocklistan innehåller {pipe.Article.Name} ({pipeDim}) tillsammans med {fitting.Article.Name} ({fittingDim}). Dessa dimensioner passar inte ihop." +
                    (replacement is not null ? $" Föreslår byte till {replacement.Name}." : string.Empty),
                    replacement is not null ? SuggestedActionType.REPLACE_ARTICLE : SuggestedActionType.INFO_ONLY,
                    fitting.ArticleId,
                    replacement?.Id,
                    fitting.RequestedQuantity,
                    0.97m));
            }
        }

        // ---------------------------------------------------------------------
        // 3. Evaluate AccessoryRules (Obligatoriskt, Rekommenderat, Skyddsutrustning)
        // ---------------------------------------------------------------------
        // Several rows can require the same accessory (e.g. two pipe rows that both need
        // support sleeves). Aggregate the requirement per accessory so the suggested quantity
        // covers ALL source rows instead of only the first one evaluated.
        var accessoryRequirements = new Dictionary<int, AccessoryRequirement>();
        foreach (var item in items)
        {
            var rules = activeRules
                .Where(r => r.SourceArticleId == item.ArticleId && r.RuleType != AccessoryRuleType.Inkompatibel)
                .ToList();

            foreach (var rule in rules)
            {
                rulesEvaluated++;
                if (!catalogById.TryGetValue(rule.RequiredArticleId, out var requiredArticle))
                {
                    continue;
                }

                // Skip if a REPLACE_ARTICLE finding is already bringing in this exact article
                if (proposedReplacementIds.Contains(requiredArticle.Id))
                {
                    continue;
                }

                var neededQty = Math.Max(rule.MinQuantity, Math.Ceiling(item.RequestedQuantity * rule.QuantityRatio));
                if (!accessoryRequirements.TryGetValue(requiredArticle.Id, out var requirement))
                {
                    requirement = new AccessoryRequirement(requiredArticle);
                    accessoryRequirements[requiredArticle.Id] = requirement;
                }

                requirement.Add(item, rule, neededQty);
            }
        }

        foreach (var requirement in accessoryRequirements.Values)
        {
            var requiredArticle = requirement.RequiredArticle;
            var neededQty = requirement.TotalNeeded;
            var strongestType = requirement.StrongestRuleType;
            var hasRequired = itemByArticleId.TryGetValue(requiredArticle.Id, out var existingRequired);

            var (severity, category, titlePrefix) = strongestType switch
            {
                AccessoryRuleType.ObligatorisktTillbehör => (FindingSeverity.Kritisk, FindingCategory.SaknatTillbehör, "Saknat obligatoriskt tillbehör"),
                AccessoryRuleType.Skyddsutrustning => (FindingSeverity.Kritisk, FindingCategory.KmaSäkerhet, "Saknad obligatorisk skyddsutrustning (PPE)"),
                _ => (FindingSeverity.Förslag, FindingCategory.SaknatTillbehör, "Rekommenderat tillbehör saknas")
            };

            var sourcesText = string.Join(
                " + ",
                requirement.Sources.Select(s => $"{s.Item.Article!.Name} ({s.Item.RequestedQuantity:0.##} {s.Item.Article.Unit})"));
            var descriptions = string.Join(
                " ",
                requirement.Sources.Select(s => s.Rule.Description).Where(d => !string.IsNullOrWhiteSpace(d)).Distinct());

            if (!hasRequired)
            {
                AddCandidate(new AiFindingCandidate(
                    severity,
                    category,
                    FindingSource.Regelmotor,
                    $"{titlePrefix}: {requiredArticle.Name}",
                    $"{sourcesText} kräver totalt {neededQty:0.##} {requiredArticle.Unit} av {requiredArticle.Name}. {descriptions}".Trim(),
                    SuggestedActionType.ADD_ARTICLE,
                    requiredArticle.Id,
                    null,
                    neededQty,
                    strongestType == AccessoryRuleType.RekommenderatTillbehör ? 0.88m : 0.98m));
            }
            else
            {
                // Only mandatory rules drive a quantity warning when the accessory is already on the list.
                var mandatoryNeeded = requirement.TotalNeededForMandatory;
                if (mandatoryNeeded > 0m && existingRequired!.RequestedQuantity < mandatoryNeeded)
                {
                    AddCandidate(new AiFindingCandidate(
                        FindingSeverity.Varning,
                        category,
                        FindingSource.Regelmotor,
                        $"Låg kvantitet för {requiredArticle.Name}",
                        $"Plocklistan har {existingRequired.RequestedQuantity:0.##} {requiredArticle.Unit} av {requiredArticle.Name}, men {sourcesText} beräknas kräva minst {mandatoryNeeded:0.##} {requiredArticle.Unit}. {descriptions}".Trim(),
                        SuggestedActionType.ADJUST_QTY,
                        requiredArticle.Id,
                        null,
                        mandatoryNeeded,
                        0.94m));
                }
            }
        }

        // ---------------------------------------------------------------------
        // 4. Environment Class & EcoCertification Compatibility (Miljöklassning)
        // ---------------------------------------------------------------------
        foreach (var item in items)
        {
            var article = item.Article!;
            rulesEvaluated++;

            if (article.EnvironmentClass == ArticleEnvironmentClass.Inomhus &&
                project.EnvironmentType is EnvironmentType.Utomhus or EnvironmentType.MarkAnlaggning)
            {
                var outdoorAlt = FindOutdoorAlternative(article, activeCatalog);
                var envLabel = project.EnvironmentType == EnvironmentType.MarkAnlaggning ? "Mark & Anläggning" : "Utomhus";
                AddCandidate(new AiFindingCandidate(
                    FindingSeverity.Kritisk,
                    FindingCategory.Miljöklassning,
                    FindingSource.Regelmotor,
                    $"Inomhusartikel på {envLabel}-projekt: {article.Name}",
                    $"{article.Name} ({article.Sku}) är endast klassad för Inomhusbruk, men projekt {project.Code} ({project.Name}) har miljötyp {envLabel}." +
                    (outdoorAlt is not null ? $" Byt till väderbeständigt alternativ {outdoorAlt.Name} ({outdoorAlt.Sku})." : " Verifiera miljöklassning innan utleverans."),
                    outdoorAlt is not null ? SuggestedActionType.REPLACE_ARTICLE : SuggestedActionType.INFO_ONLY,
                    article.Id,
                    outdoorAlt?.Id,
                    item.RequestedQuantity,
                    0.96m));
            }

            if (article.EcoCertification == EcoCertification.EjKrav &&
                !article.Category.Contains("Skydd", StringComparison.OrdinalIgnoreCase) &&
                !article.Sku.StartsWith("PPE-", StringComparison.OrdinalIgnoreCase) &&
                (project.KmaRequirements.Contains("BASTA", StringComparison.OrdinalIgnoreCase) ||
                 project.KmaRequirements.Contains("SundaHus", StringComparison.OrdinalIgnoreCase)))
            {
                rulesEvaluated++;
                AddCandidate(new AiFindingCandidate(
                    FindingSeverity.Varning,
                    FindingCategory.Miljöklassning,
                    FindingSource.Regelmotor,
                    $"Miljöcertifiering saknas för {article.Name}",
                    $"Projekt {project.Code} har miljökrav ({project.KmaRequirements}), men {article.Name} saknar registrerad BASTA/SundaHus-certifiering.",
                    SuggestedActionType.INFO_ONLY,
                    article.Id,
                    null,
                    null,
                    0.87m));
            }
        }

        // ---------------------------------------------------------------------
        // 5. KMA & Safety Requirements (PPE & Safety Data Sheets / SDB)
        // ---------------------------------------------------------------------
        var hasApprovedSdbCheck = project.KmaChecks.Any(c =>
            c.Status == KmaCheckStatus.Godkänd &&
            (c.Title.Contains("SDB", StringComparison.OrdinalIgnoreCase) ||
             c.Title.Contains("säkerhetsdatablad", StringComparison.OrdinalIgnoreCase) ||
             (!string.IsNullOrWhiteSpace(c.LinkedSafetyDoc) &&
              c.LinkedSafetyDoc.Contains("SDB", StringComparison.OrdinalIgnoreCase))));

        foreach (var item in items)
        {
            var article = item.Article!;

            if (article.RequiresPpe && !string.IsNullOrWhiteSpace(article.RecommendedPpeSku))
            {
                rulesEvaluated++;
                if (catalogBySku.TryGetValue(article.RecommendedPpeSku, out var ppeArticle) &&
                    !itemByArticleId.ContainsKey(ppeArticle.Id))
                {
                    AddCandidate(new AiFindingCandidate(
                        FindingSeverity.Kritisk,
                        FindingCategory.KmaSäkerhet,
                        FindingSource.Regelmotor,
                        $"Skyddsutrustning krävs: {ppeArticle.Name}",
                        $"{article.Name} ({article.Sku}) kräver personlig skyddsutrustning ({ppeArticle.Sku} – {ppeArticle.Name}) enligt arbetsmiljökrav (KMA). Lägg till på plocklistan före utleverans.",
                        SuggestedActionType.ADD_ARTICLE,
                        ppeArticle.Id,
                        null,
                        1m,
                        0.96m));
                }
            }

            if (article.RequiresSafetyDataSheet)
            {
                rulesEvaluated++;
                var specificSdbApproved = !string.IsNullOrWhiteSpace(article.SafetyDataSheetCode) &&
                    project.KmaChecks.Any(c =>
                        c.Status == KmaCheckStatus.Godkänd &&
                        ((c.LinkedSafetyDoc?.Contains(article.SafetyDataSheetCode, StringComparison.OrdinalIgnoreCase) ?? false) ||
                         c.Title.Contains(article.SafetyDataSheetCode, StringComparison.OrdinalIgnoreCase)));

                if (!specificSdbApproved && (!hasApprovedSdbCheck || project.KmaStatus == KmaStatus.ÅtgärdKrävs))
                {
                    var sdbCode = article.SafetyDataSheetCode ?? "SDB";
                    var kmaStatusLabel = project.KmaStatus == KmaStatus.ÅtgärdKrävs
                        ? "Åtgärd krävs"
                        : project.KmaStatus.ToString();
                    AddCandidate(new AiFindingCandidate(
                        FindingSeverity.Varning,
                        FindingCategory.KmaSäkerhet,
                        FindingSource.Regelmotor,
                        $"Säkerhetsdatablad ({sdbCode}) ej verifierat i projektets KMA",
                        $"{article.Name} kräver godkänt säkerhetsdatablad ({sdbCode}) på arbetsplatsen. Projekt {project.Code} saknar godkänd SDB-kontrollpunkt (nuvarande KMA-status: {kmaStatusLabel}). Bifoga och godkänn SDB i KMA-modulen.",
                        SuggestedActionType.INFO_ONLY,
                        article.Id,
                        null,
                        null,
                        0.94m));
                }
            }
        }

        // ---------------------------------------------------------------------
        // 6. Stock Availability Check (Lagersaldo)
        // ---------------------------------------------------------------------
        var alreadyReservedByThisPicklist = picklist.Status is PicklistStatus.Godkänd or PicklistStatus.UnderPlock or PicklistStatus.Packad;
        foreach (var item in items)
        {
            var article = item.Article!;
            rulesEvaluated++;

            var effectiveAvailable = alreadyReservedByThisPicklist
                ? article.AvailableQuantity + item.RequestedQuantity
                : article.AvailableQuantity;

            if (item.RequestedQuantity > effectiveAvailable)
            {
                if (effectiveAvailable > 0m)
                {
                    AddCandidate(new AiFindingCandidate(
                        FindingSeverity.Varning,
                        FindingCategory.Lagersaldo,
                        FindingSource.Regelmotor,
                        $"Otillräckligt lagersaldo: {article.Name}",
                        $"Begärd kvantitet ({item.RequestedQuantity:0.##} {article.Unit}) överstiger tillgängligt saldo ({effectiveAvailable:0.##} {article.Unit}, hyllplats {article.ShelfLocation}). Justera kvantitet eller gör inleverans före godkännande.",
                        SuggestedActionType.ADJUST_QTY,
                        article.Id,
                        null,
                        effectiveAvailable,
                        0.99m));
                }
                else
                {
                    AddCandidate(new AiFindingCandidate(
                        FindingSeverity.Kritisk,
                        FindingCategory.Lagersaldo,
                        FindingSource.Regelmotor,
                        $"Slut i lager: {article.Name}",
                        $"{article.Name} ({article.Sku}) har 0 {article.Unit} tillgängligt saldo (totalt {article.StockQuantity:0.##}, reserverat {article.ReservedQuantity:0.##}). Beställ påfyllning innan plocklistan godkänns.",
                        SuggestedActionType.INFO_ONLY,
                        article.Id,
                        null,
                        null,
                        0.99m));
                }
            }
        }

        // ---------------------------------------------------------------------
        // 7. Project Budget Impact Check (Budget)
        // ---------------------------------------------------------------------
        if (project.BudgetSek > 0m)
        {
            rulesEvaluated++;
            var additionalCost = picklist.Status is PicklistStatus.Utkast or PicklistStatus.AiGranskad
                ? picklist.TotalCostSek
                : 0m;

            var projectedTotal = projectEconomy.NetCostSek + projectEconomy.ReservedSek + additionalCost;
            var projectedPercent = Math.Round((projectedTotal / project.BudgetSek) * 100m, 1);

            if (projectedTotal > project.BudgetSek)
            {
                AddCandidate(new AiFindingCandidate(
                    FindingSeverity.Kritisk,
                    FindingCategory.Budget,
                    FindingSource.Regelmotor,
                    $"Budgetöverskridning för projekt {project.Code}",
                    $"Plocklistan ({picklist.TotalCostSek:N0} kr) ökar projektets totala förbrukning + reservationer till {projectedTotal:N0} kr, vilket överskrider budgeten på {project.BudgetSek:N0} kr ({projectedPercent:0.0} %).",
                    SuggestedActionType.INFO_ONLY,
                    null,
                    null,
                    null,
                    0.99m));
            }
            else if (projectedPercent >= 85m)
            {
                AddCandidate(new AiFindingCandidate(
                    FindingSeverity.Varning,
                    FindingCategory.Budget,
                    FindingSource.Regelmotor,
                    $"Hög budgetförbrukning ({projectedPercent:0.0} %) på {project.Code}",
                    $"Med denna plocklista ({picklist.TotalCostSek:N0} kr) når projektet {projectedTotal:N0} kr av {project.BudgetSek:N0} kr ({projectedPercent:0.0} %). Säkerställ ekonomisk avstämning med platschef.",
                    SuggestedActionType.INFO_ONLY,
                    null,
                    null,
                    null,
                    0.95m));
            }
        }

        // Sort Critical first, then Warning, then Suggestion
        var ordered = findings
            .OrderBy(f => f.Severity)
            .ThenBy(f => f.Category)
            .ToList();

        return new DeterministicAnalysisOutput(ordered, rulesEvaluated);
    }

    public static string BuildFindingKey(FindingCategory category, int? targetArticleId, SuggestedActionType actionType)
    {
        return $"{category}:{targetArticleId?.ToString() ?? "none"}:{actionType}";
    }

    private static bool IsPipeArticle(Article article)
    {
        return PipeKeywords.Any(k => article.Name.Contains(k, StringComparison.OrdinalIgnoreCase))
            && !FittingKeywords.Any(k => article.Name.Contains(k, StringComparison.OrdinalIgnoreCase));
    }

    private static bool IsFittingArticle(Article article)
    {
        return FittingKeywords.Any(k => article.Name.Contains(k, StringComparison.OrdinalIgnoreCase));
    }

    private static Article? FindDimensionReplacement(Article badArticle, string targetDimension, IReadOnlyList<Article> catalog)
    {
        var skuPrefix = badArticle.Sku.Contains('-')
            ? badArticle.Sku[..badArticle.Sku.LastIndexOf('-')]
            : badArticle.Sku;

        // First try matching SKU prefix + target dimension (e.g. PRK-KOP-25 -> PRK-KOP-32)
        var prefixMatch = catalog.FirstOrDefault(a =>
            a.Id != badArticle.Id &&
            a.IsActive &&
            string.Equals(a.DimensionMm?.Trim(), targetDimension, StringComparison.OrdinalIgnoreCase) &&
            a.Sku.StartsWith(skuPrefix, StringComparison.OrdinalIgnoreCase));

        if (prefixMatch is not null)
        {
            return prefixMatch;
        }

        // Fallback: same category + fitting keyword + target dimension
        return catalog.FirstOrDefault(a =>
            a.Id != badArticle.Id &&
            a.IsActive &&
            string.Equals(a.Category, badArticle.Category, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(a.DimensionMm?.Trim(), targetDimension, StringComparison.OrdinalIgnoreCase) &&
            IsFittingArticle(a));
    }

    /// <summary>Accumulates how much of one accessory the rows on a picklist require.</summary>
    private sealed class AccessoryRequirement(Article requiredArticle)
    {
        private readonly Dictionary<int, AccessorySource> _bySourceItem = new();

        public Article RequiredArticle { get; } = requiredArticle;

        public IReadOnlyCollection<AccessorySource> Sources => _bySourceItem.Values;

        public void Add(PicklistItem sourceItem, AccessoryRule rule, decimal neededQty)
        {
            // One source row can carry several rules towards the same accessory: count it once,
            // using the largest quantity and the strongest rule type.
            if (_bySourceItem.TryGetValue(sourceItem.ArticleId, out var existing))
            {
                var strongerRule = RuleStrength(rule.RuleType) > RuleStrength(existing.Rule.RuleType) ? rule : existing.Rule;
                _bySourceItem[sourceItem.ArticleId] = existing with
                {
                    Rule = strongerRule,
                    Needed = Math.Max(existing.Needed, neededQty),
                    MandatoryNeeded = IsMandatory(rule.RuleType)
                        ? Math.Max(existing.MandatoryNeeded, neededQty)
                        : existing.MandatoryNeeded
                };
                return;
            }

            _bySourceItem[sourceItem.ArticleId] = new AccessorySource(
                sourceItem,
                rule,
                neededQty,
                IsMandatory(rule.RuleType) ? neededQty : 0m);
        }

        public decimal TotalNeeded => _bySourceItem.Values.Sum(s => s.Needed);

        public decimal TotalNeededForMandatory => _bySourceItem.Values.Sum(s => s.MandatoryNeeded);

        public AccessoryRuleType StrongestRuleType => _bySourceItem.Values
            .Select(s => s.Rule.RuleType)
            .OrderByDescending(RuleStrength)
            .First();

        private static bool IsMandatory(AccessoryRuleType type) =>
            type is AccessoryRuleType.ObligatorisktTillbehör or AccessoryRuleType.Skyddsutrustning;

        private static int RuleStrength(AccessoryRuleType type) => type switch
        {
            AccessoryRuleType.Skyddsutrustning => 3,
            AccessoryRuleType.ObligatorisktTillbehör => 2,
            AccessoryRuleType.RekommenderatTillbehör => 1,
            _ => 0
        };
    }

    private sealed record AccessorySource(PicklistItem Item, AccessoryRule Rule, decimal Needed, decimal MandatoryNeeded);

    private static Article? FindOutdoorAlternative(Article indoorArticle, IReadOnlyList<Article> catalog)
    {
        // Prefer Utomhus in same category & same dimension, then Alla in same category & dimension, then any Utomhus in same category
        return catalog
            .Where(a =>
                a.Id != indoorArticle.Id &&
                a.IsActive &&
                string.Equals(a.Category, indoorArticle.Category, StringComparison.OrdinalIgnoreCase) &&
                a.EnvironmentClass is ArticleEnvironmentClass.Utomhus or ArticleEnvironmentClass.Alla)
            .OrderByDescending(a => a.EnvironmentClass == ArticleEnvironmentClass.Utomhus)
            .ThenByDescending(a =>
                !string.IsNullOrWhiteSpace(indoorArticle.DimensionMm) &&
                string.Equals(a.DimensionMm, indoorArticle.DimensionMm, StringComparison.OrdinalIgnoreCase))
            .FirstOrDefault();
    }
}
