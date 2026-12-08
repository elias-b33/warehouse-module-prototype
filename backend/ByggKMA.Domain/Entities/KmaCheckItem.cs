using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class KmaCheckItem
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    public KmaCategory Category { get; set; }
    public string Title { get; set; } = string.Empty;
    public KmaCheckStatus Status { get; set; } = KmaCheckStatus.Pågår;
    public string Responsible { get; set; } = string.Empty;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public string? LinkedSafetyDoc { get; set; }
}
