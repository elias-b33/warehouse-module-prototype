using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record ArticleDto(
    int Id,
    string Sku,
    string Name,
    string Category,
    string Unit,
    decimal UnitPriceSek,
    decimal WeightKg,
    decimal StockQuantity,
    decimal ReservedQuantity,
    decimal AvailableQuantity,
    decimal MinStockLevel,
    bool IsLowStock,
    string ShelfLocation,
    ArticleEnvironmentClass EnvironmentClass,
    string? DimensionMm,
    EcoCertification EcoCertification,
    bool RequiresSafetyDataSheet,
    string? SafetyDataSheetCode,
    bool RequiresPpe,
    string? RecommendedPpeSku,
    bool IsActive);

public record CreateArticleRequest(
    string Sku,
    string Name,
    string Category,
    string Unit,
    decimal UnitPriceSek,
    decimal WeightKg,
    decimal StockQuantity,
    decimal MinStockLevel,
    string ShelfLocation,
    ArticleEnvironmentClass EnvironmentClass,
    string? DimensionMm,
    EcoCertification EcoCertification,
    bool RequiresSafetyDataSheet,
    string? SafetyDataSheetCode,
    bool RequiresPpe,
    string? RecommendedPpeSku,
    string? PerformedBy);

public record UpdateArticleRequest(
    string Sku,
    string Name,
    string Category,
    string Unit,
    decimal UnitPriceSek,
    decimal WeightKg,
    decimal MinStockLevel,
    string ShelfLocation,
    ArticleEnvironmentClass EnvironmentClass,
    string? DimensionMm,
    EcoCertification EcoCertification,
    bool RequiresSafetyDataSheet,
    string? SafetyDataSheetCode,
    bool RequiresPpe,
    string? RecommendedPpeSku,
    bool IsActive,
    decimal? StockAdjustmentDelta,
    string? PerformedBy,
    string? AdjustmentNote);

public record RestockArticleRequest(
    decimal Quantity,
    decimal? UnitCostSek,
    string PerformedBy,
    string? Note);

public record StockMovementDto(
    int Id,
    int ArticleId,
    string ArticleSku,
    string ArticleName,
    string Unit,
    int? PicklistId,
    string? PicklistNumber,
    StockMovementType MovementType,
    decimal QuantityDelta,
    decimal ReservedDelta,
    decimal ResultingStock,
    decimal UnitCostSek,
    string PerformedBy,
    string? Note,
    DateTime CreatedAt);

public record RestockResponseDto(
    ArticleDto Article,
    StockMovementDto Movement);
