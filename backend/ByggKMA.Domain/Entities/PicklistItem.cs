namespace ByggKMA.Domain.Entities;

public class PicklistItem
{
    public int Id { get; set; }
    public int PicklistId { get; set; }
    public Picklist? Picklist { get; set; }

    public int ArticleId { get; set; }
    public Article? Article { get; set; }

    public decimal RequestedQuantity { get; set; }
    public decimal PickedQuantity { get; set; }
    public decimal ReturnedQuantity { get; set; }
    public decimal UnitPriceSnapshotSek { get; set; }
    public string ShelfLocationSnapshot { get; set; } = string.Empty;
    public string? Notes { get; set; }
}
