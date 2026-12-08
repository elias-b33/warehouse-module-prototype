using ByggKMA.Application.DTOs;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.Services;

internal static class DtoMapper
{
    public static ArticleDto ToDto(this Article article) =>
        new(
            article.Id,
            article.Sku,
            article.Name,
            article.Category,
            article.Unit,
            article.UnitPriceSek,
            article.WeightKg,
            article.StockQuantity,
            article.ReservedQuantity,
            article.AvailableQuantity,
            article.MinStockLevel,
            article.IsLowStock,
            article.ShelfLocation,
            article.EnvironmentClass,
            article.DimensionMm,
            article.EcoCertification,
            article.RequiresSafetyDataSheet,
            article.SafetyDataSheetCode,
            article.RequiresPpe,
            article.RecommendedPpeSku,
            article.IsActive);

    public static KmaCheckItemDto ToDto(this KmaCheckItem check) =>
        new(
            check.Id,
            check.ProjectId,
            check.Category,
            check.Title,
            check.Status,
            check.Responsible,
            check.UpdatedAt,
            check.LinkedSafetyDoc);

    public static AccessoryRuleDto ToDto(this AccessoryRule rule) =>
        new(
            rule.Id,
            rule.SourceArticleId,
            rule.SourceArticle?.Sku ?? string.Empty,
            rule.SourceArticle?.Name ?? string.Empty,
            rule.RequiredArticleId,
            rule.RequiredArticle?.Sku ?? string.Empty,
            rule.RequiredArticle?.Name ?? string.Empty,
            rule.RuleType,
            rule.QuantityRatio,
            rule.MinQuantity,
            rule.Description,
            rule.IsActive);

    public static StockMovementDto ToDto(this StockMovement movement) =>
        new(
            movement.Id,
            movement.ArticleId,
            movement.Article?.Sku ?? string.Empty,
            movement.Article?.Name ?? string.Empty,
            movement.Article?.Unit ?? "st",
            movement.PicklistId,
            movement.Picklist?.PicklistNumber,
            movement.MovementType,
            movement.QuantityDelta,
            movement.ReservedDelta,
            movement.ResultingStock,
            movement.UnitCostSek,
            movement.PerformedBy,
            movement.Note,
            movement.CreatedAt);

    public static PicklistSummaryDto ToSummaryDto(this Picklist picklist)
    {
        var openFindings = picklist.Findings.Where(f => f.ResolutionStatus == Domain.Enums.FindingResolutionStatus.Öppen).ToList();
        return new PicklistSummaryDto(
            picklist.Id,
            picklist.PicklistNumber,
            picklist.ProjectId,
            picklist.Project?.Code ?? string.Empty,
            picklist.Project?.Name ?? string.Empty,
            picklist.Title,
            picklist.CreatedBy,
            picklist.Status,
            picklist.NeededByDate,
            Math.Round(picklist.TotalWeightKg, 2),
            Math.Round(picklist.TotalCostSek, 2),
            picklist.AiReviewStatus,
            picklist.Items.Count,
            openFindings.Count,
            openFindings.Count(f => f.Severity == Domain.Enums.FindingSeverity.Kritisk),
            picklist.LastAiReviewedAt,
            picklist.CreatedAt);
    }

    /// <param name="picklistStatus">
    /// The list's status: from packing onwards, line weight and cost follow the picked quantity.
    /// </param>
    public static PicklistItemDto ToDto(this PicklistItem item, PicklistStatus picklistStatus)
    {
        var article = item.Article;
        var unitWeight = article?.WeightKg ?? 0m;
        var quantity = PicklistQuantities.Effective(item, picklistStatus);
        var lineWeight = Math.Round(quantity * unitWeight, 2);
        var lineCost = Math.Round(quantity * item.UnitPriceSnapshotSek, 2);

        return new PicklistItemDto(
            item.Id,
            item.PicklistId,
            item.ArticleId,
            article?.Sku ?? string.Empty,
            article?.Name ?? string.Empty,
            article?.Category ?? string.Empty,
            article?.Unit ?? "st",
            item.RequestedQuantity,
            item.PickedQuantity,
            item.ReturnedQuantity,
            item.UnitPriceSnapshotSek,
            unitWeight,
            lineWeight,
            lineCost,
            item.ShelfLocationSnapshot,
            article?.StockQuantity ?? 0m,
            article?.ReservedQuantity ?? 0m,
            article?.AvailableQuantity ?? 0m,
            article?.EnvironmentClass ?? Domain.Enums.ArticleEnvironmentClass.Alla,
            article?.DimensionMm,
            article?.EcoCertification ?? Domain.Enums.EcoCertification.EjKrav,
            article?.RequiresSafetyDataSheet ?? false,
            article?.SafetyDataSheetCode,
            article?.RequiresPpe ?? false,
            article?.RecommendedPpeSku,
            item.Notes);
    }

    public static AiReviewFindingDto ToDto(this AiReviewFinding finding) =>
        new(
            finding.Id,
            finding.PicklistId,
            finding.ReviewRunId,
            finding.Severity,
            finding.Category,
            finding.Source,
            finding.Title,
            finding.Explanation,
            finding.SuggestedActionType,
            finding.TargetArticleId,
            finding.TargetArticle?.Sku,
            finding.TargetArticle?.Name,
            finding.ReplacementArticleId,
            finding.ReplacementArticle?.Sku,
            finding.ReplacementArticle?.Name,
            finding.SuggestedQuantity,
            finding.Confidence,
            finding.ResolutionStatus,
            finding.ResolutionNote,
            finding.ResolvedBy,
            finding.ResolvedAt);

    public static TransportOrderDto ToDto(this TransportOrder order)
    {
        var utilization = order.VehicleMaxWeightKg > 0
            ? Math.Round((order.TotalWeightKg / order.VehicleMaxWeightKg) * 100m, 1)
            : 0m;

        return new TransportOrderDto(
            order.Id,
            order.TransportNumber,
            order.PicklistId,
            order.Picklist?.PicklistNumber ?? string.Empty,
            order.Picklist?.Title ?? string.Empty,
            order.ProjectId,
            order.Project?.Code ?? string.Empty,
            order.Project?.Name ?? string.Empty,
            order.VehicleName,
            order.VehicleMaxWeightKg,
            order.DriverName,
            order.PlannedDate,
            order.DeliveryAddress,
            order.Status,
            Math.Round(order.TotalWeightKg, 2),
            utilization,
            order.TotalWeightKg > order.VehicleMaxWeightKg,
            order.RecipientSignature,
            order.DeliveredAt);
    }

    public static IntegrationSyncLogDto ToDto(this IntegrationSyncLog log) =>
        new(
            log.Id,
            log.SystemName,
            log.EventType,
            log.ReferenceId,
            log.Status,
            log.Attempts,
            log.PayloadJson,
            log.ResponseMessage,
            log.CreatedAt,
            log.LastAttemptAt);
}
