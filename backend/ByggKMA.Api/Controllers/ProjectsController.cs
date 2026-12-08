using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/projects")]
public class ProjectsController : ControllerBase
{
    private readonly IProjectService _projectService;

    public ProjectsController(IProjectService projectService)
    {
        _projectService = projectService;
    }

    [HttpGet]
    [ProducesResponseType<IReadOnlyList<ProjectListItemDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ProjectListItemDto>>> GetProjects(
        [FromQuery] string? status,
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var parsedStatus = EnumParser.ParseOptionalQueryEnum<ProjectStatus>(status, nameof(status));
        var result = await _projectService.GetProjectsAsync(parsedStatus, search, cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType<ProjectDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<ProjectDetailDto>> GetProject(int id, CancellationToken cancellationToken)
    {
        var result = await _projectService.GetProjectByIdAsync(id, cancellationToken);
        return Ok(result);
    }

    [HttpPost("{id:int}/kma-checks")]
    [ProducesResponseType<KmaCheckMutationResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<KmaCheckMutationResponseDto>> UpsertKmaCheck(
        int id,
        [FromBody] UpsertKmaCheckRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _projectService.UpsertKmaCheckAsync(id, request, cancellationToken);
        return Ok(result);
    }
}
