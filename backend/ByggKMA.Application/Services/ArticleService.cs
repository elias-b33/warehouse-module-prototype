using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class ArticleService : IArticleService
{
    private readonly IByggKmaDbContext _db;

    public ArticleService(IByggKmaDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<ArticleDto>> GetArticlesAsync(
        string? search,
        string? category,
        ArticleEnvironmentClass? environmentClass,
        bool? lowStockOnly,
        bool? includeInactive,
        CancellationToken cancellationToken = default)
    {
        var query = _db.Articles.AsNoTracking();

        if (includeInactive != true)
        {
            query = query.Where(a => a.IsActive);
        }

        if (!string.IsNullOrWhiteSpace(category))
        {
            var cat = category.Trim();
            query = query.Where(a => a.Category == cat);
        }

        if (environmentClass.HasValue)
        {
            query = query.Where(a => a.EnvironmentClass == environmentClass.Value);
        }

        var articles = await query
            .OrderBy(a => a.Category)
            .ThenBy(a => a.Sku)
            .ToListAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            articles = articles
                .Where(a =>
                    a.Sku.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    a.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    a.Category.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    a.ShelfLocation.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    (a.DimensionMm?.Contains(term, StringComparison.OrdinalIgnoreCase) ?? false))
                .ToList();
        }

        if (lowStockOnly == true)
        {
            articles = articles.Where(a => a.IsLowStock).ToList();
        }

        return articles.Select(a => a.ToDto()).ToList();
    }

    public async Task<ArticleDto> CreateArticleAsync(
        CreateArticleRequest request,
        CancellationToken cancellationToken = default)
    {
        ValidateArticleFields(
            request.Sku,
            request.Name,
            request.Category,
            request.Unit,
            request.UnitPriceSek,
            request.WeightKg,
            request.MinStockLevel,
            request.ShelfLocation);

        if (request.StockQuantity < 0m)
        {
            throw new BusinessRuleException("Ingående lagersaldo kan inte vara negativt.");
        }

        var normalizedSku = request.Sku.Trim().ToUpperInvariant();
        var exists = await _db.Articles
            .AsNoTracking()
            .AnyAsync(a => a.Sku.ToUpper() == normalizedSku, cancellationToken);

        if (exists)
        {
            throw new ConflictException($"En artikel med SKU '{normalizedSku}' finns redan i lagret.");
        }

        var article = new Article
        {
            Sku = normalizedSku,
            Name = request.Name.Trim(),
            Category = request.Category.Trim(),
            Unit = request.Unit.Trim(),
            UnitPriceSek = request.UnitPriceSek,
            WeightKg = request.WeightKg,
            StockQuantity = request.StockQuantity,
            ReservedQuantity = 0m,
            MinStockLevel = request.MinStockLevel,
            ShelfLocation = request.ShelfLocation.Trim().ToUpperInvariant(),
            EnvironmentClass = request.EnvironmentClass,
            DimensionMm = string.IsNullOrWhiteSpace(request.DimensionMm) ? null : request.DimensionMm.Trim(),
            EcoCertification = request.EcoCertification,
            RequiresSafetyDataSheet = request.RequiresSafetyDataSheet,
            SafetyDataSheetCode = string.IsNullOrWhiteSpace(request.SafetyDataSheetCode) ? null : request.SafetyDataSheetCode.Trim(),
            RequiresPpe = request.RequiresPpe,
            RecommendedPpeSku = string.IsNullOrWhiteSpace(request.RecommendedPpeSku) ? null : request.RecommendedPpeSku.Trim().ToUpperInvariant(),
            IsActive = true
        };

        _db.Articles.Add(article);
        await _db.SaveChangesAsync(cancellationToken);

        if (article.StockQuantity > 0m)
        {
            _db.StockMovements.Add(new StockMovement
            {
                ArticleId = article.Id,
                MovementType = StockMovementType.Inleverans,
                QuantityDelta = article.StockQuantity,
                ResultingStock = article.StockQuantity,
                UnitCostSek = article.UnitPriceSek,
                PerformedBy = string.IsNullOrWhiteSpace(request.PerformedBy) ? "Lagerchef" : request.PerformedBy.Trim(),
                Note = $"Ingående saldo vid skapande av artikel {article.Sku}",
                CreatedAt = DateTime.UtcNow
            });
            await _db.SaveChangesAsync(cancellationToken);
        }

        return article.ToDto();
    }

    public async Task<ArticleDto> UpdateArticleAsync(
        int id,
        UpdateArticleRequest request,
        CancellationToken cancellationToken = default)
    {
        var article = await _db.Articles
            .FirstOrDefaultAsync(a => a.Id == id, cancellationToken)
            ?? throw new NotFoundException($"Artikel med ID {id} hittades inte.");

        ValidateArticleFields(
            request.Sku,
            request.Name,
            request.Category,
            request.Unit,
            request.UnitPriceSek,
            request.WeightKg,
            request.MinStockLevel,
            request.ShelfLocation);

        var normalizedSku = request.Sku.Trim().ToUpperInvariant();
        var duplicateSku = await _db.Articles
            .AsNoTracking()
            .AnyAsync(a => a.Id != id && a.Sku.ToUpper() == normalizedSku, cancellationToken);

        if (duplicateSku)
        {
            throw new ConflictException($"En annan artikel har redan SKU '{normalizedSku}'.");
        }

        if (article.IsActive && !request.IsActive && article.ReservedQuantity > 0m)
        {
            throw new BusinessRuleException(
                $"Artikeln kan inte inaktiveras eftersom {article.ReservedQuantity:0.##} {article.Unit} är reserverat på godkända plocklistor. Leverera eller ta bort raderna först.");
        }

        article.Sku = normalizedSku;
        article.Name = request.Name.Trim();
        article.Category = request.Category.Trim();
        article.Unit = request.Unit.Trim();
        article.UnitPriceSek = request.UnitPriceSek;
        article.WeightKg = request.WeightKg;
        article.MinStockLevel = request.MinStockLevel;
        article.ShelfLocation = request.ShelfLocation.Trim().ToUpperInvariant();
        article.EnvironmentClass = request.EnvironmentClass;
        article.DimensionMm = string.IsNullOrWhiteSpace(request.DimensionMm) ? null : request.DimensionMm.Trim();
        article.EcoCertification = request.EcoCertification;
        article.RequiresSafetyDataSheet = request.RequiresSafetyDataSheet;
        article.SafetyDataSheetCode = string.IsNullOrWhiteSpace(request.SafetyDataSheetCode) ? null : request.SafetyDataSheetCode.Trim();
        article.RequiresPpe = request.RequiresPpe;
        article.RecommendedPpeSku = string.IsNullOrWhiteSpace(request.RecommendedPpeSku) ? null : request.RecommendedPpeSku.Trim().ToUpperInvariant();
        article.IsActive = request.IsActive;

        if (request.StockAdjustmentDelta.HasValue && request.StockAdjustmentDelta.Value != 0m)
        {
            var newStock = article.StockQuantity + request.StockAdjustmentDelta.Value;
            if (newStock < article.ReservedQuantity)
            {
                throw new BusinessRuleException(
                    $"Lagerjustering kan inte sänka saldot ({newStock:0.##}) under reserverad kvantitet ({article.ReservedQuantity:0.##}).");
            }

            article.StockQuantity = newStock;
            _db.StockMovements.Add(new StockMovement
            {
                ArticleId = article.Id,
                MovementType = StockMovementType.Justering,
                QuantityDelta = request.StockAdjustmentDelta.Value,
                ResultingStock = article.StockQuantity,
                UnitCostSek = article.UnitPriceSek,
                PerformedBy = string.IsNullOrWhiteSpace(request.PerformedBy) ? "Lagerchef" : request.PerformedBy.Trim(),
                Note = string.IsNullOrWhiteSpace(request.AdjustmentNote)
                    ? "Manuell inventeringsjustering"
                    : request.AdjustmentNote.Trim(),
                CreatedAt = DateTime.UtcNow
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
        return article.ToDto();
    }

    public async Task<RestockResponseDto> RestockArticleAsync(
        int id,
        RestockArticleRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request.Quantity <= 0m)
        {
            throw new BusinessRuleException("Inleveranskvantitet måste vara större än 0.");
        }

        if (request.UnitCostSek.HasValue && request.UnitCostSek.Value < 0m)
        {
            throw new BusinessRuleException("Inköpspris kan inte vara negativt.");
        }

        var article = await _db.Articles
            .FirstOrDefaultAsync(a => a.Id == id, cancellationToken)
            ?? throw new NotFoundException($"Artikel med ID {id} hittades inte.");

        if (!article.IsActive)
        {
            throw new BusinessRuleException(
                $"Artikel {article.Sku} är inaktiv. Aktivera artikeln innan du registrerar inleverans.");
        }

        article.StockQuantity += request.Quantity;

        var movement = new StockMovement
        {
            ArticleId = article.Id,
            Article = article,
            MovementType = StockMovementType.Inleverans,
            QuantityDelta = request.Quantity,
            ResultingStock = article.StockQuantity,
            UnitCostSek = request.UnitCostSek ?? article.UnitPriceSek,
            PerformedBy = string.IsNullOrWhiteSpace(request.PerformedBy) ? "Lagerpersonal" : request.PerformedBy.Trim(),
            Note = string.IsNullOrWhiteSpace(request.Note)
                ? $"Inleverans +{request.Quantity:0.##} {article.Unit}"
                : request.Note.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _db.StockMovements.Add(movement);
        await _db.SaveChangesAsync(cancellationToken);

        return new RestockResponseDto(article.ToDto(), movement.ToDto());
    }

    public async Task<IReadOnlyList<StockMovementDto>> GetMovementsAsync(
        int? articleId,
        int? picklistId,
        StockMovementType? movementType,
        int take = 50,
        CancellationToken cancellationToken = default)
    {
        var safeTake = Math.Clamp(take, 1, 500);
        var query = _db.StockMovements
            .AsNoTracking()
            .Include(m => m.Article)
            .Include(m => m.Picklist)
            .AsQueryable();

        if (articleId.HasValue)
        {
            query = query.Where(m => m.ArticleId == articleId.Value);
        }

        if (picklistId.HasValue)
        {
            query = query.Where(m => m.PicklistId == picklistId.Value);
        }

        if (movementType.HasValue)
        {
            query = query.Where(m => m.MovementType == movementType.Value);
        }

        var movements = await query
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Take(safeTake)
            .ToListAsync(cancellationToken);

        return movements.Select(m => m.ToDto()).ToList();
    }

    private static void ValidateArticleFields(
        string sku,
        string name,
        string category,
        string unit,
        decimal unitPriceSek,
        decimal weightKg,
        decimal minStockLevel,
        string shelfLocation)
    {
        if (string.IsNullOrWhiteSpace(sku))
            throw new BusinessRuleException("SKU är obligatoriskt.");
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleException("Artikelnamn är obligatoriskt.");
        if (string.IsNullOrWhiteSpace(category))
            throw new BusinessRuleException("Kategori är obligatorisk.");
        if (string.IsNullOrWhiteSpace(unit))
            throw new BusinessRuleException("Enhet är obligatorisk.");
        if (string.IsNullOrWhiteSpace(shelfLocation))
            throw new BusinessRuleException("Hyllplats är obligatorisk.");
        if (unitPriceSek < 0m)
            throw new BusinessRuleException("A-pris (SEK) kan inte vara negativt.");
        if (weightKg < 0m)
            throw new BusinessRuleException("Vikt (kg) kan inte vara negativ.");
        if (minStockLevel < 0m)
            throw new BusinessRuleException("Miniminivå kan inte vara negativ.");
    }
}
