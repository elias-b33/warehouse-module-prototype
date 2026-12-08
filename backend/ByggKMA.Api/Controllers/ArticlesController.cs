using ByggKMA.Application.Common;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.Controllers;

[ApiController]
[Route("api/articles")]
public class ArticlesController : ControllerBase
{
    private readonly IArticleService _articleService;

    public ArticlesController(IArticleService articleService)
    {
        _articleService = articleService;
    }

    [HttpGet]
    [ProducesResponseType<IReadOnlyList<ArticleDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ArticleDto>>> GetArticles(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] string? environmentClass,
        [FromQuery] bool? lowStockOnly,
        [FromQuery] bool? includeInactive,
        CancellationToken cancellationToken)
    {
        var parsedEnv = EnumParser.ParseOptionalQueryEnum<ArticleEnvironmentClass>(environmentClass, nameof(environmentClass));
        var result = await _articleService.GetArticlesAsync(
            search,
            category,
            parsedEnv,
            lowStockOnly,
            includeInactive,
            cancellationToken);
        return Ok(result);
    }

    [HttpPost]
    [ProducesResponseType<ArticleDto>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ArticleDto>> CreateArticle(
        [FromBody] CreateArticleRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _articleService.CreateArticleAsync(request, cancellationToken);
        return Created($"/api/articles/{created.Id}", created);
    }

    [HttpPut("{id:int}")]
    [ProducesResponseType<ArticleDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<ArticleDto>> UpdateArticle(
        int id,
        [FromBody] UpdateArticleRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _articleService.UpdateArticleAsync(id, request, cancellationToken);
        return Ok(updated);
    }

    [HttpPost("{id:int}/restock")]
    [ProducesResponseType<RestockResponseDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RestockResponseDto>> RestockArticle(
        int id,
        [FromBody] RestockArticleRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _articleService.RestockArticleAsync(id, request, cancellationToken);
        return Ok(result);
    }

    [HttpGet("movements")]
    [ProducesResponseType<IReadOnlyList<StockMovementDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<StockMovementDto>>> GetMovements(
        [FromQuery] int? articleId,
        [FromQuery] int? picklistId,
        [FromQuery] string? movementType,
        [FromQuery] int take = 50,
        CancellationToken cancellationToken = default)
    {
        var parsedType = EnumParser.ParseOptionalQueryEnum<StockMovementType>(movementType, nameof(movementType));
        var result = await _articleService.GetMovementsAsync(articleId, picklistId, parsedType, take, cancellationToken);
        return Ok(result);
    }
}
