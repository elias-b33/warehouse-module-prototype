using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class StockMovement
{
    public int Id { get; set; }
    public int ArticleId { get; set; }
    public Article? Article { get; set; }

    public int? PicklistId { get; set; }
    public Picklist? Picklist { get; set; }

    public StockMovementType MovementType { get; set; }

    /// <summary>Change in physical stock (StockQuantity). Zero for reservations, which move nothing.</summary>
    public decimal QuantityDelta { get; set; }

    /// <summary>
    /// Change in reserved quantity (ReservedQuantity): positive when a picklist is approved,
    /// negative when the reservation is released at dispatch.
    /// </summary>
    public decimal ReservedDelta { get; set; }

    public decimal ResultingStock { get; set; }
    public decimal UnitCostSek { get; set; }
    public string PerformedBy { get; set; } = string.Empty;
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
