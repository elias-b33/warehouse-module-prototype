using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/transports")]
public class TransportsController : ControllerBase
{
    private readonly ITransportService _transportService;

    public TransportsController(ITransportService transportService)
    {
        _transportService = transportService;
    }

    [HttpGet]
    [ProducesResponseType<IReadOnlyList<TransportOrderDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<TransportOrderDto>>> GetTransports(
        [FromQuery] string? status,
        [FromQuery] int? projectId,
        CancellationToken cancellationToken)
    {
        var parsedStatus = EnumParser.ParseOptionalQueryEnum<TransportStatus>(status, nameof(status));
        var result = await _transportService.GetTransportsAsync(parsedStatus, projectId, cancellationToken);
        return Ok(result);
    }

    [HttpPost]
    [ProducesResponseType<TransportOrderDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<TransportOrderDto>> CreateTransport(
        [FromBody] CreateTransportOrderRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _transportService.CreateTransportAsync(request, cancellationToken);
        return Created($"/api/transports/{created.Id}", created);
    }

    [HttpPost("{id:int}/status")]
    [ProducesResponseType<TransportOrderDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<TransportOrderDto>> UpdateStatus(
        int id,
        [FromBody] UpdateTransportStatusRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _transportService.UpdateStatusAsync(id, request, cancellationToken);
        return Ok(updated);
    }
}
