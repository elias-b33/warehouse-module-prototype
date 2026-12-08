using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Unicode;
using ByggKMA.Application.Common.Exceptions;
using ByggKMA.Application.Common.Json;
using ByggKMA.Application.DTOs;
using ByggKMA.Application.Interfaces;
using ByggKMA.Domain.Entities;
using ByggKMA.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ByggKMA.Application.Services;

public class IntegrationService : IIntegrationService
{
    private static readonly JsonSerializerOptions PayloadSerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = JavaScriptEncoder.Create(UnicodeRanges.BasicLatin, UnicodeRanges.Latin1Supplement),
        Converters = { new JsonStringEnumConverter(), new UtcDateTimeJsonConverter() }
    };

    private readonly IByggKmaDbContext _db;
    private readonly IAiReviewProvider _aiReviewProvider;
    private readonly IAiConfigurationStore _aiConfigStore;
    private readonly ProjectEconomyCalculator _economyCalculator;
    private readonly Dictionary<IntegrationSystemName, IExternalIntegrationAdapter> _adapters;

    public IntegrationService(
        IByggKmaDbContext db,
        IAiReviewProvider aiReviewProvider,
        IAiConfigurationStore aiConfigStore,
        ProjectEconomyCalculator economyCalculator,
        IEnumerable<IExternalIntegrationAdapter> adapters)
    {
        _db = db;
        _aiReviewProvider = aiReviewProvider;
        _aiConfigStore = aiConfigStore;
        _economyCalculator = economyCalculator;
        _adapters = adapters.ToDictionary(a => a.SystemName);
    }

    public async Task<IntegrationStatusResponseDto> GetStatusAsync(CancellationToken cancellationToken = default)
    {
        var aiStatus = _aiReviewProvider.GetStatus();
        var activeAccessoryRulesCount = await _db.AccessoryRules
            .AsNoTracking()
            .CountAsync(r => r.IsActive, cancellationToken);

        // Built-in heuristic categories: AccessoryRules + Dimension + Environment + Eco + PPE/SDB + Stock + Budget
        var totalDeterministicRules = activeAccessoryRulesCount + 6;

        var logs = await _db.IntegrationSyncLogs
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var allSystems = new[]
        {
            IntegrationSystemName.FortnoxEkonomi,
            IntegrationSystemName.KmaPlattform,
            IntegrationSystemName.TransportApi,
            IntegrationSystemName.AiTjanst
        };

        var providers = new List<IntegrationProviderHealthDto>(allSystems.Length);

        foreach (var system in allSystems)
        {
            var systemLogs = logs.Where(l => l.SystemName == system).ToList();
            var syncedCount = systemLogs.Count(l => l.Status == IntegrationSyncStatus.Synkad);
            var queuedCount = systemLogs.Count(l => l.Status == IntegrationSyncStatus.Köad);
            var failedCount = systemLogs.Count(l => l.Status == IntegrationSyncStatus.Misslyckad);
            var lastSyncAt = systemLogs
                .Where(l => l.Status == IntegrationSyncStatus.Synkad)
                .Select(l => l.LastAttemptAt ?? l.CreatedAt)
                .OrderByDescending(d => d)
                .FirstOrDefault();

            var descriptor = _adapters.TryGetValue(system, out var adapter)
                ? adapter.GetDescriptor()
                : new IntegrationProviderDescriptor(system, "Simulerad Adapter", "lokal-adapter", false);

            var mode = system == IntegrationSystemName.AiTjanst
                ? (aiStatus.IsLiveLlmConfigured ? "Live API" : "Hybrid Lokal")
                : descriptor.Mode;

            var endpointHint = system == IntegrationSystemName.AiTjanst
                ? aiStatus.EndpointHint
                : descriptor.EndpointHint;

            var healthStatus = failedCount > 0 ? "Störning" : "Aktiv";

            providers.Add(new IntegrationProviderHealthDto(
                system,
                mode,
                healthStatus,
                endpointHint,
                syncedCount,
                queuedCount,
                failedCount,
                lastSyncAt == default ? null : lastSyncAt,
                descriptor.SimulatedFailureEnabled));
        }

        var aiEngineDto = new AiEngineStatusDto(
            aiStatus.ActiveMode,
            aiStatus.Provider,
            aiStatus.Model,
            aiStatus.IsLiveLlmConfigured,
            totalDeterministicRules,
            aiStatus.Description);

        return new IntegrationStatusResponseDto(aiEngineDto, providers);
    }

    public async Task<IReadOnlyList<IntegrationSyncLogDto>> GetLogsAsync(
        IntegrationSystemName? systemName,
        IntegrationSyncStatus? status,
        int take = 100,
        CancellationToken cancellationToken = default)
    {
        var safeTake = Math.Clamp(take, 1, 500);
        var query = _db.IntegrationSyncLogs.AsNoTracking();

        if (systemName.HasValue)
        {
            query = query.Where(l => l.SystemName == systemName.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(l => l.Status == status.Value);
        }

        var logs = await query
            .OrderByDescending(l => l.CreatedAt)
            .ThenByDescending(l => l.Id)
            .Take(safeTake)
            .ToListAsync(cancellationToken);

        return logs.Select(l => l.ToDto()).ToList();
    }

    public async Task<IntegrationSyncLogDto> EnqueueAndDispatchAsync(
        IntegrationSystemName systemName,
        string eventType,
        string referenceId,
        object payload,
        CancellationToken cancellationToken = default)
    {
        var payloadJson = JsonSerializer.Serialize(payload, PayloadSerializerOptions);
        var now = DateTime.UtcNow;

        var log = new IntegrationSyncLog
        {
            SystemName = systemName,
            EventType = eventType,
            ReferenceId = referenceId,
            Status = IntegrationSyncStatus.Köad,
            Attempts = 0,
            PayloadJson = payloadJson,
            CreatedAt = now
        };

        if (_adapters.TryGetValue(systemName, out var adapter))
        {
            log.Attempts = 1;
            log.LastAttemptAt = DateTime.UtcNow;
            var result = await adapter.DispatchAsync(eventType, referenceId, payloadJson, isRetry: false, cancellationToken);
            log.Status = result.Success ? IntegrationSyncStatus.Synkad : IntegrationSyncStatus.Misslyckad;
            log.ResponseMessage = result.ResponseMessage;
        }
        else
        {
            log.Attempts = 1;
            log.LastAttemptAt = now;
            log.Status = IntegrationSyncStatus.Synkad;
            log.ResponseMessage = $"Händelse {eventType} ({referenceId}) synkad lokalt.";
        }

        _db.IntegrationSyncLogs.Add(log);
        await _db.SaveChangesAsync(cancellationToken);
        return log.ToDto();
    }

    public async Task<IntegrationSyncLogDto> LogDirectSyncAsync(
        IntegrationSystemName systemName,
        string eventType,
        string referenceId,
        object payload,
        IntegrationSyncStatus status,
        string responseMessage,
        CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var log = new IntegrationSyncLog
        {
            SystemName = systemName,
            EventType = eventType,
            ReferenceId = referenceId,
            Status = status,
            Attempts = 1,
            PayloadJson = JsonSerializer.Serialize(payload, PayloadSerializerOptions),
            ResponseMessage = responseMessage,
            CreatedAt = now,
            LastAttemptAt = now
        };

        _db.IntegrationSyncLogs.Add(log);
        await _db.SaveChangesAsync(cancellationToken);
        return log.ToDto();
    }

    public async Task<IntegrationSyncLogDto> SimulateFailureAsync(
        SimulateIntegrationFailureRequest request,
        CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var eventType = string.IsNullOrWhiteSpace(request.EventType)
            ? request.SystemName switch
            {
                IntegrationSystemName.FortnoxEkonomi => "ProjectEconomySync",
                IntegrationSystemName.KmaPlattform => "KmaComplianceWebhook",
                IntegrationSystemName.TransportApi => "TransportConsignmentSync",
                _ => "PicklistAiReview"
            }
            : request.EventType.Trim();

        var referenceId = string.IsNullOrWhiteSpace(request.ReferenceId)
            ? "DEMO-SIM-001"
            : request.ReferenceId.Trim();

        var errorMessage = string.IsNullOrWhiteSpace(request.ErrorMessage)
            ? request.SystemName switch
            {
                IntegrationSystemName.FortnoxEkonomi =>
                    "Simulerat fel: Fortnox API svarade HTTP 503 Service Unavailable (tillfällig rate limit). Redo för återförsök.",
                IntegrationSystemName.KmaPlattform =>
                    "Simulerat fel: KMA-webhook timeout efter 10 000 ms (HTTP 504 Gateway Timeout). Redo för återförsök.",
                IntegrationSystemName.TransportApi =>
                    "Simulerat fel: Transport-API (nShift) returnerade HTTP 502 Bad Gateway. Redo för återförsök.",
                _ =>
                    "Simulerat fel: Extern AI-endpoint svarade HTTP 429 Too Many Requests. Föll tillbaka till lokal hybridmotor."
            }
            : request.ErrorMessage.Trim();

        var payloadJson = JsonSerializer.Serialize(new
        {
            simulated = true,
            system = request.SystemName,
            eventType,
            referenceId,
            triggeredAtUtc = now
        }, PayloadSerializerOptions);

        var log = new IntegrationSyncLog
        {
            SystemName = request.SystemName,
            EventType = eventType,
            ReferenceId = referenceId,
            Status = IntegrationSyncStatus.Misslyckad,
            Attempts = 1,
            PayloadJson = payloadJson,
            ResponseMessage = errorMessage,
            CreatedAt = now,
            LastAttemptAt = now
        };

        _db.IntegrationSyncLogs.Add(log);
        await _db.SaveChangesAsync(cancellationToken);
        return log.ToDto();
    }

    public async Task<IntegrationSyncLogDto> RetryLogAsync(
        int logId,
        CancellationToken cancellationToken = default)
    {
        var log = await _db.IntegrationSyncLogs
            .FirstOrDefaultAsync(l => l.Id == logId, cancellationToken)
            ?? throw new NotFoundException($"Integrationslogg med ID {logId} hittades inte.");

        if (log.Status == IntegrationSyncStatus.Synkad)
        {
            // Re-dispatching an already synced job would book a duplicate voucher in the external system.
            throw new BusinessRuleException(
                $"Händelsen {log.EventType} ({log.ReferenceId}) är redan synkad och behöver inte skickas igen.");
        }

        log.Attempts += 1;
        log.LastAttemptAt = DateTime.UtcNow;

        if (log.SystemName == IntegrationSystemName.FortnoxEkonomi && log.EventType == "ProjectEconomySync")
        {
            // A project summary is a snapshot: re-sending the stored payload would overwrite
            // Fortnox with outdated figures, so retries always send the current figures.
            var project = await _db.Projects
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.Code == log.ReferenceId, cancellationToken);
            if (project is not null)
            {
                log.PayloadJson = JsonSerializer.Serialize(
                    await BuildProjectEconomyPayloadAsync(project, cancellationToken),
                    PayloadSerializerOptions);
            }
        }

        if (_adapters.TryGetValue(log.SystemName, out var adapter))
        {
            var result = await adapter.DispatchAsync(
                log.EventType,
                log.ReferenceId,
                log.PayloadJson,
                isRetry: true,
                cancellationToken);

            log.Status = result.Success ? IntegrationSyncStatus.Synkad : IntegrationSyncStatus.Misslyckad;
            log.ResponseMessage = result.ResponseMessage;
        }
        else
        {
            log.Status = IntegrationSyncStatus.Synkad;
            log.ResponseMessage = $"Återförsök #{log.Attempts} lyckades för {log.EventType} ({log.ReferenceId}).";
        }

        await _db.SaveChangesAsync(cancellationToken);
        return log.ToDto();
    }

    public async Task<IntegrationSyncLogDto> SyncProjectEconomyAsync(
        int projectId,
        CancellationToken cancellationToken = default)
    {
        var project = await _db.Projects
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken)
            ?? throw new NotFoundException($"Projekt med ID {projectId} hittades inte.");

        var payload = await BuildProjectEconomyPayloadAsync(project, cancellationToken);

        return await EnqueueAndDispatchAsync(
            IntegrationSystemName.FortnoxEkonomi,
            "ProjectEconomySync",
            project.Code,
            payload,
            cancellationToken);
    }

    private async Task<object> BuildProjectEconomyPayloadAsync(
        Project project,
        CancellationToken cancellationToken)
    {
        var economy = await _economyCalculator.ComputeForProjectAsync(project.Id, cancellationToken);

        return new
        {
            projectId = project.Id,
            projectCode = project.Code,
            projectName = project.Name,
            customer = project.Customer,
            budgetSek = economy.BudgetSek,
            reservedSek = economy.ReservedSek,
            spentSek = economy.SpentSek,
            returnedSek = economy.ReturnedSek,
            netCostSek = economy.NetCostSek,
            remainingBudgetSek = economy.RemainingBudgetSek,
            syncedAtUtc = DateTime.UtcNow
        };
    }

    public AiConfigResponseDto GetAiConfig() => _aiConfigStore.GetPublicConfig();

    public async Task<AiConfigResponseDto> UpdateAiConfigAsync(
        UpdateAiConfigRequest request,
        CancellationToken cancellationToken = default)
    {
        var updated = _aiConfigStore.Update(request);

        var modeSummary = updated.IsLiveLlmEnabled
            ? $"Live LLM ({updated.ProviderName} / {updated.Model}, {updated.DataResidency})"
            : "Hybrid Lokal (Deterministisk regelmotor)";

        await LogDirectSyncAsync(
            IntegrationSystemName.AiTjanst,
            "AiConfigUpdated",
            updated.PresetId,
            new
            {
                presetId = updated.PresetId,
                providerName = updated.ProviderName,
                baseUrl = updated.BaseUrl,
                model = updated.Model,
                hasApiKey = updated.HasApiKey,
                dataResidency = updated.DataResidency,
                timeoutSeconds = updated.TimeoutSeconds,
                isLiveLlmEnabled = updated.IsLiveLlmEnabled
            },
            IntegrationSyncStatus.Synkad,
            $"AI-konfiguration uppdaterad till {modeSummary}.",
            cancellationToken);

        return updated;
    }

    public Task<AiConnectionTestResultDto> TestAiConnectionAsync(CancellationToken cancellationToken = default)
        => _aiReviewProvider.TestConnectionAsync(cancellationToken);
}
