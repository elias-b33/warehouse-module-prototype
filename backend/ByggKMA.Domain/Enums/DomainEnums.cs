using System.Text.Json.Serialization;

namespace ByggKMA.Domain.Enums;

public enum EnvironmentType
{
    Inomhus,
    Utomhus,
    MarkAnlaggning,
    Blandat
}

public enum ProjectStatus
{
    Planerad,
    Aktiv,
    Pausad,
    Avslutad
}

public enum KmaStatus
{
    Godkänd,
    Pågår,
    ÅtgärdKrävs
}

public enum KmaCategory
{
    Kvalitet,
    Miljö,
    Arbetsmiljö
}

public enum KmaCheckStatus
{
    Godkänd,
    Pågår,
    ÅtgärdKrävs
}

public enum ArticleEnvironmentClass
{
    Inomhus,
    Utomhus,
    Alla
}

public enum EcoCertification
{
    BASTA,
    [JsonStringEnumMemberName("SundaHus A")]
    SundaHusA,
    [JsonStringEnumMemberName("SundaHus B")]
    SundaHusB,
    [JsonStringEnumMemberName("Ej krav")]
    EjKrav
}

public enum AccessoryRuleType
{
    ObligatorisktTillbehör,
    RekommenderatTillbehör,
    Inkompatibel,
    Skyddsutrustning
}

public enum PicklistStatus
{
    Utkast,
    AiGranskad,
    Godkänd,
    UnderPlock,
    Packad,
    Skickad,
    Levererad
}

public enum AiReviewStatus
{
    EjGranskad,
    AvvikelserHittade,
    Godkänd
}

public enum FindingSeverity
{
    Kritisk,
    Varning,
    Förslag
}

public enum FindingCategory
{
    SaknatTillbehör,
    Dimensionskrock,
    Miljöklassning,
    KmaSäkerhet,
    Lagersaldo,
    Budget
}

public enum FindingSource
{
    Regelmotor,
    [JsonStringEnumMemberName("AI-modell")]
    AiModell,
    Hybrid
}

public enum SuggestedActionType
{
    ADD_ARTICLE,
    REPLACE_ARTICLE,
    ADJUST_QTY,
    INFO_ONLY
}

public enum FindingResolutionStatus
{
    Öppen,
    Åtgärdad,
    Ignorerad
}

public enum StockMovementType
{
    Inleverans,
    Reservation,
    Uttag,
    Retur,
    Justering
}

public enum TransportStatus
{
    Planerad,
    Lastad,
    UnderTransport,
    Levererad
}

public enum IntegrationSystemName
{
    [JsonStringEnumMemberName("Fortnox Ekonomi")]
    FortnoxEkonomi,
    [JsonStringEnumMemberName("KMA-plattform")]
    KmaPlattform,
    [JsonStringEnumMemberName("Transport-API")]
    TransportApi,
    [JsonStringEnumMemberName("AI-tjänst")]
    AiTjanst
}

public enum IntegrationSyncStatus
{
    Köad,
    Synkad,
    Misslyckad
}
