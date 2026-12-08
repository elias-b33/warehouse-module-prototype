using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.DTOs;

public record TransportOrderDto(
    int Id,
    string TransportNumber,
    int PicklistId,
    string PicklistNumber,
    string PicklistTitle,
    int ProjectId,
    string ProjectCode,
    string ProjectName,
    string VehicleName,
    decimal VehicleMaxWeightKg,
    string DriverName,
    DateTime PlannedDate,
    string DeliveryAddress,
    TransportStatus Status,
    decimal TotalWeightKg,
    decimal WeightUtilizationPercent,
    bool IsOverweight,
    string? RecipientSignature,
    DateTime? DeliveredAt);

public record CreateTransportOrderRequest(
    int PicklistId,
    string VehicleName,
    decimal VehicleMaxWeightKg,
    string DriverName,
    DateTime PlannedDate,
    string? DeliveryAddress);

public record UpdateTransportStatusRequest(
    TransportStatus TargetStatus,
    string PerformedBy,
    string? RecipientSignature,
    string? Note);
