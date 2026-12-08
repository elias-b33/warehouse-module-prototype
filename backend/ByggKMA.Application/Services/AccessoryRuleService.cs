using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class AccessoryRuleService : IAccessoryRuleService
{
    private readonly IByggKmaDbContext _db;

    public AccessoryRuleService(IByggKmaDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<AccessoryRuleDto>> GetRulesAsync(
        int? sourceArticleId,
        bool? activeOnly,
        CancellationToken cancellationToken = default)
    {
        var query = _db.AccessoryRules
            .AsNoTracking()
            .Include(r => r.SourceArticle)
            .Include(r => r.RequiredArticle)
            .AsQueryable();

        if (sourceArticleId.HasValue)
        {
            query = query.Where(r => r.SourceArticleId == sourceArticleId.Value);
        }

        if (activeOnly == true)
        {
            query = query.Where(r => r.IsActive);
        }

        var rules = await query
            .OrderBy(r => r.SourceArticle!.Sku)
            .ThenBy(r => r.RuleType)
            .ThenBy(r => r.Id)
            .ToListAsync(cancellationToken);

        return rules.Select(r => r.ToDto()).ToList();
    }

    public async Task<AccessoryRuleDto> CreateRuleAsync(
        CreateAccessoryRuleRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request.SourceArticleId == request.RequiredArticleId)
        {
            throw new BusinessRuleException("Källartikel och tillbehörsartikel kan inte vara samma artikel.");
        }

        if (request.QuantityRatio < 0m || request.MinQuantity < 0m)
        {
            throw new BusinessRuleException("Kvot och minsta kvantitet måste vara 0 eller större.");
        }

        if (request.QuantityRatio == 0m && request.MinQuantity == 0m
            && request.RuleType != AccessoryRuleType.Inkompatibel)
        {
            throw new BusinessRuleException("Ange antingen en kvot eller ett minsta antal större än 0 — annars föreslår regeln aldrig något.");
        }

        var duplicate = await _db.AccessoryRules
            .AsNoTracking()
            .AnyAsync(r => r.IsActive &&
                           r.SourceArticleId == request.SourceArticleId &&
                           r.RequiredArticleId == request.RequiredArticleId &&
                           r.RuleType == request.RuleType,
                cancellationToken);

        if (duplicate)
        {
            throw new ConflictException("Det finns redan en aktiv regel av samma typ för dessa två artiklar. Ta bort den gamla regeln först om du vill ändra den.");
        }

        var sourceArticle = await _db.Articles
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == request.SourceArticleId, cancellationToken)
            ?? throw new NotFoundException($"Källartikel med ID {request.SourceArticleId} hittades inte.");

        var requiredArticle = await _db.Articles
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == request.RequiredArticleId, cancellationToken)
            ?? throw new NotFoundException($"Tillbehörsartikel med ID {request.RequiredArticleId} hittades inte.");

        var rule = new AccessoryRule
        {
            SourceArticleId = request.SourceArticleId,
            RequiredArticleId = request.RequiredArticleId,
            RuleType = request.RuleType,
            QuantityRatio = request.QuantityRatio,
            MinQuantity = request.MinQuantity,
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? $"{sourceArticle.Name} → {requiredArticle.Name}"
                : request.Description.Trim(),
            IsActive = request.IsActive ?? true
        };

        _db.AccessoryRules.Add(rule);
        await _db.SaveChangesAsync(cancellationToken);

        rule.SourceArticle = sourceArticle;
        rule.RequiredArticle = requiredArticle;
        return rule.ToDto();
    }

    public async Task DeleteRuleAsync(int id, CancellationToken cancellationToken = default)
    {
        var rule = await _db.AccessoryRules
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException($"Tillbehörsregel med ID {id} hittades inte.");

        _db.AccessoryRules.Remove(rule);
        await _db.SaveChangesAsync(cancellationToken);
    }
}
