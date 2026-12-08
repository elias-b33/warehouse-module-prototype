using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Enums;

namespace ByggKMA.Infrastructure.Integrations;

public class FortnoxSimulatedAdapter : IExternalIntegrationAdapter
{
    private static int _voucherCounter = 410;

    public IntegrationSystemName SystemName => IntegrationSystemName.FortnoxEkonomi;

    public IntegrationProviderDescriptor GetDescriptor() =>
        new(
            SystemName,
            "Simulerad Adapter",
            "https://api.fortnox.se/3/vouchers (simulerad Outbox-adapter)",
            false);

    public Task<IntegrationDispatchResult> DispatchAsync(
        string eventType,
        string referenceId,
        string payloadJson,
        bool isRetry,
        CancellationToken cancellationToken = default)
    {
        var voucherNo = Interlocked.Increment(ref _voucherCounter);
        var retryPrefix = isRetry ? "Återförsök lyckades: " : string.Empty;
        var message = eventType switch
        {
            "MaterialReturnCredit" =>
                $"{retryPrefix}Kreditverifikation #K-2026-{voucherNo} bokförd i Fortnox Ekonomi för {referenceId} (simulerad).",
            "ProjectEconomySync" =>
                $"{retryPrefix}Projektkostnader synkade till Fortnox Projektregister för {referenceId}, kvitto #P-2026-{voucherNo} (simulerad).",
            _ =>
                $"{retryPrefix}Verifikation #A-2026-{voucherNo} bokförd i Fortnox Ekonomi för {referenceId} (simulerad)."
        };

        return Task.FromResult(new IntegrationDispatchResult(true, message));
    }
}

public class KmaPlatformSimulatedAdapter : IExternalIntegrationAdapter
{
    private static int _receiptCounter = 900;

    public IntegrationSystemName SystemName => IntegrationSystemName.KmaPlattform;

    public IntegrationProviderDescriptor GetDescriptor() =>
        new(
            SystemName,
            "Simulerad Adapter",
            "https://kma.byggkma.local/api/webhooks/compliance (intern KMA-kärna)",
            false);

    public Task<IntegrationDispatchResult> DispatchAsync(
        string eventType,
        string referenceId,
        string payloadJson,
        bool isRetry,
        CancellationToken cancellationToken = default)
    {
        var receiptNo = Interlocked.Increment(ref _receiptCounter);
        var retryPrefix = isRetry ? "Återförsök lyckades: " : string.Empty;
        var message = $"{retryPrefix}KMA-händelse '{eventType}' för {referenceId} bekräftad (KMA-kvitto #KMA-{receiptNo}).";
        return Task.FromResult(new IntegrationDispatchResult(true, message));
    }
}

public class TransportApiSimulatedAdapter : IExternalIntegrationAdapter
{
    private static int _consignmentCounter = 8830;

    public IntegrationSystemName SystemName => IntegrationSystemName.TransportApi;

    public IntegrationProviderDescriptor GetDescriptor() =>
        new(
            SystemName,
            "Simulerad Adapter",
            "https://api.nshift.com/v1/shipments (simulerad TMS-adapter)",
            false);

    public Task<IntegrationDispatchResult> DispatchAsync(
        string eventType,
        string referenceId,
        string payloadJson,
        bool isRetry,
        CancellationToken cancellationToken = default)
    {
        var consignmentNo = Interlocked.Increment(ref _consignmentCounter);
        var retryPrefix = isRetry ? "Återförsök lyckades: " : string.Empty;
        var message = eventType switch
        {
            "TransportDelivered" =>
                $"{retryPrefix}Leveranskvittens registrerad i Transport-API för {referenceId} (POD #POD-{consignmentNo}).",
            _ =>
                $"{retryPrefix}Fraktsedel #NSH-2026-{consignmentNo} synkad mot Transport-API för {referenceId} (simulerad)."
        };

        return Task.FromResult(new IntegrationDispatchResult(true, message));
    }
}

public class AiServiceSimulatedAdapter : IExternalIntegrationAdapter
{
    public IntegrationSystemName SystemName => IntegrationSystemName.AiTjanst;

    public IntegrationProviderDescriptor GetDescriptor() =>
        new(
            SystemName,
            "Hybrid Lokal",
            "ByggKMA Hybrid AI-motor (Regelmotor + valfri OpenAI-kompatibel LLM)",
            false);

    public Task<IntegrationDispatchResult> DispatchAsync(
        string eventType,
        string referenceId,
        string payloadJson,
        bool isRetry,
        CancellationToken cancellationToken = default)
    {
        var retryPrefix = isRetry ? "Återförsök lyckades: " : string.Empty;
        return Task.FromResult(new IntegrationDispatchResult(
            true,
            $"{retryPrefix}AI-granskningslogg synkad för {referenceId} (Hybrid Lokal)."));
    }
}
