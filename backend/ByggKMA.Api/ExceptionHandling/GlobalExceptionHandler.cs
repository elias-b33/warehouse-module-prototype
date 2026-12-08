using ByggKMA.Application.Common.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace ByggKMA.Api.ExceptionHandling;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly IProblemDetailsService _problemDetailsService;
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(
        IProblemDetailsService problemDetailsService,
        ILogger<GlobalExceptionHandler> logger)
    {
        _problemDetailsService = problemDetailsService;
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (statusCode, title, detail, errors) = exception switch
        {
            NotFoundException nf => (
                StatusCodes.Status404NotFound,
                "Resursen hittades inte",
                nf.Message,
                (IDictionary<string, string[]>?)null),

            BusinessRuleException br => (
                StatusCodes.Status400BadRequest,
                "Affärsregel eller valideringsfel",
                br.Message,
                br.Errors),

            ConflictException cf => (
                StatusCodes.Status409Conflict,
                "Konflikt med befintlig resurs",
                cf.Message,
                (IDictionary<string, string[]>?)null),

            ArgumentException arg => (
                StatusCodes.Status400BadRequest,
                "Ogiltig förfrågan",
                arg.Message,
                (IDictionary<string, string[]>?)null),

            _ => (
                StatusCodes.Status500InternalServerError,
                "Ett oväntat serverfel inträffade",
                "Ett internt fel inträffade vid hantering av förfrågan.",
                (IDictionary<string, string[]>?)null)
        };

        if (statusCode >= 500)
        {
            _logger.LogError(exception, "Ohanterat fel vid {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else
        {
            _logger.LogWarning("Affärsfel ({StatusCode}) vid {Method} {Path}: {Detail}",
                statusCode, httpContext.Request.Method, httpContext.Request.Path, detail);
        }

        httpContext.Response.StatusCode = statusCode;

        ProblemDetails problemDetails = errors is not null
            ? new ValidationProblemDetails(errors)
            {
                Status = statusCode,
                Title = title,
                Detail = detail,
                Instance = httpContext.Request.Path
            }
            : new ProblemDetails
            {
                Status = statusCode,
                Title = title,
                Detail = detail,
                Instance = httpContext.Request.Path
            };

        return await _problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problemDetails,
            Exception = exception
        });
    }
}
