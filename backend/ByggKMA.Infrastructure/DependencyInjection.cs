using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ByggKMA.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        // EF Core DbContext (SQLite -> SQL Server / PostgreSQL swap point)
        // and External Integration / AI adapters are registered here.
        _ = configuration;
        return services;
    }
}
