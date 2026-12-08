using Microsoft.Extensions.DependencyInjection;

namespace ByggKMA.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        // Application services and Hybrid AI Review engine are registered here.
        return services;
    }
}
