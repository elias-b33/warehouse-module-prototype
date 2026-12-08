using ByggKMA.Application.Interfaces;
using ByggKMA.Application.Services;
using Microsoft.Extensions.DependencyInjection;

namespace ByggKMA.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<ProjectEconomyCalculator>();
        services.AddSingleton<DeterministicPicklistAnalyzer>();

        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IProjectService, ProjectService>();
        services.AddScoped<IArticleService, ArticleService>();
        services.AddScoped<IAccessoryRuleService, AccessoryRuleService>();
        services.AddScoped<IPicklistService, PicklistService>();
        services.AddScoped<ITransportService, TransportService>();
        services.AddScoped<IEconomyService, EconomyService>();
        services.AddScoped<IIntegrationService, IntegrationService>();

        return services;
    }
}
