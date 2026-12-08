using ByggKMA.Domain.Enums;

namespace ByggKMA.Application.Interfaces;

public record IntegrationDispatchResult(
    bool Success,
    string ResponseMessage);

public record IntegrationProviderDescriptor(
    IntegrationSystemName SystemName,
    string Mode,
    string EndpointHint,
    bool SimulatedFailureEnabled);

public interface IExternalIntegrationAdapter
{
    IntegrationSystemName SystemName { get; }

    IntegrationProviderDescriptor GetDescriptor();

    Task<IntegrationDispatchResult> DispatchAsync(
        string eventType,
        string referenceId,
        string payloadJson,
        bool isRetry,
        CancellationToken cancellationToken = default);
}
