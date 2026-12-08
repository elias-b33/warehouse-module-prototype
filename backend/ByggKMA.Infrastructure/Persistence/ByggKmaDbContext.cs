using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Infrastructure.Persistence;

public class ByggKmaDbContext : DbContext, IByggKmaDbContext
{
    public ByggKmaDbContext(DbContextOptions<ByggKmaDbContext> options)
        : base(options)
    {
    }

    public DbSet<Project> Projects => Set<Project>();
    public DbSet<KmaCheckItem> KmaCheckItems => Set<KmaCheckItem>();
    public DbSet<Article> Articles => Set<Article>();
    public DbSet<AccessoryRule> AccessoryRules => Set<AccessoryRule>();
    public DbSet<Picklist> Picklists => Set<Picklist>();
    public DbSet<PicklistItem> PicklistItems => Set<PicklistItem>();
    public DbSet<AiReviewFinding> AiReviewFindings => Set<AiReviewFinding>();
    public DbSet<StockMovement> StockMovements => Set<StockMovement>();
    public DbSet<TransportOrder> TransportOrders => Set<TransportOrder>();
    public DbSet<IntegrationSyncLog> IntegrationSyncLogs => Set<IntegrationSyncLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Project>(entity =>
        {
            entity.HasKey(p => p.Id);
            entity.HasIndex(p => p.Code).IsUnique();
            entity.Property(p => p.Code).HasMaxLength(40).IsRequired();
            entity.Property(p => p.Name).HasMaxLength(200).IsRequired();
            entity.Property(p => p.Customer).HasMaxLength(200).IsRequired();
            entity.Property(p => p.SiteAddress).HasMaxLength(250).IsRequired();
            entity.Property(p => p.KmaRequirements).HasMaxLength(1000);
            entity.Property(p => p.BudgetSek).HasPrecision(18, 2);
            entity.Property(p => p.EnvironmentType).HasConversion<string>().HasMaxLength(40);
            entity.Property(p => p.KmaStatus).HasConversion<string>().HasMaxLength(40);
            entity.Property(p => p.Status).HasConversion<string>().HasMaxLength(40);
        });

        modelBuilder.Entity<KmaCheckItem>(entity =>
        {
            entity.HasKey(k => k.Id);
            entity.Property(k => k.Category).HasConversion<string>().HasMaxLength(40);
            entity.Property(k => k.Status).HasConversion<string>().HasMaxLength(40);
            entity.Property(k => k.Title).HasMaxLength(300).IsRequired();
            entity.Property(k => k.Responsible).HasMaxLength(150).IsRequired();
            entity.Property(k => k.LinkedSafetyDoc).HasMaxLength(200);

            entity.HasOne(k => k.Project)
                .WithMany(p => p.KmaChecks)
                .HasForeignKey(k => k.ProjectId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Article>(entity =>
        {
            entity.HasKey(a => a.Id);
            entity.HasIndex(a => a.Sku).IsUnique();
            entity.Property(a => a.Sku).HasMaxLength(60).IsRequired();
            entity.Property(a => a.Name).HasMaxLength(200).IsRequired();
            entity.Property(a => a.Category).HasMaxLength(100).IsRequired();
            entity.Property(a => a.Unit).HasMaxLength(30).IsRequired();
            entity.Property(a => a.ShelfLocation).HasMaxLength(40).IsRequired();
            entity.Property(a => a.DimensionMm).HasMaxLength(40);
            entity.Property(a => a.SafetyDataSheetCode).HasMaxLength(80);
            entity.Property(a => a.RecommendedPpeSku).HasMaxLength(60);

            entity.Property(a => a.UnitPriceSek).HasPrecision(18, 2);
            entity.Property(a => a.WeightKg).HasPrecision(18, 3);
            entity.Property(a => a.StockQuantity).HasPrecision(18, 2);
            entity.Property(a => a.ReservedQuantity).HasPrecision(18, 2);
            entity.Property(a => a.MinStockLevel).HasPrecision(18, 2);

            entity.Property(a => a.EnvironmentClass).HasConversion<string>().HasMaxLength(30);
            entity.Property(a => a.EcoCertification).HasConversion<string>().HasMaxLength(40);

            entity.Ignore(a => a.AvailableQuantity);
            entity.Ignore(a => a.IsLowStock);
        });

        modelBuilder.Entity<AccessoryRule>(entity =>
        {
            entity.HasKey(r => r.Id);
            entity.Property(r => r.RuleType).HasConversion<string>().HasMaxLength(50);
            entity.Property(r => r.QuantityRatio).HasPrecision(18, 4);
            entity.Property(r => r.MinQuantity).HasPrecision(18, 2);
            entity.Property(r => r.Description).HasMaxLength(500);

            entity.HasOne(r => r.SourceArticle)
                .WithMany()
                .HasForeignKey(r => r.SourceArticleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.RequiredArticle)
                .WithMany()
                .HasForeignKey(r => r.RequiredArticleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Picklist>(entity =>
        {
            entity.HasKey(p => p.Id);
            entity.HasIndex(p => p.PicklistNumber).IsUnique();
            entity.Property(p => p.PicklistNumber).HasMaxLength(40).IsRequired();
            entity.Property(p => p.Title).HasMaxLength(200).IsRequired();
            entity.Property(p => p.CreatedBy).HasMaxLength(150).IsRequired();
            entity.Property(p => p.Notes).HasMaxLength(1000);
            entity.Property(p => p.Status).HasConversion<string>().HasMaxLength(40);
            entity.Property(p => p.AiReviewStatus).HasConversion<string>().HasMaxLength(40);
            entity.Property(p => p.TotalWeightKg).HasPrecision(18, 2);
            entity.Property(p => p.TotalCostSek).HasPrecision(18, 2);

            entity.HasOne(p => p.Project)
                .WithMany(pr => pr.Picklists)
                .HasForeignKey(p => p.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PicklistItem>(entity =>
        {
            entity.HasKey(i => i.Id);
            entity.Property(i => i.RequestedQuantity).HasPrecision(18, 2);
            entity.Property(i => i.PickedQuantity).HasPrecision(18, 2);
            entity.Property(i => i.ReturnedQuantity).HasPrecision(18, 2);
            entity.Property(i => i.UnitPriceSnapshotSek).HasPrecision(18, 2);
            entity.Property(i => i.ShelfLocationSnapshot).HasMaxLength(40);
            entity.Property(i => i.Notes).HasMaxLength(500);

            entity.HasOne(i => i.Picklist)
                .WithMany(p => p.Items)
                .HasForeignKey(i => i.PicklistId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(i => i.Article)
                .WithMany()
                .HasForeignKey(i => i.ArticleId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<AiReviewFinding>(entity =>
        {
            entity.HasKey(f => f.Id);
            entity.Property(f => f.ReviewRunId).HasMaxLength(80).IsRequired();
            entity.Property(f => f.Severity).HasConversion<string>().HasMaxLength(30);
            entity.Property(f => f.Category).HasConversion<string>().HasMaxLength(50);
            entity.Property(f => f.Source).HasConversion<string>().HasMaxLength(30);
            entity.Property(f => f.SuggestedActionType).HasConversion<string>().HasMaxLength(40);
            entity.Property(f => f.ResolutionStatus).HasConversion<string>().HasMaxLength(30);
            entity.Property(f => f.Title).HasMaxLength(250).IsRequired();
            entity.Property(f => f.Explanation).HasMaxLength(1500).IsRequired();
            entity.Property(f => f.SuggestedQuantity).HasPrecision(18, 2);
            entity.Property(f => f.Confidence).HasPrecision(5, 4);
            entity.Property(f => f.ResolutionNote).HasMaxLength(1000);
            entity.Property(f => f.ResolvedBy).HasMaxLength(150);

            entity.HasOne(f => f.Picklist)
                .WithMany(p => p.Findings)
                .HasForeignKey(f => f.PicklistId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(f => f.TargetArticle)
                .WithMany()
                .HasForeignKey(f => f.TargetArticleId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(f => f.ReplacementArticle)
                .WithMany()
                .HasForeignKey(f => f.ReplacementArticleId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<StockMovement>(entity =>
        {
            entity.HasKey(m => m.Id);
            entity.Property(m => m.MovementType).HasConversion<string>().HasMaxLength(30);
            entity.Property(m => m.QuantityDelta).HasPrecision(18, 2);
            entity.Property(m => m.ReservedDelta).HasPrecision(18, 2);
            entity.Property(m => m.ResultingStock).HasPrecision(18, 2);
            entity.Property(m => m.UnitCostSek).HasPrecision(18, 2);
            entity.Property(m => m.PerformedBy).HasMaxLength(150).IsRequired();
            entity.Property(m => m.Note).HasMaxLength(500);

            entity.HasOne(m => m.Article)
                .WithMany()
                .HasForeignKey(m => m.ArticleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(m => m.Picklist)
                .WithMany(p => p.StockMovements)
                .HasForeignKey(m => m.PicklistId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<TransportOrder>(entity =>
        {
            entity.HasKey(t => t.Id);
            entity.HasIndex(t => t.TransportNumber).IsUnique();
            entity.Property(t => t.TransportNumber).HasMaxLength(40).IsRequired();
            entity.Property(t => t.VehicleName).HasMaxLength(150).IsRequired();
            entity.Property(t => t.DriverName).HasMaxLength(150).IsRequired();
            entity.Property(t => t.DeliveryAddress).HasMaxLength(250).IsRequired();
            entity.Property(t => t.Status).HasConversion<string>().HasMaxLength(40);
            entity.Property(t => t.VehicleMaxWeightKg).HasPrecision(18, 2);
            entity.Property(t => t.TotalWeightKg).HasPrecision(18, 2);
            entity.Property(t => t.RecipientSignature).HasMaxLength(200);

            entity.HasOne(t => t.Picklist)
                .WithMany(p => p.TransportOrders)
                .HasForeignKey(t => t.PicklistId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(t => t.Project)
                .WithMany(p => p.TransportOrders)
                .HasForeignKey(t => t.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<IntegrationSyncLog>(entity =>
        {
            entity.HasKey(l => l.Id);
            entity.Property(l => l.SystemName).HasConversion<string>().HasMaxLength(50);
            entity.Property(l => l.Status).HasConversion<string>().HasMaxLength(30);
            entity.Property(l => l.EventType).HasMaxLength(100).IsRequired();
            entity.Property(l => l.ReferenceId).HasMaxLength(80).IsRequired();
            entity.Property(l => l.PayloadJson).IsRequired();
            entity.Property(l => l.ResponseMessage).HasMaxLength(1000);
        });
    }
}
