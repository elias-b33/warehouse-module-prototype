using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/economy")]
public class EconomyController : ControllerBase
{
    private readonly IEconomyService _economyService;

    public EconomyController(IEconomyService economyService)
    {
        _economyService = economyService;
    }

    [HttpGet("summary")]
    [ProducesResponseType<EconomySummaryDto>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSummary(
        [FromQuery] int? projectId,
        [FromQuery] string? format = "json",
        CancellationToken cancellationToken = default)
    {
        if (string.Equals(format, "csv", StringComparison.OrdinalIgnoreCase))
        {
            var csvBytes = await _economyService.ExportCsvAsync(projectId, cancellationToken);
            return File(csvBytes, "text/csv; charset=utf-8", "byggkma-ekonomi.csv");
        }

        var summary = await _economyService.GetSummaryAsync(projectId, cancellationToken);
        return Ok(summary);
    }
}
