using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/accessory-rules")]
public class AccessoryRulesController : ControllerBase
{
    private readonly IAccessoryRuleService _ruleService;

    public AccessoryRulesController(IAccessoryRuleService ruleService)
    {
        _ruleService = ruleService;
    }

    [HttpGet]
    [ProducesResponseType<IReadOnlyList<AccessoryRuleDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AccessoryRuleDto>>> GetRules(
        [FromQuery] int? sourceArticleId,
        [FromQuery] bool? activeOnly,
        CancellationToken cancellationToken)
    {
        var result = await _ruleService.GetRulesAsync(sourceArticleId, activeOnly, cancellationToken);
        return Ok(result);
    }

    [HttpPost]
    [ProducesResponseType<AccessoryRuleDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<AccessoryRuleDto>> CreateRule(
        [FromBody] CreateAccessoryRuleRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _ruleService.CreateRuleAsync(request, cancellationToken);
        return Created($"/api/accessory-rules/{created.Id}", created);
    }

    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteRule(int id, CancellationToken cancellationToken)
    {
        await _ruleService.DeleteRuleAsync(id, cancellationToken);
        return NoContent();
    }
}
