using System.Diagnostics;
using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class PicklistService : IPicklistService
{
    private readonly IByggKmaDbContext _db;
    private readonly DeterministicPicklistAnalyzer _deterministicAnalyzer;
    private readonly IAiReviewProvider _aiReviewProvider;
    private readonly ProjectEconomyCalculator _economyCalculator;
    private readonly IIntegrationService _integrationService;

    public PicklistService(
        IByggKmaDbContext db,
        DeterministicPicklistAnalyzer deterministicAnalyzer,
        IAiReviewProvider aiReviewProvider,
        ProjectEconomyCalculator economyCalculator,
        IIntegrationService integrationService)
    {
        _db = db;
        _deterministicAnalyzer = deterministicAnalyzer;
        _aiReviewProvider = aiReviewProvider;
        _economyCalculator = economyCalculator;
        _integrationService = integrationService;
    }

    public async Task<IReadOnlyList<PicklistSummaryDto>> GetPicklistsAsync(
        int? projectId,
        PicklistStatus? status,
        AiReviewStatus? aiReviewStatus,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var query = _db.Picklists
            .AsNoTracking()
            .Include(p => p.Project)
            .Include(p => p.Items)
            .Include(p => p.Findings)
            .AsQueryable();

        if (projectId.HasValue)
        {
            query = query.Where(p => p.ProjectId == projectId.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(p => p.Status == status.Value);
        }

        if (aiReviewStatus.HasValue)
        {
            query = query.Where(p => p.AiReviewStatus == aiReviewStatus.Value);
        }

        var list = await query
            .OrderByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.Id)
            .ToListAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            list = list
                .Where(p =>
                    p.PicklistNumber.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    p.Title.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    p.CreatedBy.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    (p.Project?.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (p.Project?.Code.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false))
                .ToList();
        }

        return list.Select(p => p.ToSummaryDto()).ToList();
    }

    public async Task<PicklistDetailDto> GetPicklistByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(id, asNoTracking: true, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {id} hittades inte.");

        return await BuildDetailDtoAsync(picklist, cancellationToken);
    }

    public async Task<PicklistDetailDto> CreatePicklistAsync(
        CreatePicklistRequest request,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
        {
            throw new BusinessRuleException("Titel på plocklistan är obligatorisk.");
        }

        var project = await _db.Projects
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == request.ProjectId, cancellationToken)
            ?? throw new NotFoundException($"Projekt med ID {request.ProjectId} hittades inte.");

        var picklistNumber = await GeneratePicklistNumberAsync(cancellationToken);
        var now = DateTime.UtcNow;

        var picklist = new Picklist
        {
            PicklistNumber = picklistNumber,
            ProjectId = project.Id,
            Title = request.Title.Trim(),
            CreatedBy = string.IsNullOrWhiteSpace(request.CreatedBy) ? "Platschef" : request.CreatedBy.Trim(),
            Status = PicklistStatus.Utkast,
            NeededByDate = request.NeededByDate == default ? now.AddDays(3) : request.NeededByDate,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            AiReviewStatus = AiReviewStatus.EjGranskad,
            CreatedAt = now
        };

        if (request.Items is { Count: > 0 })
        {
            var requestedIds = request.Items.Select(i => i.ArticleId).Distinct().ToList();
            var articles = await _db.Articles
                .Where(a => requestedIds.Contains(a.Id))
                .ToDictionaryAsync(a => a.Id, cancellationToken);

            foreach (var itemReq in request.Items)
            {
                if (itemReq.RequestedQuantity <= 0m)
                {
                    throw new BusinessRuleException("Begärd kvantitet måste vara större än 0.");
                }

                if (!articles.TryGetValue(itemReq.ArticleId, out var article))
                {
                    throw new NotFoundException($"Artikel med ID {itemReq.ArticleId} hittades inte.");
                }

                EnsureArticleActive(article);

                var existing = picklist.Items.FirstOrDefault(i => i.ArticleId == article.Id);
                if (existing is not null)
                {
                    existing.RequestedQuantity += itemReq.RequestedQuantity;
                    if (!string.IsNullOrWhiteSpace(itemReq.Notes))
                    {
                        existing.Notes = itemReq.Notes.Trim();
                    }
                }
                else
                {
                    picklist.Items.Add(new PicklistItem
                    {
                        ArticleId = article.Id,
                        Article = article,
                        RequestedQuantity = itemReq.RequestedQuantity,
                        UnitPriceSnapshotSek = article.UnitPriceSek,
                        ShelfLocationSnapshot = article.ShelfLocation,
                        Notes = string.IsNullOrWhiteSpace(itemReq.Notes) ? null : itemReq.Notes.Trim()
                    });
                }
            }
        }

        RecalculateTotals(picklist);
        _db.Picklists.Add(picklist);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetPicklistByIdAsync(picklist.Id, cancellationToken);
    }

    public async Task<PicklistDetailDto> AddItemAsync(
        int picklistId,
        CreatePicklistItemRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request.RequestedQuantity <= 0m)
        {
            throw new BusinessRuleException("Begärd kvantitet måste vara större än 0.");
        }

        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        EnsureEditable(picklist);

        var article = await _db.Articles
            .FirstOrDefaultAsync(a => a.Id == request.ArticleId, cancellationToken)
            ?? throw new NotFoundException($"Artikel med ID {request.ArticleId} hittades inte.");

        EnsureArticleActive(article);

        var existingItem = picklist.Items.FirstOrDefault(i => i.ArticleId == article.Id);
        if (existingItem is not null)
        {
            existingItem.RequestedQuantity += request.RequestedQuantity;
            if (!string.IsNullOrWhiteSpace(request.Notes))
            {
                existingItem.Notes = request.Notes.Trim();
            }
        }
        else
        {
            var newItem = new PicklistItem
            {
                PicklistId = picklist.Id,
                ArticleId = article.Id,
                Article = article,
                RequestedQuantity = request.RequestedQuantity,
                UnitPriceSnapshotSek = article.UnitPriceSek,
                ShelfLocationSnapshot = article.ShelfLocation,
                Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim()
            };
            picklist.Items.Add(newItem);
            _db.PicklistItems.Add(newItem);
        }

        RecalculateTotals(picklist);
        MarkReviewOutdated(picklist);
        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDetailDtoAsync(picklist, cancellationToken);
    }

    public async Task<PicklistDetailDto> UpdateItemAsync(
        int picklistId,
        int itemId,
        UpdatePicklistItemRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request.RequestedQuantity <= 0m)
        {
            throw new BusinessRuleException("Begärd kvantitet måste vara större än 0.");
        }

        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        EnsureEditable(picklist);

        var item = picklist.Items.FirstOrDefault(i => i.Id == itemId)
            ?? throw new NotFoundException($"Plocklisterad med ID {itemId} hittades inte på {picklist.PicklistNumber}.");

        var quantityChanged = item.RequestedQuantity != request.RequestedQuantity;
        item.RequestedQuantity = request.RequestedQuantity;
        if (request.Notes is not null)
        {
            item.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        }

        RecalculateTotals(picklist);
        if (quantityChanged)
        {
            MarkReviewOutdated(picklist);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDetailDtoAsync(picklist, cancellationToken);
    }

    public async Task<PicklistDetailDto> DeleteItemAsync(
        int picklistId,
        int itemId,
        CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        EnsureEditable(picklist);

        var item = picklist.Items.FirstOrDefault(i => i.Id == itemId)
            ?? throw new NotFoundException($"Plocklisterad med ID {itemId} hittades inte på {picklist.PicklistNumber}.");

        picklist.Items.Remove(item);
        _db.PicklistItems.Remove(item);

        RecalculateTotals(picklist);
        MarkReviewOutdated(picklist);
        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDetailDtoAsync(picklist, cancellationToken);
    }

    public async Task<AiReviewResultDto> RunAiReviewAsync(
        int picklistId,
        RunAiReviewRequest? request,
        CancellationToken cancellationToken = default)
    {
        var sw = Stopwatch.StartNew();

        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        var project = picklist.Project
            ?? throw new NotFoundException($"Projekt för plocklista {picklist.PicklistNumber} hittades inte.");

        if (picklist.Status is not (PicklistStatus.Utkast or PicklistStatus.AiGranskad))
        {
            throw new BusinessRuleException(
                $"Plocklista {picklist.PicklistNumber} är redan godkänd (status '{picklist.Status}'). Granskningen kan bara köras innan listan godkänns.");
        }

        if (picklist.Items.Count == 0)
        {
            throw new BusinessRuleException("Lägg till minst en artikelrad innan plocklistan granskas.");
        }

        var activeRules = await _db.AccessoryRules
            .AsNoTracking()
            .Include(r => r.SourceArticle)
            .Include(r => r.RequiredArticle)
            .Where(r => r.IsActive)
            .ToListAsync(cancellationToken);

        var activeCatalog = await _db.Articles
            .AsNoTracking()
            .Where(a => a.IsActive)
            .ToListAsync(cancellationToken);

        var projectEconomy = await _economyCalculator.ComputeForProjectAsync(project.Id, cancellationToken);

        // Layer 1: Deterministic Domain Rule Engine
        var deterministicOutput = _deterministicAnalyzer.Analyze(
            picklist,
            project,
            activeRules,
            activeCatalog,
            projectEconomy);

        // Layer 2: Optional External LLM Augmentation with Graceful Fallback
        var forceMode = string.IsNullOrWhiteSpace(request?.ForceMode) ? "Auto" : request.ForceMode.Trim();
        var aiContext = new AiReviewContext(
            picklist,
            project,
            activeCatalog,
            deterministicOutput.Findings,
            forceMode);

        var llmEvaluation = await _aiReviewProvider.AugmentReviewAsync(aiContext, cancellationToken);

        // Merge Layer 1 + Layer 2 findings
        var dismissedKeys = picklist.Findings
            .Where(f => f.ResolutionStatus == FindingResolutionStatus.Ignorerad)
            .Select(f => DeterministicPicklistAnalyzer.BuildFindingKey(f.Category, f.TargetArticleId, f.SuggestedActionType))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var mergedCandidates = new List<AiFindingCandidate>();
        var mergedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var candidate in deterministicOutput.Findings)
        {
            var key = DeterministicPicklistAnalyzer.BuildFindingKey(
                candidate.Category,
                candidate.TargetArticleId,
                candidate.SuggestedActionType);

            if (dismissedKeys.Contains(key))
            {
                continue;
            }

            var upgraded = llmEvaluation.CorroboratedFindingKeys.Contains(key)
                ? candidate with { Source = FindingSource.Hybrid }
                : candidate;

            if (mergedKeys.Add(key))
            {
                mergedCandidates.Add(upgraded);
            }
        }

        foreach (var llmCandidate in llmEvaluation.AdditionalFindings)
        {
            var key = DeterministicPicklistAnalyzer.BuildFindingKey(
                llmCandidate.Category,
                llmCandidate.TargetArticleId,
                llmCandidate.SuggestedActionType);

            if (!dismissedKeys.Contains(key) && mergedKeys.Add(key))
            {
                mergedCandidates.Add(llmCandidate);
            }
        }

        // Remove previous OPEN findings while preserving resolved/dismissed history
        var previousOpenFindings = picklist.Findings
            .Where(f => f.ResolutionStatus == FindingResolutionStatus.Öppen)
            .ToList();

        foreach (var oldFinding in previousOpenFindings)
        {
            picklist.Findings.Remove(oldFinding);
            _db.AiReviewFindings.Remove(oldFinding);
        }

        var now = DateTime.UtcNow;
        var reviewRunId = $"run-{now:yyyyMMdd-HHmmss}-{Guid.NewGuid().ToString("N")[..6]}";

        var persistedNewFindings = new List<AiReviewFinding>();
        foreach (var c in mergedCandidates.OrderBy(f => f.Severity).ThenBy(f => f.Category))
        {
            var finding = new AiReviewFinding
            {
                PicklistId = picklist.Id,
                ReviewRunId = reviewRunId,
                Severity = c.Severity,
                Category = c.Category,
                Source = c.Source,
                Title = c.Title,
                Explanation = c.Explanation,
                SuggestedActionType = c.SuggestedActionType,
                TargetArticleId = c.TargetArticleId,
                ReplacementArticleId = c.ReplacementArticleId,
                SuggestedQuantity = c.SuggestedQuantity,
                Confidence = c.Confidence,
                ResolutionStatus = FindingResolutionStatus.Öppen
            };

            picklist.Findings.Add(finding);
            _db.AiReviewFindings.Add(finding);
            persistedNewFindings.Add(finding);
        }

        picklist.LastAiReviewedAt = now;
        picklist.AiReviewStatus = persistedNewFindings.Count > 0
            ? AiReviewStatus.AvvikelserHittade
            : AiReviewStatus.Godkänd;

        if (picklist.Status == PicklistStatus.Utkast)
        {
            picklist.Status = PicklistStatus.AiGranskad;
        }

        await _db.SaveChangesAsync(cancellationToken);
        sw.Stop();

        var criticalCount = persistedNewFindings.Count(f => f.Severity == FindingSeverity.Kritisk);
        var warningCount = persistedNewFindings.Count(f => f.Severity == FindingSeverity.Varning);
        var suggestionCount = persistedNewFindings.Count(f => f.Severity == FindingSeverity.Förslag);
        var estimatedSavings = EstimateRiskSavingsSek(persistedNewFindings);

        var responseMessage = llmEvaluation.LlmUsed
            ? $"Live LLM + regelmotor slutförd ({llmEvaluation.ModelName}): {persistedNewFindings.Count} fynd ({criticalCount} kritiska) på {sw.ElapsedMilliseconds} ms."
            : $"Hybrid Lokal regelmotor slutförd: {persistedNewFindings.Count} fynd ({criticalCount} kritiska), {deterministicOutput.RulesEvaluated} regler evaluerade på {sw.ElapsedMilliseconds} ms.";

        await _integrationService.LogDirectSyncAsync(
            IntegrationSystemName.AiTjanst,
            "PicklistAiReview",
            picklist.PicklistNumber,
            new
            {
                picklistId = picklist.Id,
                picklistNumber = picklist.PicklistNumber,
                reviewRunId,
                triggeredBy = request?.TriggeredBy ?? "Användare",
                mode = llmEvaluation.Mode,
                model = llmEvaluation.ModelName,
                llmUsed = llmEvaluation.LlmUsed,
                rulesEvaluated = deterministicOutput.RulesEvaluated,
                totalFindings = persistedNewFindings.Count,
                criticalCount,
                warningCount,
                suggestionCount,
                estimatedRiskSavingsSek = estimatedSavings
            },
            IntegrationSyncStatus.Synkad,
            responseMessage,
            cancellationToken);

        var freshPicklist = await LoadPicklistGraphAsync(picklist.Id, asNoTracking: true, cancellationToken)
            ?? picklist;
        var detailDto = await BuildDetailDtoAsync(freshPicklist, cancellationToken);
        var findingDtos = detailDto.Findings
            .Where(f => f.ReviewRunId == reviewRunId)
            .ToList();

        return new AiReviewResultDto(
            picklist.Id,
            reviewRunId,
            now,
            picklist.AiReviewStatus,
            new AiEngineMetadataDto(
                llmEvaluation.Mode,
                llmEvaluation.ProviderName,
                llmEvaluation.ModelName,
                deterministicOutput.RulesEvaluated,
                Math.Max(1, sw.ElapsedMilliseconds),
                llmEvaluation.LlmUsed,
                llmEvaluation.FallbackReason),
            new AiReviewSummaryDto(
                persistedNewFindings.Count,
                criticalCount,
                warningCount,
                suggestionCount,
                estimatedSavings),
            findingDtos,
            detailDto);
    }

    public async Task<FindingResolutionResponseDto> ApplyFindingAsync(
        int picklistId,
        int findingId,
        ApplyFindingRequest? request,
        CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        var finding = picklist.Findings.FirstOrDefault(f => f.Id == findingId)
            ?? throw new NotFoundException($"AI-fynd med ID {findingId} hittades inte på {picklist.PicklistNumber}.");

        if (finding.ResolutionStatus != FindingResolutionStatus.Öppen)
        {
            throw new BusinessRuleException($"Fyndet är redan hanterat med status '{finding.ResolutionStatus}'.");
        }

        if (finding.SuggestedActionType != SuggestedActionType.INFO_ONLY)
        {
            EnsureEditable(picklist);
        }

        string actionSummary;

        switch (finding.SuggestedActionType)
        {
            case SuggestedActionType.ADD_ARTICLE:
            {
                if (!finding.TargetArticleId.HasValue)
                {
                    throw new BusinessRuleException("Fyndet saknar målartikel för åtgärden ADD_ARTICLE.");
                }

                var article = await _db.Articles
                    .FirstOrDefaultAsync(a => a.Id == finding.TargetArticleId.Value, cancellationToken)
                    ?? throw new NotFoundException($"Artikel med ID {finding.TargetArticleId.Value} hittades inte.");

                var qty = finding.SuggestedQuantity is > 0m ? finding.SuggestedQuantity.Value : 1m;
                var existing = picklist.Items.FirstOrDefault(i => i.ArticleId == article.Id);
                if (existing is not null)
                {
                    existing.RequestedQuantity = Math.Max(existing.RequestedQuantity, qty);
                    existing.Notes = $"Kvantitet uppdaterad via AI-granskning ({finding.Category})";
                }
                else
                {
                    var newItem = new PicklistItem
                    {
                        PicklistId = picklist.Id,
                        ArticleId = article.Id,
                        Article = article,
                        RequestedQuantity = qty,
                        UnitPriceSnapshotSek = article.UnitPriceSek,
                        ShelfLocationSnapshot = article.ShelfLocation,
                        Notes = $"Tillagd via AI 1-klick ({finding.Category})"
                    };
                    picklist.Items.Add(newItem);
                    _db.PicklistItems.Add(newItem);
                }

                actionSummary = $"Lade till {article.Sku} ({article.Name}), {qty:0.##} {article.Unit}.";
                break;
            }

            case SuggestedActionType.REPLACE_ARTICLE:
            {
                if (!finding.TargetArticleId.HasValue || !finding.ReplacementArticleId.HasValue)
                {
                    throw new BusinessRuleException("Fyndet saknar mål- eller ersättningsartikel för REPLACE_ARTICLE.");
                }

                var replacement = await _db.Articles
                    .FirstOrDefaultAsync(a => a.Id == finding.ReplacementArticleId.Value, cancellationToken)
                    ?? throw new NotFoundException($"Ersättningsartikel med ID {finding.ReplacementArticleId.Value} hittades inte.");

                var targetItem = picklist.Items.FirstOrDefault(i => i.ArticleId == finding.TargetArticleId.Value);
                var oldSku = targetItem?.Article?.Sku ?? finding.TargetArticle?.Sku ?? $"#{finding.TargetArticleId}";
                var qty = finding.SuggestedQuantity is > 0m
                    ? finding.SuggestedQuantity.Value
                    : targetItem?.RequestedQuantity ?? 1m;

                var existingReplacement = picklist.Items.FirstOrDefault(i => i.ArticleId == replacement.Id);

                if (targetItem is not null)
                {
                    if (existingReplacement is not null && existingReplacement.Id != targetItem.Id)
                    {
                        existingReplacement.RequestedQuantity += qty;
                        existingReplacement.Notes = $"Sammanslagen vid AI-utbyte av {oldSku}";
                        picklist.Items.Remove(targetItem);
                        _db.PicklistItems.Remove(targetItem);
                    }
                    else
                    {
                        targetItem.ArticleId = replacement.Id;
                        targetItem.Article = replacement;
                        targetItem.RequestedQuantity = qty;
                        targetItem.UnitPriceSnapshotSek = replacement.UnitPriceSek;
                        targetItem.ShelfLocationSnapshot = replacement.ShelfLocation;
                        targetItem.Notes = $"Utbytt via AI 1-klick (ersatte {oldSku})";
                    }
                }
                else if (existingReplacement is not null)
                {
                    actionSummary = $"{oldSku} fanns inte längre på listan och {replacement.Sku} finns redan — inga rader behövde ändras.";
                    break;
                }
                else
                {
                    var newItem = new PicklistItem
                    {
                        PicklistId = picklist.Id,
                        ArticleId = replacement.Id,
                        Article = replacement,
                        RequestedQuantity = qty,
                        UnitPriceSnapshotSek = replacement.UnitPriceSek,
                        ShelfLocationSnapshot = replacement.ShelfLocation,
                        Notes = $"Tillagd vid AI-utbyte (ersatte {oldSku})"
                    };
                    picklist.Items.Add(newItem);
                    _db.PicklistItems.Add(newItem);
                }

                actionSummary = $"Bytte {oldSku} mot {replacement.Sku} ({qty:0.##} {replacement.Unit}).";
                break;
            }

            case SuggestedActionType.ADJUST_QTY:
            {
                if (!finding.TargetArticleId.HasValue || finding.SuggestedQuantity is not > 0m)
                {
                    throw new BusinessRuleException("Fyndet saknar målartikel eller giltig föreslagen kvantitet för ADJUST_QTY.");
                }

                var targetItem = picklist.Items.FirstOrDefault(i => i.ArticleId == finding.TargetArticleId.Value)
                    ?? throw new BusinessRuleException(
                        $"Artikeln {finding.TargetArticle?.Sku ?? $"#{finding.TargetArticleId.Value}"} finns inte längre på plocklistan. Kör granskningen igen eller avvisa fyndet.");

                targetItem.RequestedQuantity = finding.SuggestedQuantity.Value;
                targetItem.Notes = $"Kvantitet justerad via AI 1-klick ({finding.Category})";

                var sku = targetItem.Article?.Sku ?? $"#{targetItem.ArticleId}";
                var unit = targetItem.Article?.Unit ?? "st";
                actionSummary = $"Justerade kvantitet för {sku} till {finding.SuggestedQuantity.Value:0.##} {unit}.";
                break;
            }

            default:
                actionSummary = $"Bekräftade och kvitterade kontrollpunkt: {finding.Title}.";
                break;
        }

        finding.ResolutionStatus = FindingResolutionStatus.Åtgärdad;
        finding.ResolvedBy = string.IsNullOrWhiteSpace(request?.ResolvedBy) ? "Platschef" : request.ResolvedBy.Trim();
        finding.ResolutionNote = string.IsNullOrWhiteSpace(request?.ResolutionNote)
            ? "Accepterat AI-förslag via 1-klick."
            : request.ResolutionNote.Trim();
        finding.ResolvedAt = DateTime.UtcNow;

        RecalculateTotals(picklist);
        RecalculateAiReviewStatus(picklist);

        await _db.SaveChangesAsync(cancellationToken);

        var detailDto = await BuildDetailDtoAsync(picklist, cancellationToken);
        return new FindingResolutionResponseDto(finding.ToDto(), detailDto, actionSummary);
    }

    public async Task<FindingResolutionResponseDto> DismissFindingAsync(
        int picklistId,
        int findingId,
        DismissFindingRequest request,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.ResolutionNote))
        {
            throw new BusinessRuleException("Motivering (resolutionNote) krävs vid avvisning av AI-avvikelse för KMA-spårbarhet.");
        }

        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        var finding = picklist.Findings.FirstOrDefault(f => f.Id == findingId)
            ?? throw new NotFoundException($"AI-fynd med ID {findingId} hittades inte på {picklist.PicklistNumber}.");

        if (finding.ResolutionStatus != FindingResolutionStatus.Öppen)
        {
            throw new BusinessRuleException($"Fyndet är redan hanterat med status '{finding.ResolutionStatus}'.");
        }

        finding.ResolutionStatus = FindingResolutionStatus.Ignorerad;
        finding.ResolutionNote = request.ResolutionNote.Trim();
        finding.ResolvedBy = string.IsNullOrWhiteSpace(request.ResolvedBy) ? "Platschef" : request.ResolvedBy.Trim();
        finding.ResolvedAt = DateTime.UtcNow;

        RecalculateAiReviewStatus(picklist);
        await _db.SaveChangesAsync(cancellationToken);

        var detailDto = await BuildDetailDtoAsync(picklist, cancellationToken);
        return new FindingResolutionResponseDto(
            finding.ToDto(),
            detailDto,
            $"Avvisade avvikelse '{finding.Title}' med KMA-motivering.");
    }

    public async Task<PicklistDetailDto> UpdateStatusAsync(
        int picklistId,
        UpdatePicklistStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        var performedBy = string.IsNullOrWhiteSpace(request.PerformedBy) ? "Användare" : request.PerformedBy.Trim();

        if (picklist.Status == request.TargetStatus)
        {
            return await BuildDetailDtoAsync(picklist, cancellationToken);
        }

        switch (request.TargetStatus)
        {
            case PicklistStatus.Godkänd:
            {
                if (picklist.Status is not (PicklistStatus.Utkast or PicklistStatus.AiGranskad))
                {
                    throw new BusinessRuleException(
                        $"Kan inte godkänna plocklista i status '{picklist.Status}'.");
                }

                if (picklist.Items.Count == 0)
                {
                    throw new BusinessRuleException("Kan inte godkänna en tom plocklista utan artikelrader.");
                }

                var openCriticalCount = picklist.Findings.Count(f =>
                    f.ResolutionStatus == FindingResolutionStatus.Öppen &&
                    f.Severity == FindingSeverity.Kritisk);

                if (openCriticalCount > 0)
                {
                    if (!request.OverrideOpenCriticalFindings)
                    {
                        throw new BusinessRuleException(
                            $"Plocklistan har {openCriticalCount} öppna kritiska AI-avvikelser. Åtgärda eller avvisa dem innan godkännande, eller ange overrideOpenCriticalFindings med motivering.");
                    }

                    if (string.IsNullOrWhiteSpace(request.Note))
                    {
                        throw new BusinessRuleException(
                            "Motivering i 'note' krävs när öppna kritiska avvikelser åsidosätts vid godkännande.");
                    }
                }

                // Validate available stock and reserve
                foreach (var item in picklist.Items)
                {
                    var article = item.Article!;
                    if (article.AvailableQuantity < item.RequestedQuantity)
                    {
                        throw new BusinessRuleException(
                            $"Otillräckligt tillgängligt lagersaldo för {article.Sku} ({article.Name}): begärt {item.RequestedQuantity:0.##} {article.Unit}, tillgängligt {article.AvailableQuantity:0.##} {article.Unit}.");
                    }
                }

                var now = DateTime.UtcNow;
                foreach (var item in picklist.Items)
                {
                    var article = item.Article!;
                    article.ReservedQuantity += item.RequestedQuantity;

                    var movement = new StockMovement
                    {
                        ArticleId = article.Id,
                        Article = article,
                        PicklistId = picklist.Id,
                        Picklist = picklist,
                        MovementType = StockMovementType.Reservation,
                        QuantityDelta = 0m,
                        ReservedDelta = item.RequestedQuantity,
                        ResultingStock = article.StockQuantity,
                        UnitCostSek = item.UnitPriceSnapshotSek,
                        PerformedBy = performedBy,
                        Note = string.IsNullOrWhiteSpace(request.Note)
                            ? $"Reserverad vid godkännande av {picklist.PicklistNumber}"
                            : request.Note.Trim(),
                        CreatedAt = now
                    };
                    picklist.StockMovements.Add(movement);
                    _db.StockMovements.Add(movement);
                }

                picklist.Status = PicklistStatus.Godkänd;
                RecalculateTotals(picklist);
                await _db.SaveChangesAsync(cancellationToken);
                break;
            }

            case PicklistStatus.UnderPlock:
            {
                if (picklist.Status != PicklistStatus.Godkänd)
                {
                    throw new BusinessRuleException(
                        $"Plocklistan måste vara 'Godkänd' innan lagerplock kan startas (nuvarande status: '{picklist.Status}').");
                }

                picklist.Status = PicklistStatus.UnderPlock;
                await _db.SaveChangesAsync(cancellationToken);
                break;
            }

            case PicklistStatus.Packad:
            {
                if (picklist.Status is not (PicklistStatus.Godkänd or PicklistStatus.UnderPlock))
                {
                    throw new BusinessRuleException(
                        $"Plocklistan måste vara 'Godkänd' eller 'UnderPlock' för att markeras som 'Packad' (nuvarande status: '{picklist.Status}').");
                }

                if (picklist.Status == PicklistStatus.Godkänd)
                {
                    // Packed straight from "approved", without using pick mode: everything
                    // was packed as ordered.
                    foreach (var item in picklist.Items)
                    {
                        item.PickedQuantity = item.RequestedQuantity;
                    }
                }
                else if (picklist.Items.All(i => i.PickedQuantity <= 0m))
                {
                    // Picking was started: the recorded quantities are what gets packed.
                    // A row left at 0 is not picked; it is never counted as fully picked.
                    throw new BusinessRuleException(
                        $"Inget är plockat på {picklist.PicklistNumber} ännu. Registrera plockade antal innan listan packas.");
                }

                picklist.Status = PicklistStatus.Packad;
                RecalculateTotals(picklist);
                await _db.SaveChangesAsync(cancellationToken);
                break;
            }

            case PicklistStatus.Skickad:
            {
                if (picklist.Status != PicklistStatus.Packad)
                {
                    throw new BusinessRuleException(
                        $"Plocklistan måste vara plockad och markerad som 'Packad' innan den skickas (nuvarande status: '{picklist.Status}').");
                }

                await DispatchPicklistInternalAsync(picklist, performedBy, request.Note, cancellationToken);
                break;
            }

            case PicklistStatus.Levererad:
            {
                if (picklist.Status != PicklistStatus.Skickad)
                {
                    throw new BusinessRuleException(
                        $"Plocklistan måste vara skickad innan leveransen kan bekräftas (nuvarande status: '{picklist.Status}').");
                }

                picklist.Status = PicklistStatus.Levererad;
                await _db.SaveChangesAsync(cancellationToken);
                break;
            }

            default:
                throw new BusinessRuleException(
                    $"Ogiltig statusövergång från '{picklist.Status}' till '{request.TargetStatus}'.");
        }

        return await BuildDetailDtoAsync(picklist, cancellationToken);
    }

    public async Task EnsureDispatchedForDeliveryAsync(
        int picklistId,
        string performedBy,
        string? note,
        CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        if (picklist.Status is PicklistStatus.Utkast or PicklistStatus.AiGranskad)
        {
            // Never bypass the approval step (critical-finding gate + stock reservation) via a delivery receipt.
            throw new BusinessRuleException(
                $"Plocklista {picklist.PicklistNumber} är inte godkänd. Godkänn plocklistan innan leveransen kvitteras.");
        }

        if (picklist.Status is PicklistStatus.Godkänd or PicklistStatus.UnderPlock or PicklistStatus.Packad)
        {
            await DispatchPicklistInternalAsync(picklist, performedBy, note, cancellationToken);
        }

        picklist.Status = PicklistStatus.Levererad;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<PicklistDetailDto> UpdatePickProgressAsync(
        int picklistId,
        UpdatePickProgressRequest request,
        CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        if (picklist.Status is not (PicklistStatus.Godkänd or PicklistStatus.UnderPlock))
        {
            throw new BusinessRuleException(
                $"Lagerplock kan endast uppdateras i status 'Godkänd' eller 'UnderPlock' (nuvarande status: '{picklist.Status}').");
        }

        if (request.Items is null || request.Items.Count == 0)
        {
            throw new BusinessRuleException("Minst en artikelrad krävs för att uppdatera plockstatus.");
        }

        foreach (var input in request.Items)
        {
            var item = picklist.Items.FirstOrDefault(i => i.Id == input.PicklistItemId)
                ?? throw new NotFoundException($"Plocklisterad med ID {input.PicklistItemId} hittades inte.");

            if (input.PickedQuantity < 0m)
            {
                throw new BusinessRuleException("Plockad kvantitet kan inte vara negativ.");
            }

            if (input.PickedQuantity > item.RequestedQuantity)
            {
                throw new BusinessRuleException(
                    $"Plockad kvantitet ({input.PickedQuantity:0.##}) för {item.Article?.Sku} kan inte överstiga begärd/reserverad kvantitet ({item.RequestedQuantity:0.##}).");
            }

            item.PickedQuantity = input.PickedQuantity;
            if (input.Notes is not null)
            {
                item.Notes = string.IsNullOrWhiteSpace(input.Notes) ? null : input.Notes.Trim();
            }
        }

        if (picklist.Status == PicklistStatus.Godkänd)
        {
            picklist.Status = PicklistStatus.UnderPlock;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await BuildDetailDtoAsync(picklist, cancellationToken);
    }

    public async Task<ReturnMaterialsResponseDto> ReturnMaterialsAsync(
        int picklistId,
        ReturnMaterialsRequest request,
        CancellationToken cancellationToken = default)
    {
        var picklist = await LoadPicklistGraphAsync(picklistId, asNoTracking: false, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {picklistId} hittades inte.");

        if (picklist.Status is not (PicklistStatus.Skickad or PicklistStatus.Levererad))
        {
            throw new BusinessRuleException(
                $"Retur från arbetsplats kan endast registreras för skickade eller levererade plocklistor (nuvarande status: '{picklist.Status}').");
        }

        if (request.Items is null || request.Items.Count == 0)
        {
            throw new BusinessRuleException("Ange minst en artikelrad att returnera.");
        }

        var performedBy = string.IsNullOrWhiteSpace(request.PerformedBy) ? "Platschef" : request.PerformedBy.Trim();
        var now = DateTime.UtcNow;
        var createdMovements = new List<StockMovement>();
        decimal totalCreditedSek = 0m;

        foreach (var input in request.Items)
        {
            if (input.ReturnQuantity <= 0m)
            {
                throw new BusinessRuleException("Returkvantitet måste vara större än 0.");
            }

            var item = picklist.Items.FirstOrDefault(i => i.Id == input.PicklistItemId)
                ?? throw new NotFoundException($"Plocklisterad med ID {input.PicklistItemId} hittades inte på {picklist.PicklistNumber}.");

            // Dispatch records what was sent in PickedQuantity; a row that was not picked
            // was never delivered and cannot be returned.
            var remainingReturnable = item.PickedQuantity - item.ReturnedQuantity;

            if (input.ReturnQuantity > remainingReturnable)
            {
                throw new BusinessRuleException(
                    $"Returkvantitet ({input.ReturnQuantity:0.##}) för {item.Article?.Sku} överstiger möjlig returkvantitet ({remainingReturnable:0.##}).");
            }

            var article = item.Article!;
            item.ReturnedQuantity += input.ReturnQuantity;
            article.StockQuantity += input.ReturnQuantity;

            var lineCredit = Math.Round(input.ReturnQuantity * item.UnitPriceSnapshotSek, 2);
            totalCreditedSek += lineCredit;

            var movement = new StockMovement
            {
                ArticleId = article.Id,
                Article = article,
                PicklistId = picklist.Id,
                Picklist = picklist,
                MovementType = StockMovementType.Retur,
                QuantityDelta = input.ReturnQuantity,
                ResultingStock = article.StockQuantity,
                UnitCostSek = item.UnitPriceSnapshotSek,
                PerformedBy = performedBy,
                Note = !string.IsNullOrWhiteSpace(input.Note)
                    ? input.Note.Trim()
                    : !string.IsNullOrWhiteSpace(request.Reason)
                        ? request.Reason.Trim()
                        : $"Retur från arbetsplats ({picklist.PicklistNumber})",
                CreatedAt = now
            };

            picklist.StockMovements.Add(movement);
            _db.StockMovements.Add(movement);
            createdMovements.Add(movement);
        }

        await _db.SaveChangesAsync(cancellationToken);

        var syncLog = await _integrationService.EnqueueAndDispatchAsync(
            IntegrationSystemName.FortnoxEkonomi,
            "MaterialReturnCredit",
            picklist.PicklistNumber,
            new
            {
                projectCode = picklist.Project?.Code,
                picklistNumber = picklist.PicklistNumber,
                creditedAmountSek = -Math.Round(totalCreditedSek, 2),
                reason = request.Reason ?? "Retur av oanvänt byggmaterial",
                performedBy,
                returnedLines = createdMovements.Select(m => new
                {
                    sku = m.Article?.Sku,
                    quantity = m.QuantityDelta,
                    unitCostSek = m.UnitCostSek
                }).ToList()
            },
            cancellationToken);

        var detailDto = await BuildDetailDtoAsync(picklist, cancellationToken);
        return new ReturnMaterialsResponseDto(
            detailDto,
            Math.Round(totalCreditedSek, 2),
            createdMovements.Select(m => m.ToDto()).ToList(),
            syncLog);
    }

    private async Task DispatchPicklistInternalAsync(
        Picklist picklist,
        string performedBy,
        string? note,
        CancellationToken cancellationToken)
    {
        var alreadyDispatched = picklist.StockMovements.Any(m => m.MovementType == StockMovementType.Uttag);
        if (alreadyDispatched)
        {
            picklist.Status = PicklistStatus.Skickad;
            await _db.SaveChangesAsync(cancellationToken);
            return;
        }

        // What leaves the warehouse is what was picked. Only a list that never entered
        // picking (still "approved") ships as ordered.
        var packedAsOrdered = picklist.Status == PicklistStatus.Godkänd;
        decimal DispatchQuantity(PicklistItem item) =>
            packedAsOrdered ? item.RequestedQuantity : item.PickedQuantity;

        if (picklist.Items.All(i => DispatchQuantity(i) <= 0m))
        {
            throw new BusinessRuleException(
                $"Inget är plockat på {picklist.PicklistNumber}. Registrera plockade antal innan listan skickas.");
        }

        foreach (var item in picklist.Items)
        {
            var article = item.Article!;
            var quantity = DispatchQuantity(item);

            if (article.StockQuantity < quantity)
            {
                throw new BusinessRuleException(
                    $"Otillräckligt fysiskt lagersaldo för {article.Sku} ({article.Name}) vid utleverans: saldo {article.StockQuantity:0.##}, uttag {quantity:0.##}.");
            }
        }

        var now = DateTime.UtcNow;
        decimal dispatchedCostSek = 0m;
        var defaultNote = $"Utleverans {picklist.PicklistNumber} till {picklist.Project?.Code}";

        foreach (var item in picklist.Items)
        {
            var article = item.Article!;
            var quantity = DispatchQuantity(item);
            item.PickedQuantity = quantity;

            // The whole reservation is released, also for rows sent short or not at all.
            article.ReservedQuantity = Math.Max(0m, article.ReservedQuantity - item.RequestedQuantity);

            StockMovement movement;
            if (quantity > 0m)
            {
                article.StockQuantity -= quantity;
                dispatchedCostSek += Math.Round(quantity * item.UnitPriceSnapshotSek, 2);

                movement = new StockMovement
                {
                    MovementType = StockMovementType.Uttag,
                    QuantityDelta = -quantity,
                    ReservedDelta = -item.RequestedQuantity,
                    Note = string.IsNullOrWhiteSpace(note) ? defaultNote : note.Trim(),
                };
            }
            else
            {
                movement = new StockMovement
                {
                    MovementType = StockMovementType.Reservation,
                    QuantityDelta = 0m,
                    ReservedDelta = -item.RequestedQuantity,
                    Note = $"Reservation släppt: inget plockat vid utleverans av {picklist.PicklistNumber}",
                };
            }

            movement.ArticleId = article.Id;
            movement.Article = article;
            movement.PicklistId = picklist.Id;
            movement.Picklist = picklist;
            movement.ResultingStock = article.StockQuantity;
            movement.UnitCostSek = item.UnitPriceSnapshotSek;
            movement.PerformedBy = performedBy;
            movement.CreatedAt = now;

            picklist.StockMovements.Add(movement);
            _db.StockMovements.Add(movement);
        }

        picklist.Status = PicklistStatus.Skickad;
        RecalculateTotals(picklist);
        await _db.SaveChangesAsync(cancellationToken);

        var shippedItems = picklist.Items.Where(i => i.PickedQuantity > 0m).ToList();

        // Outbox: Fortnox Ekonomi cost allocation
        await _integrationService.EnqueueAndDispatchAsync(
            IntegrationSystemName.FortnoxEkonomi,
            "PicklistDispatched",
            picklist.PicklistNumber,
            new
            {
                projectCode = picklist.Project?.Code,
                projectName = picklist.Project?.Name,
                picklistNumber = picklist.PicklistNumber,
                amountSek = Math.Round(dispatchedCostSek, 2),
                itemCount = shippedItems.Count,
                performedBy
            },
            cancellationToken);

        // Outbox: KMA-plattform compliance & SDB delivery log (only for material that left)
        var sdbCodes = shippedItems
            .Where(i => i.Article is { RequiresSafetyDataSheet: true })
            .Select(i => i.Article!.SafetyDataSheetCode ?? i.Article.Sku)
            .Distinct()
            .ToList();

        await _integrationService.EnqueueAndDispatchAsync(
            IntegrationSystemName.KmaPlattform,
            "MaterialDeliveredKma",
            picklist.PicklistNumber,
            new
            {
                projectCode = picklist.Project?.Code,
                picklistNumber = picklist.PicklistNumber,
                safetyDataSheetCodes = sdbCodes,
                ecoCertifications = shippedItems
                    .Where(i => i.Article is not null)
                    .Select(i => i.Article!.EcoCertification)
                    .Distinct()
                    .ToList(),
                performedBy
            },
            cancellationToken);
    }

    private async Task<Picklist?> LoadPicklistGraphAsync(
        int id,
        bool asNoTracking,
        CancellationToken cancellationToken)
    {
        IQueryable<Picklist> query = _db.Picklists
            .Include(p => p.Project)
                .ThenInclude(pr => pr!.KmaChecks)
            .Include(p => p.Items)
                .ThenInclude(i => i.Article)
            .Include(p => p.Findings)
                .ThenInclude(f => f.TargetArticle)
            .Include(p => p.Findings)
                .ThenInclude(f => f.ReplacementArticle)
            .Include(p => p.TransportOrders)
            .Include(p => p.StockMovements)
                .ThenInclude(m => m.Article);

        if (asNoTracking)
        {
            query = query.AsNoTracking();
        }

        return await query.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
    }

    private async Task<PicklistDetailDto> BuildDetailDtoAsync(
        Picklist picklist,
        CancellationToken cancellationToken)
    {
        var project = picklist.Project
            ?? await _db.Projects.AsNoTracking().FirstAsync(p => p.Id == picklist.ProjectId, cancellationToken);

        var economy = await _economyCalculator.ComputeForProjectAsync(project.Id, cancellationToken);

        foreach (var tr in picklist.TransportOrders)
        {
            tr.Picklist = picklist;
            tr.Project = project;
        }

        foreach (var mv in picklist.StockMovements)
        {
            mv.Picklist = picklist;
        }

        var orderedItems = picklist.Items
            .OrderBy(i => i.ShelfLocationSnapshot, StringComparer.OrdinalIgnoreCase)
            .ThenBy(i => i.Id)
            .Select(i => i.ToDto(picklist.Status))
            .ToList();

        var orderedFindings = picklist.Findings
            .OrderBy(f => f.ResolutionStatus == FindingResolutionStatus.Öppen ? 0 : 1)
            .ThenBy(f => f.Severity)
            .ThenByDescending(f => f.Id)
            .Select(f => f.ToDto())
            .ToList();

        var orderedTransports = picklist.TransportOrders
            .OrderByDescending(t => t.PlannedDate)
            .Select(t => t.ToDto())
            .ToList();

        var orderedMovements = picklist.StockMovements
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Select(m => m.ToDto())
            .ToList();

        return new PicklistDetailDto(
            picklist.Id,
            picklist.PicklistNumber,
            picklist.ProjectId,
            new PicklistProjectRefDto(
                project.Id,
                project.Code,
                project.Name,
                project.SiteAddress,
                project.EnvironmentType,
                project.KmaStatus,
                project.KmaRequirements,
                project.BudgetSek,
                economy.RemainingBudgetSek),
            picklist.Title,
            picklist.CreatedBy,
            picklist.Status,
            picklist.NeededByDate,
            picklist.Notes,
            Math.Round(picklist.TotalWeightKg, 2),
            Math.Round(picklist.TotalCostSek, 2),
            picklist.AiReviewStatus,
            picklist.LastAiReviewedAt,
            picklist.CreatedAt,
            orderedItems,
            orderedFindings,
            orderedTransports,
            orderedMovements);
    }

    private static void EnsureEditable(Picklist picklist)
    {
        if (picklist.Status is not (PicklistStatus.Utkast or PicklistStatus.AiGranskad))
        {
            throw new BusinessRuleException(
                $"Plocklista {picklist.PicklistNumber} är redan i status '{picklist.Status}'. Artikelrader kan endast ändras i status 'Utkast' eller 'AiGranskad'.");
        }
    }

    private static void EnsureArticleActive(Article article)
    {
        if (!article.IsActive)
        {
            throw new BusinessRuleException(
                $"Artikel {article.Sku} ({article.Name}) är inaktiv och kan inte läggas till på en plocklista.");
        }
    }

    /// <summary>
    /// A manual change to the rows invalidates an earlier review: the list goes back to
    /// 'Utkast' / 'EjGranskad' so that a new review (or a conscious approval without one) reflects
    /// what is actually on the list. Handled findings stay in the history; open ones are replaced
    /// by the next review run.
    /// </summary>
    private static void MarkReviewOutdated(Picklist picklist)
    {
        if (picklist.Status == PicklistStatus.AiGranskad)
        {
            picklist.Status = PicklistStatus.Utkast;
        }

        picklist.AiReviewStatus = AiReviewStatus.EjGranskad;
    }

    private static void RecalculateTotals(Picklist picklist)
    {
        picklist.TotalWeightKg = PicklistQuantities.TotalWeightKg(picklist);
        picklist.TotalCostSek = PicklistQuantities.TotalCostSek(picklist);
    }

    private static void RecalculateAiReviewStatus(Picklist picklist)
    {
        // Never reviewed, or rows were changed after the last review: stays "not reviewed"
        // until the review is run again.
        if (picklist.AiReviewStatus == AiReviewStatus.EjGranskad ||
            (picklist.LastAiReviewedAt is null && picklist.Findings.Count == 0))
        {
            picklist.AiReviewStatus = AiReviewStatus.EjGranskad;
            return;
        }

        var hasOpen = picklist.Findings.Any(f => f.ResolutionStatus == FindingResolutionStatus.Öppen);
        picklist.AiReviewStatus = hasOpen ? AiReviewStatus.AvvikelserHittade : AiReviewStatus.Godkänd;
    }

    public static decimal EstimateRiskSavingsSek(IEnumerable<AiReviewFinding> findings)
    {
        return findings.Sum(f => f.Severity switch
        {
            FindingSeverity.Kritisk => 6500m,
            FindingSeverity.Varning => 2800m,
            _ => 1200m
        });
    }

    private async Task<string> GeneratePicklistNumberAsync(CancellationToken cancellationToken)
    {
        var year = DateTime.UtcNow.Year;
        var prefix = $"PL-{year}-";
        var existingNumbers = await _db.Picklists
            .AsNoTracking()
            .Where(p => p.PicklistNumber.StartsWith(prefix))
            .Select(p => p.PicklistNumber)
            .ToListAsync(cancellationToken);

        var maxSeq = 0;
        foreach (var number in existingNumbers)
        {
            var suffix = number[prefix.Length..];
            if (int.TryParse(suffix, out var parsed) && parsed > maxSeq)
            {
                maxSeq = parsed;
            }
        }

        return $"{prefix}{maxSeq + 1:D3}";
    }
}
