using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class Project
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Customer { get; set; } = string.Empty;
    public string SiteAddress { get; set; } = string.Empty;
    public EnvironmentType EnvironmentType { get; set; } = EnvironmentType.Blandat;
    public KmaStatus KmaStatus { get; set; } = KmaStatus.Pågår;
    public string KmaRequirements { get; set; } = string.Empty;
    public decimal BudgetSek { get; set; }
    public ProjectStatus Status { get; set; } = ProjectStatus.Aktiv;

    public ICollection<KmaCheckItem> KmaChecks { get; set; } = new List<KmaCheckItem>();
    public ICollection<Picklist> Picklists { get; set; } = new List<Picklist>();
    public ICollection<TransportOrder> TransportOrders { get; set; } = new List<TransportOrder>();
}
