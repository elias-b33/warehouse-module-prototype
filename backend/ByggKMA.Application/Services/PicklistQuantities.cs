using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.Services;

/// <summary>
/// Which quantity of a picklist row counts for weight and cost.
/// Until the list is packed, that is what was ordered (RequestedQuantity). From packing
/// onwards it is what was actually picked: a list packed with 15 of 30 studs ships,
/// weighs and costs 15, and a row where nothing was picked costs nothing.
/// </summary>
public static class PicklistQuantities
{
    public static bool UsesPickedQuantity(PicklistStatus status) =>
        status is PicklistStatus.Packad or PicklistStatus.Skickad or PicklistStatus.Levererad;

    public static decimal Effective(PicklistItem item, PicklistStatus status) =>
        UsesPickedQuantity(status) ? item.PickedQuantity : item.RequestedQuantity;

    public static decimal TotalWeightKg(Picklist picklist) =>
        Math.Round(
            picklist.Items.Sum(i => Effective(i, picklist.Status) * (i.Article?.WeightKg ?? 0m)),
            2);

    public static decimal TotalCostSek(Picklist picklist) =>
        Math.Round(
            picklist.Items.Sum(i => Effective(i, picklist.Status) * i.UnitPriceSnapshotSek),
            2);
}
