using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class TransportService : ITransportService
{
    private readonly IByggKmaDbContext _db;
    private readonly IPicklistService _picklistService;
    private readonly IIntegrationService _integrationService;

    /// <summary>Approved picklists with reserved stock that may be planned on a transport.</summary>
    private static readonly HashSet<PicklistStatus> BookablePicklistStatuses =
    [
        PicklistStatus.Godkänd,
        PicklistStatus.UnderPlock,
        PicklistStatus.Packad,
        PicklistStatus.Skickad
    ];

    /// <summary>Picklists that are physically packed (or already dispatched) and may be loaded/delivered.</summary>
    private static readonly HashSet<PicklistStatus> LoadablePicklistStatuses =
    [
        PicklistStatus.Packad,
        PicklistStatus.Skickad,
        PicklistStatus.Levererad
    ];

    public TransportService(
        IByggKmaDbContext db,
        IPicklistService picklistService,
        IIntegrationService integrationService)
    {
        _db = db;
        _picklistService = picklistService;
        _integrationService = integrationService;
    }

    public async Task<IReadOnlyList<TransportOrderDto>> GetTransportsAsync(
        TransportStatus? status,
        int? projectId,
        CancellationToken cancellationToken = default)
    {
        var query = _db.TransportOrders
            .AsNoTracking()
            .Include(t => t.Picklist)
            .Include(t => t.Project)
            .AsQueryable();

        if (status.HasValue)
        {
            query = query.Where(t => t.Status == status.Value);
        }

        if (projectId.HasValue)
        {
            query = query.Where(t => t.ProjectId == projectId.Value);
        }

        var list = await query
            .OrderByDescending(t => t.PlannedDate)
            .ThenByDescending(t => t.Id)
            .ToListAsync(cancellationToken);

        return list.Select(t => t.ToDto()).ToList();
    }

    public async Task<TransportOrderDto> CreateTransportAsync(
        CreateTransportOrderRequest request,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.VehicleName))
        {
            throw new BusinessRuleException("Ange vilket fordon som ska köra transporten.");
        }

        if (string.IsNullOrWhiteSpace(request.DriverName))
        {
            throw new BusinessRuleException("Ange chaufförens namn.");
        }

        if (request.VehicleMaxWeightKg <= 0m)
        {
            throw new BusinessRuleException("Fordonets maxlast (kg) måste vara större än 0.");
        }

        if (request.PlannedDate != default && request.PlannedDate.Date < DateTime.UtcNow.Date)
        {
            throw new BusinessRuleException("Planerat leveransdatum kan inte ligga bakåt i tiden.");
        }

        var picklist = await _db.Picklists
            .Include(p => p.Project)
            .Include(p => p.Items)
                .ThenInclude(i => i.Article)
            .FirstOrDefaultAsync(p => p.Id == request.PicklistId, cancellationToken)
            ?? throw new NotFoundException($"Plocklista med ID {request.PicklistId} hittades inte.");

        if (!BookablePicklistStatuses.Contains(picklist.Status))
        {
            throw new BusinessRuleException(picklist.Status == PicklistStatus.Levererad
                ? $"Plocklista {picklist.PicklistNumber} är redan levererad och kan inte bokas på en ny transport."
                : $"Plocklista {picklist.PicklistNumber} är inte godkänd än (status: {PicklistLabel(picklist.Status)}). Granska och godkänn plocklistan innan du bokar transport.");
        }

        var totalWeightKg = Math.Round(
            picklist.Items.Sum(i => i.RequestedQuantity * (i.Article?.WeightKg ?? 0m)),
            2);
        picklist.TotalWeightKg = totalWeightKg;

        if (totalWeightKg > request.VehicleMaxWeightKg)
        {
            throw new BusinessRuleException(
                $"Överlast: Plocklista {picklist.PicklistNumber} väger {totalWeightKg:0.##} kg, vilket överskrider fordonets maxlast på {request.VehicleMaxWeightKg:0.##} kg ({request.VehicleName}). Välj ett tyngre fordon eller dela upp leveransen.");
        }

        var existingActiveTransport = await _db.TransportOrders
            .AsNoTracking()
            .Where(t => t.PicklistId == picklist.Id && t.Status != TransportStatus.Levererad)
            .Select(t => t.TransportNumber)
            .FirstOrDefaultAsync(cancellationToken);

        if (existingActiveTransport is not null)
        {
            throw new ConflictException(
                $"Plocklista {picklist.PicklistNumber} är redan bokad på transport {existingActiveTransport}. Kvittera eller använd den befintliga transporten.");
        }

        var transportNumber = await GenerateTransportNumberAsync(cancellationToken);
        var deliveryAddress = string.IsNullOrWhiteSpace(request.DeliveryAddress)
            ? picklist.Project?.SiteAddress ?? "Arbetsplats"
            : request.DeliveryAddress.Trim();

        var transport = new TransportOrder
        {
            TransportNumber = transportNumber,
            PicklistId = picklist.Id,
            Picklist = picklist,
            ProjectId = picklist.ProjectId,
            Project = picklist.Project,
            VehicleName = request.VehicleName.Trim(),
            VehicleMaxWeightKg = request.VehicleMaxWeightKg,
            DriverName = request.DriverName.Trim(),
            PlannedDate = request.PlannedDate == default ? DateTime.UtcNow.AddDays(1) : request.PlannedDate,
            DeliveryAddress = deliveryAddress,
            Status = TransportStatus.Planerad,
            TotalWeightKg = totalWeightKg
        };

        _db.TransportOrders.Add(transport);
        await _db.SaveChangesAsync(cancellationToken);

        await _integrationService.EnqueueAndDispatchAsync(
            IntegrationSystemName.TransportApi,
            "TransportBooked",
            transport.TransportNumber,
            new
            {
                transportNumber = transport.TransportNumber,
                picklistNumber = picklist.PicklistNumber,
                projectCode = picklist.Project?.Code,
                vehicleName = transport.VehicleName,
                driverName = transport.DriverName,
                totalWeightKg = transport.TotalWeightKg,
                vehicleMaxWeightKg = transport.VehicleMaxWeightKg,
                deliveryAddress = transport.DeliveryAddress,
                plannedDate = transport.PlannedDate
            },
            cancellationToken);

        return transport.ToDto();
    }

    public async Task<TransportOrderDto> UpdateStatusAsync(
        int id,
        UpdateTransportStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var transport = await _db.TransportOrders
            .Include(t => t.Picklist)
            .Include(t => t.Project)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException($"Transportorder med ID {id} hittades inte.");

        if (transport.Status == TransportStatus.Levererad)
        {
            throw new BusinessRuleException($"Transport {transport.TransportNumber} är redan levererad och kvitterad.");
        }

        if ((int)request.TargetStatus < (int)transport.Status)
        {
            throw new BusinessRuleException(
                $"Kan inte ändra transportstatus bakåt från '{TransportLabel(transport.Status)}' till '{TransportLabel(request.TargetStatus)}'.");
        }

        if (request.TargetStatus == transport.Status)
        {
            throw new BusinessRuleException(
                $"Transport {transport.TransportNumber} har redan status '{TransportLabel(transport.Status)}'.");
        }

        // Material can only be loaded, driven or delivered once the picklist is physically packed.
        if (transport.Picklist is not null && !LoadablePicklistStatuses.Contains(transport.Picklist.Status))
        {
            throw new BusinessRuleException(
                $"Plocklista {transport.Picklist.PicklistNumber} är inte packad än (status: {PicklistLabel(transport.Picklist.Status)}). Markera plocklistan som packad innan transporten lastas eller kvitteras.");
        }

        var performedBy = string.IsNullOrWhiteSpace(request.PerformedBy) ? transport.DriverName : request.PerformedBy.Trim();

        if (request.TargetStatus == TransportStatus.Levererad)
        {
            if (string.IsNullOrWhiteSpace(request.RecipientSignature))
            {
                throw new BusinessRuleException(
                    "Mottagarens namn (signatur) krävs för att kvittera leveransen.");
            }

            var recipientSignature = request.RecipientSignature.Trim();

            // Dispatch the linked picklist (stock deducted) and mark it Levererad FIRST: if that is
            // rejected, the transport must not be left saved as delivered while the picklist is not.
            await _picklistService.EnsureDispatchedForDeliveryAsync(
                transport.PicklistId,
                performedBy,
                request.Note ?? $"Levererad via {transport.TransportNumber}, kvitterad av {recipientSignature}",
                cancellationToken);

            transport.RecipientSignature = recipientSignature;
            transport.DeliveredAt = DateTime.UtcNow;
            transport.Status = TransportStatus.Levererad;

            await _db.SaveChangesAsync(cancellationToken);

            await _integrationService.EnqueueAndDispatchAsync(
                IntegrationSystemName.TransportApi,
                "TransportDelivered",
                transport.TransportNumber,
                new
                {
                    transportNumber = transport.TransportNumber,
                    picklistNumber = transport.Picklist?.PicklistNumber,
                    projectCode = transport.Project?.Code,
                    recipientSignature = transport.RecipientSignature,
                    deliveredAtUtc = transport.DeliveredAt,
                    performedBy,
                    note = request.Note
                },
                cancellationToken);

            await _integrationService.EnqueueAndDispatchAsync(
                IntegrationSystemName.KmaPlattform,
                "DeliverySignedKma",
                transport.TransportNumber,
                new
                {
                    projectCode = transport.Project?.Code,
                    picklistNumber = transport.Picklist?.PicklistNumber,
                    transportNumber = transport.TransportNumber,
                    recipientSignature = transport.RecipientSignature,
                    deliveredAtUtc = transport.DeliveredAt,
                    note = request.Note
                },
                cancellationToken);
        }
        else
        {
            transport.Status = request.TargetStatus;
            await _db.SaveChangesAsync(cancellationToken);

            await _integrationService.EnqueueAndDispatchAsync(
                IntegrationSystemName.TransportApi,
                "TransportStatusUpdated",
                transport.TransportNumber,
                new
                {
                    transportNumber = transport.TransportNumber,
                    status = transport.Status,
                    performedBy,
                    note = request.Note
                },
                cancellationToken);
        }

        return transport.ToDto();
    }

    private static string PicklistLabel(PicklistStatus status) => status switch
    {
        PicklistStatus.AiGranskad => "AI-granskad",
        PicklistStatus.UnderPlock => "Under plock",
        _ => status.ToString()
    };

    private static string TransportLabel(TransportStatus status) => status switch
    {
        TransportStatus.UnderTransport => "Under transport",
        _ => status.ToString()
    };

    private async Task<string> GenerateTransportNumberAsync(CancellationToken cancellationToken)
    {
        var year = DateTime.UtcNow.Year;
        var prefix = $"TR-{year}-";
        var existingNumbers = await _db.TransportOrders
            .AsNoTracking()
            .Where(t => t.TransportNumber.StartsWith(prefix))
            .Select(t => t.TransportNumber)
            .ToListAsync(cancellationToken);

        var maxSeq = 0;
        foreach (var number in existingNumbers)
        {
            var suffix = number[prefix.Length..];
            if (int.TryParse(suffix, out var parsed) && parsed > maxSeq)
            {
                maxSeq = parsed;
            }
        }

        return $"{prefix}{maxSeq + 1:D3}";
    }
}
