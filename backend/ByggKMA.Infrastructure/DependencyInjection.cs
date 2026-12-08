using ByggKMA.Application.Interfaces;
using ByggKMA.Infrastructure.Ai;
using ByggKMA.Infrastructure.Integrations;
using ByggKMA.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ByggKMA.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Data Source=byggkma.db";

        services.AddDbContext<ByggKmaDbContext>(options =>
            options.UseSqlite(
                connectionString,
                sqlite => sqlite.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery)));

        services.AddScoped<IByggKmaDbContext>(sp => sp.GetRequiredService<ByggKmaDbContext>());
        services.AddScoped<ByggKmaSeeder>();

        services.Configure<AiProviderOptions>(options =>
        {
            var section = configuration.GetSection(AiProviderOptions.SectionName);
            options.Mode = section["Mode"] ?? options.Mode;
            options.Provider = section["Provider"] ?? options.Provider;
            options.Model = section["Model"] ?? options.Model;
            options.Endpoint = section["Endpoint"] ?? string.Empty;
            options.BaseUrl = section["BaseUrl"] ?? string.Empty;
            options.ApiKey = section["ApiKey"] ?? string.Empty;
        });
        services.AddTransient<IAiReviewProvider, OpenAiCompatibleAiReviewProvider>();

        services.AddSingleton<IExternalIntegrationAdapter, FortnoxSimulatedAdapter>();
        services.AddSingleton<IExternalIntegrationAdapter, KmaPlatformSimulatedAdapter>();
        services.AddSingleton<IExternalIntegrationAdapter, TransportApiSimulatedAdapter>();
        services.AddSingleton<IExternalIntegrationAdapter, AiServiceSimulatedAdapter>();

        return services;
    }
}
