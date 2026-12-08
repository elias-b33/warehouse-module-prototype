using ByggKMA.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Interfaces;

public interface IByggKmaDbContext
{
    DbSet<Project> Projects { get; }
    DbSet<KmaCheckItem> KmaCheckItems { get; }
    DbSet<Article> Articles { get; }
    DbSet<AccessoryRule> AccessoryRules { get; }
    DbSet<Picklist> Picklists { get; }
    DbSet<PicklistItem> PicklistItems { get; }
    DbSet<AiReviewFinding> AiReviewFindings { get; }
    DbSet<StockMovement> StockMovements { get; }
    DbSet<TransportOrder> TransportOrders { get; }
    DbSet<IntegrationSyncLog> IntegrationSyncLogs { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
