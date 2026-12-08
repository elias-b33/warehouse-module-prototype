using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class Picklist
{
    public int Id { get; set; }
    public string PicklistNumber { get; set; } = string.Empty;
    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    public string Title { get; set; } = string.Empty;
    public string CreatedBy { get; set; } = string.Empty;
    public PicklistStatus Status { get; set; } = PicklistStatus.Utkast;
    public DateTime NeededByDate { get; set; } = DateTime.UtcNow.AddDays(3);
    public string? Notes { get; set; }
    public decimal TotalWeightKg { get; set; }
    public decimal TotalCostSek { get; set; }
    public AiReviewStatus AiReviewStatus { get; set; } = AiReviewStatus.EjGranskad;
    public DateTime? LastAiReviewedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<PicklistItem> Items { get; set; } = new List<PicklistItem>();
    public ICollection<AiReviewFinding> Findings { get; set; } = new List<AiReviewFinding>();
    public ICollection<StockMovement> StockMovements { get; set; } = new List<StockMovement>();
    public ICollection<TransportOrder> TransportOrders { get; set; } = new List<TransportOrder>();
}
