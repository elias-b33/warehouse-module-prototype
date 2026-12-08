using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Unicode;
using ByggKMA.Api.ExceptionHandling;
using ByggKMA.Application;
using ByggKMA.Application.Common.Json;
using ByggKMA.Application.Interfaces;
using ByggKMA.Infrastructure;
using ByggKMA.Infrastructure.Ai;
using ByggKMA.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection.Extensions;

var builder = WebApplication.CreateBuilder(args);

// Default port for local development. Only used when nothing else names a URL, so
// `--urls`, ASPNETCORE_URLS / URLS and launchSettings.json can all override it.
// (A Kestrel:Endpoints section in appsettings.json would silently win over all of them.)
if (string.IsNullOrWhiteSpace(builder.Configuration["urls"]))
{
    builder.WebHost.UseUrls("http://localhost:5055");
}

var swedishJsonEncoder = JavaScriptEncoder.Create(UnicodeRanges.BasicLatin, UnicodeRanges.Latin1Supplement);

builder.Services
    .AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        options.JsonSerializerOptions.Encoder = swedishJsonEncoder;
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        options.JsonSerializerOptions.Converters.Add(new UtcDateTimeJsonConverter());
    });

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.Encoder = swedishJsonEncoder;
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.Converters.Add(new UtcDateTimeJsonConverter());
});

builder.Services.AddProblemDetails();

// Requests that can't even be parsed (wrong number format, unknown enum value, missing body)
// get a Swedish, human-readable answer instead of the framework's English default.
builder.Services.Configure<ApiBehaviorOptions>(options =>
{
    options.InvalidModelStateResponseFactory = context =>
    {
        var problem = new ValidationProblemDetails(context.ModelState)
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Uppgifterna kunde inte tolkas",
            Detail = "Kontrollera att alla fält är ifyllda med giltiga värden och försök igen.",
            Instance = context.HttpContext.Request.Path
        };
        return new BadRequestObjectResult(problem)
        {
            ContentTypes = { "application/problem+json" }
        };
    };
});
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddOpenApi();

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.RemoveAll<IAiReviewProvider>();
builder.Services.AddHttpClient<IAiReviewProvider, OpenAiCompatibleAiReviewProvider>();

var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? ["http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .WithExposedContentDisposition();
    });
});

var app = builder.Build();

// Ensure SQLite database is created and idempotently seeded on startup
using (var scope = app.Services.CreateScope())
{
    var seeder = scope.ServiceProvider.GetRequiredService<ByggKmaSeeder>();
    await seeder.SeedAsync();
}

app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("FrontendPolicy");
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new
{
    status = "Healthy",
    service = "ByggKMA.Api",
    timestamp = DateTime.UtcNow
}));

app.MapControllers();

app.Run();

public partial class Program;

internal static class CorsPolicyBuilderExtensions
{
    public static Microsoft.AspNetCore.Cors.Infrastructure.CorsPolicyBuilder WithExposedContentDisposition(
        this Microsoft.AspNetCore.Cors.Infrastructure.CorsPolicyBuilder builder)
    {
        return builder.WithExposedHeaders("Content-Disposition");
    }
}
