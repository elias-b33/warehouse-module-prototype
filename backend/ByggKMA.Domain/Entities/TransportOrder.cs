using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class TransportOrder
{
    public int Id { get; set; }
    public string TransportNumber { get; set; } = string.Empty;

    public int PicklistId { get; set; }
    public Picklist? Picklist { get; set; }

    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    public string VehicleName { get; set; } = string.Empty;
    public decimal VehicleMaxWeightKg { get; set; }
    public string DriverName { get; set; } = string.Empty;
    public DateTime PlannedDate { get; set; } = DateTime.UtcNow.AddDays(1);
    public string DeliveryAddress { get; set; } = string.Empty;
    public TransportStatus Status { get; set; } = TransportStatus.Planerad;
    public decimal TotalWeightKg { get; set; }
    public string? RecipientSignature { get; set; }
    public DateTime? DeliveredAt { get; set; }
}
