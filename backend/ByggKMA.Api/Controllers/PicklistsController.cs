using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/picklists")]
public class PicklistsController : ControllerBase
{
    private readonly IPicklistService _picklistService;

    public PicklistsController(IPicklistService picklistService)
    {
        _picklistService = picklistService;
    }

    [HttpGet]
    [ProducesResponseType<IReadOnlyList<PicklistSummaryDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PicklistSummaryDto>>> GetPicklists(
        [FromQuery] int? projectId,
        [FromQuery] string? status,
        [FromQuery] string? aiReviewStatus,
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var parsedStatus = EnumParser.ParseOptionalQueryEnum<PicklistStatus>(status, nameof(status));
        var parsedAiStatus = EnumParser.ParseOptionalQueryEnum<AiReviewStatus>(aiReviewStatus, nameof(aiReviewStatus));
        var result = await _picklistService.GetPicklistsAsync(
            projectId,
            parsedStatus,
            parsedAiStatus,
            search,
            cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PicklistDetailDto>> GetPicklist(int id, CancellationToken cancellationToken)
    {
        var result = await _picklistService.GetPicklistByIdAsync(id, cancellationToken);
        return Ok(result);
    }

    [HttpPost]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<PicklistDetailDto>> CreatePicklist(
        [FromBody] CreatePicklistRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _picklistService.CreatePicklistAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetPicklist), new { id = created.Id }, created);
    }

    [HttpPost("{id:int}/items")]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PicklistDetailDto>> AddItem(
        int id,
        [FromBody] CreatePicklistItemRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _picklistService.AddItemAsync(id, request, cancellationToken);
        return Ok(updated);
    }

    [HttpPut("{id:int}/items/{itemId:int}")]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PicklistDetailDto>> UpdateItem(
        int id,
        int itemId,
        [FromBody] UpdatePicklistItemRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _picklistService.UpdateItemAsync(id, itemId, request, cancellationToken);
        return Ok(updated);
    }

    [HttpDelete("{id:int}/items/{itemId:int}")]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PicklistDetailDto>> DeleteItem(
        int id,
        int itemId,
        CancellationToken cancellationToken)
    {
        var updated = await _picklistService.DeleteItemAsync(id, itemId, cancellationToken);
        return Ok(updated);
    }

    [HttpPost("{id:int}/ai-review")]
    [ProducesResponseType<AiReviewResultDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AiReviewResultDto>> RunAiReview(
        int id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] RunAiReviewRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await _picklistService.RunAiReviewAsync(id, request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("{id:int}/findings/{findingId:int}/apply")]
    [ProducesResponseType<FindingResolutionResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<FindingResolutionResponseDto>> ApplyFinding(
        int id,
        int findingId,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] ApplyFindingRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await _picklistService.ApplyFindingAsync(id, findingId, request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("{id:int}/findings/{findingId:int}/dismiss")]
    [ProducesResponseType<FindingResolutionResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<FindingResolutionResponseDto>> DismissFinding(
        int id,
        int findingId,
        [FromBody] DismissFindingRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _picklistService.DismissFindingAsync(id, findingId, request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("{id:int}/status")]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PicklistDetailDto>> UpdateStatus(
        int id,
        [FromBody] UpdatePicklistStatusRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _picklistService.UpdateStatusAsync(id, request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("{id:int}/pick-progress")]
    [ProducesResponseType<PicklistDetailDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PicklistDetailDto>> UpdatePickProgress(
        int id,
        [FromBody] UpdatePickProgressRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _picklistService.UpdatePickProgressAsync(id, request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("{id:int}/returns")]
    [ProducesResponseType<ReturnMaterialsResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<ReturnMaterialsResponseDto>> ReturnMaterials(
        int id,
        [FromBody] ReturnMaterialsRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _picklistService.ReturnMaterialsAsync(id, request, cancellationToken);
        return Ok(result);
    }
}
