using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class Article
{
    public int Id { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Unit { get; set; } = "st";
    public decimal UnitPriceSek { get; set; }
    public decimal WeightKg { get; set; }
    public decimal StockQuantity { get; set; }
    public decimal ReservedQuantity { get; set; }
    public decimal MinStockLevel { get; set; }
    public string ShelfLocation { get; set; } = string.Empty;
    public ArticleEnvironmentClass EnvironmentClass { get; set; } = ArticleEnvironmentClass.Alla;
    public string? DimensionMm { get; set; }
    public EcoCertification EcoCertification { get; set; } = EcoCertification.EjKrav;
    public bool RequiresSafetyDataSheet { get; set; }
    public string? SafetyDataSheetCode { get; set; }
    public bool RequiresPpe { get; set; }
    public string? RecommendedPpeSku { get; set; }
    public bool IsActive { get; set; } = true;

    public decimal AvailableQuantity => StockQuantity - ReservedQuantity;
    public bool IsLowStock => AvailableQuantity <= MinStockLevel;
}
