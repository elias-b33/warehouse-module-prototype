using ByggKMA.Domain.Enums;

namespace ByggKMA.Domain.Entities;

public class IntegrationSyncLog
{
    public int Id { get; set; }
    public IntegrationSystemName SystemName { get; set; }
    public string EventType { get; set; } = string.Empty;
    public string ReferenceId { get; set; } = string.Empty;
    public IntegrationSyncStatus Status { get; set; } = IntegrationSyncStatus.Köad;
    public int Attempts { get; set; }
    public string PayloadJson { get; set; } = "{}";
    public string? ResponseMessage { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastAttemptAt { get; set; }
}
