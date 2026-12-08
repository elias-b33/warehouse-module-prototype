using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/integrations")]
public class IntegrationsController : ControllerBase
{
    private readonly IIntegrationService _integrationService;

    public IntegrationsController(IIntegrationService integrationService)
    {
        _integrationService = integrationService;
    }

    [HttpGet("status")]
    [ProducesResponseType<IntegrationStatusResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IntegrationStatusResponseDto>> GetStatus(CancellationToken cancellationToken)
    {
        var result = await _integrationService.GetStatusAsync(cancellationToken);
        return Ok(result);
    }

    [HttpGet("logs")]
    [ProducesResponseType<IReadOnlyList<IntegrationSyncLogDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<IntegrationSyncLogDto>>> GetLogs(
        [FromQuery] string? systemName,
        [FromQuery] string? status,
        [FromQuery] int take = 100,
        CancellationToken cancellationToken = default)
    {
        var parsedSystem = EnumParser.ParseOptionalQueryEnum<IntegrationSystemName>(systemName, nameof(systemName));
        var parsedStatus = EnumParser.ParseOptionalQueryEnum<IntegrationSyncStatus>(status, nameof(status));
        var result = await _integrationService.GetLogsAsync(parsedSystem, parsedStatus, take, cancellationToken);
        return Ok(result);
    }

    [HttpPost("simulate-failure")]
    [ProducesResponseType<IntegrationSyncLogDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<IntegrationSyncLogDto>> SimulateFailure(
        [FromBody] SimulateIntegrationFailureRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _integrationService.SimulateFailureAsync(request, cancellationToken);
        return Created($"/api/integrations/logs/{created.Id}", created);
    }

    [HttpPost("logs/{id:int}/retry")]
    [ProducesResponseType<IntegrationSyncLogDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IntegrationSyncLogDto>> RetryLog(
        int id,
        CancellationToken cancellationToken)
    {
        var updated = await _integrationService.RetryLogAsync(id, cancellationToken);
        return Ok(updated);
    }

    [HttpPost("sync-economy/{projectId:int}")]
    [ProducesResponseType<IntegrationSyncLogDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IntegrationSyncLogDto>> SyncEconomy(
        int projectId,
        CancellationToken cancellationToken)
    {
        var log = await _integrationService.SyncProjectEconomyAsync(projectId, cancellationToken);
        return Ok(log);
    }

    [HttpGet("ai-config")]
    [ProducesResponseType<AiConfigResponseDto>(StatusCodes.Status200OK)]
    public ActionResult<AiConfigResponseDto> GetAiConfig()
    {
        var config = _integrationService.GetAiConfig();
        return Ok(config);
    }

    [HttpPut("ai-config")]
    [ProducesResponseType<AiConfigResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AiConfigResponseDto>> UpdateAiConfig(
        [FromBody] UpdateAiConfigRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _integrationService.UpdateAiConfigAsync(request, cancellationToken);
        return Ok(updated);
    }

    [HttpPost("ai-config/test")]
    [ProducesResponseType<AiConnectionTestResultDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AiConnectionTestResultDto>> TestAiConnection(
        CancellationToken cancellationToken)
    {
        var result = await _integrationService.TestAiConnectionAsync(cancellationToken);
        return Ok(result);
    }
}
