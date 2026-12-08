# ByggKMA — Systemarkitektur & Teknisk Design

> **Plattform:** ByggKMA Lager, Logistik, AI-Granskning & Ekonomi  
> **Arkitekturstil:** Modulär Clean Architecture (.NET 10 + EF Core + React/TypeScript)  
> **Domän:** Svensk bygg- och anläggningsentreprenad (Kvalitet, Miljö, Arbetsmiljö + Materialförsörjning)

---

## 1. Översikt & Utbyggnad av Befintlig KMA-plattform

ByggKMA är utformat som en **modulär vertikal tillbyggnad** på en befintlig webbaserad KMA-plattform (Kvalitet, Miljö och Arbetsmiljö) för bygg- och anläggningsföretag. I stället för att skapa ett isolerat lagersystem anknyter material-, plock-, transport- och ekonomiflöden direkt till befintliga byggprojekt (`Project`) och KMA-kontrollpunkter (`KmaCheckItem`).

### Kärnprinciper
1. **KMA som förstaklassmedborgare i logistiken:** Varje lagerartikel bär miljöklassning (`Inomhus` / `Utomhus` / `Alla`), miljöcertifiering (`BASTA`, `SundaHus A/B`), säkerhetsdatablad (SDB) samt krav på skyddsutrustning (PPE). När material väljs till ett byggprojekt valideras både teknisk kompatibilitet och KMA-efterlevnad automatiskt.
2. **Deterministisk + AI-driven Hybridgranskning:** Plocklistor granskas av en hybridmotor som kombinerar deterministiska domänregler (`AccessoryRule`, dimensionskontroll, miljöklass, lagersaldo, budget, KMA/SDB/PPE) med valfri live LLM-granskning. Alla förslag hanteras **Human-in-the-Loop** (1-klicksåtgärd `Åtgärdad` eller motiverad avvisning `Ignorerad`).
3. **Spårbar lagerbokföring (Append-Only Ledger):** Varje lagerförändring (`Inleverans`, `Reservation`, `Uttag`, `Retur`, `Justering`) skrivs till `StockMovement` för full ekonomisk och fysisk spårbarhet per projekt och plocklista.
4. **Outbox-mönster för externa integrationer:** Kommunikation mot `Fortnox Ekonomi`, `KMA-plattform`, `Transport-API` och `AI-tjänst` loggas i `IntegrationSyncLog` med stöd för återförsök (`retry`) och felisolering.

### Systemöversikt (Arkitekturdiagram)

```mermaid
flowchart TB
    subgraph Client["Frontend (React 19 + TypeScript + Vite + Tailwind)"]
        UI["ByggKMA Webbapp\nDashboard | Projekt & KMA | Lager | Plock & AI | Transport | Ekonomi | Integrationer"]
        ApiClient["Typed API Client\nsrc/lib/api.ts + src/types/api.ts"]
        UI --> ApiClient
    end

    subgraph ApiLayer["ByggKMA.Api (.NET 10 Web API :5055)"]
        Controllers["REST Controllers (/api/*)\nCamelCase JSON + String Enums + ProblemDetails"]
        OpenApi["OpenAPI / Health / CORS (:5173)"]
    end

    subgraph AppLayer["ByggKMA.Application"]
        KmaSvc["Befintlig KMA-kärna\nProject & KmaCheck Services"]
        WarehouseSvc["Lager & Plockmodul\nArticle, Picklist, StockLedger, Returns"]
        AiEngine["Hybrid AI-granskningsmotor\nRegelmotor + AI-provider + 1-klicksåtgärder"]
        LogisticsSvc["Transport & Ekonomimodul\nTransportOrder, Economy & CSV Export"]
        IntegrationSvc["Outbox & Integrationskoordinator\nQueue / Dispatch / Retry"]
    end

    subgraph DomainLayer["ByggKMA.Domain (Noll externa beroenden)"]
        Entities["10 Domänentiteter & Svenska Enums\nAffärsregler & Invarianter"]
    end

    subgraph InfraLayer["ByggKMA.Infrastructure"]
        EfCore["ByggKmaDbContext (EF Core)\nSQLite (Dev/Demo) -> SQL Server / PostgreSQL"]
        AiAdapter["IAiReviewProvider + IAiConfigurationStore\nHybrid Lokal <-> Mistral AI (EU) | Ollama On-prem | Azure Sweden"]
        ExtAdapters["Externa Adapters (Outbox)\nFortnox | KMA-Webhook | nShift/Transport"]
    end

    ApiClient -- "HTTP/JSON (/api/*)" --> Controllers
    Controllers --> KmaSvc
    Controllers --> WarehouseSvc
    Controllers --> AiEngine
    Controllers --> LogisticsSvc
    Controllers --> IntegrationSvc

    KmaSvc --> DomainLayer
    WarehouseSvc --> DomainLayer
    AiEngine --> DomainLayer
    LogisticsSvc --> DomainLayer
    IntegrationSvc --> DomainLayer

    InfraLayer --> AppLayer
    InfraLayer --> DomainLayer
    WarehouseSvc -.-> IntegrationSvc
    LogisticsSvc -.-> IntegrationSvc
    AiEngine -.-> AiAdapter
    IntegrationSvc -.-> ExtAdapters
```

---

## 2. Lösningsstruktur (Clean Architecture)

```text
c:\Users\elias\OneDrive\Desktop\New folder\
├── docs/
│   ├── ARCHITECTURE.md               # Systemarkitektur, ER-diagram, produktionsplan
│   └── API_CONTRACT.md               # Exakt REST-kontrakt mellan Backend och Frontend
├── backend/
│   ├── ByggKMA.sln
│   ├── ByggKMA.Domain/               # Entiteter, Enums, domänkonstanter (inga NuGet-beroenden)
│   ├── ByggKMA.Application/          # DTOs, tjänstegränssnitt, applikationslogik, Hybrid AI-motor
│   ├── ByggKMA.Infrastructure/       # EF Core DbContext, SQLite, Seed-data, externa adapters
│   ├── ByggKMA.Api/                  # Controllers, DI, Kestrel (:5055), CORS (:5173), OpenAPI
│   └── ByggKMA.Tests/                # xUnit enhets- och integrationstester (WebApplicationFactory)
└── frontend/
    ├── vite.config.ts                # Port 5173 + proxy /api -> http://localhost:5055
    └── src/
        ├── types/api.ts              # 1:1 TypeScript-typer mot API_CONTRACT.md
        └── lib/api.ts                # Typad API-klient för alla endpoints
```

### Beroenderegler
- `ByggKMA.Domain` beror inte på något annat projekt.
- `ByggKMA.Application` beror endast på `ByggKMA.Domain`.
- `ByggKMA.Infrastructure` beror på `ByggKMA.Application` och `ByggKMA.Domain`.
- `ByggKMA.Api` beror på `ByggKMA.Application` och `ByggKMA.Infrastructure` (composition root).
- `ByggKMA.Tests` beror på `ByggKMA.Api`, `ByggKMA.Application`, `ByggKMA.Infrastructure` och `ByggKMA.Domain`.

---

## 3. Domänmodell & ER-Diagram

```mermaid
erDiagram
    Project ||--o{ KmaCheckItem : "har KMA-kontroller"
    Project ||--o{ Picklist : "beställer via"
    Project ||--o{ TransportOrder : "tar emot"

    Article ||--o{ PicklistItem : "ingår i"
    Article ||--o{ StockMovement : "bokförs i"
    Article ||--o{ AccessoryRule : "är källartikel (sourceArticleId)"
    Article ||--o{ AccessoryRule : "är tillbehör (requiredArticleId)"
    Article ||--o{ AiReviewFinding : "targetArticleId"
    Article ||--o{ AiReviewFinding : "replacementArticleId"

    Picklist ||--o{ PicklistItem : "innehåller rader"
    Picklist ||--o{ AiReviewFinding : "granskas med"
    Picklist ||--o{ StockMovement : "genererar lagerrörelser"
    Picklist ||--o{ TransportOrder : "levereras med"

    Project {
        int id PK
        string code UK "t.ex. PRJ-2026-01"
        string name
        string customer
        string siteAddress
        string environmentType "Inomhus | Utomhus | MarkAnlaggning | Blandat"
        string kmaStatus "Godkand | Pagar | AtgardKravs"
        string kmaRequirements
        decimal budgetSek
        string status "Planerad | Aktiv | Pausad | Avslutad"
    }

    KmaCheckItem {
        int id PK
        int projectId FK
        string category "Kvalitet | Miljo | Arbetsmiljo"
        string title
        string status "Godkand | Pagar | AtgardKravs"
        string responsible
        datetime updatedAt
        string linkedSafetyDoc
    }

    Article {
        int id PK
        string sku UK
        string name
        string category
        string unit
        decimal unitPriceSek
        decimal weightKg
        decimal stockQuantity
        decimal reservedQuantity
        decimal minStockLevel
        string shelfLocation
        string environmentClass "Inomhus | Utomhus | Alla"
        string dimensionMm "nullable t.ex. 32mm eller 13mm"
        string ecoCertification "BASTA | SundaHus A | SundaHus B | Ej krav"
        bool requiresSafetyDataSheet
        string safetyDataSheetCode
        bool requiresPpe
        string recommendedPpeSku
        bool isActive
    }

    AccessoryRule {
        int id PK
        int sourceArticleId FK
        int requiredArticleId FK
        string ruleType "ObligatorisktTillbehor | RekommenderatTillbehor | Inkompatibel | Skyddsutrustning"
        decimal quantityRatio "t.ex. 0.1 = 1 st per 10"
        decimal minQuantity
        string description
        bool isActive
    }

    Picklist {
        int id PK
        string picklistNumber UK "t.ex. PL-2026-001"
        int projectId FK
        string title
        string createdBy
        string status "Utkast | AiGranskad | Godkand | UnderPlock | Packad | Skickad | Levererad"
        datetime neededByDate
        string notes
        decimal totalWeightKg
        decimal totalCostSek
        string aiReviewStatus "EjGranskad | AvvikelserHittade | Godkand"
        datetime lastAiReviewedAt
        datetime createdAt
    }

    PicklistItem {
        int id PK
        int picklistId FK
        int articleId FK
        decimal requestedQuantity
        decimal pickedQuantity
        decimal returnedQuantity
        decimal unitPriceSnapshotSek
        string shelfLocationSnapshot
        string notes
    }

    AiReviewFinding {
        int id PK
        int picklistId FK
        string reviewRunId
        string severity "Kritisk | Varning | Forslag"
        string category "SaknatTillbehor | Dimensionskrock | Miljoklassning | KmaSakerhet | Lagersaldo | Budget"
        string source "Regelmotor | AI-modell | Hybrid"
        string title
        string explanation
        string suggestedActionType "ADD_ARTICLE | REPLACE_ARTICLE | ADJUST_QTY | INFO_ONLY"
        int targetArticleId FK
        int replacementArticleId FK
        decimal suggestedQuantity
        decimal confidence
        string resolutionStatus "Oppen | Atgardad | Ignorerad"
        string resolutionNote
        string resolvedBy
        datetime resolvedAt
    }

    StockMovement {
        int id PK
        int articleId FK
        int picklistId FK "nullable"
        string movementType "Inleverans | Reservation | Uttag | Retur | Justering"
        decimal quantityDelta "fysiskt saldo"
        decimal reservedDelta "reserverat"
        decimal resultingStock
        decimal unitCostSek
        string performedBy
        string note
        datetime createdAt
    }

    TransportOrder {
        int id PK
        string transportNumber UK "t.ex. TR-2026-001"
        int picklistId FK
        int projectId FK
        string vehicleName
        decimal vehicleMaxWeightKg
        string driverName
        datetime plannedDate
        string deliveryAddress
        string status "Planerad | Lastad | UnderTransport | Levererad"
        decimal totalWeightKg
        string recipientSignature
        datetime deliveredAt
    }

    IntegrationSyncLog {
        int id PK
        string systemName "Fortnox Ekonomi | KMA-plattform | Transport-API | AI-tjanst"
        string eventType
        string referenceId
        string status "Koad | Synkad | Misslyckad"
        int attempts
        string payloadJson
        string responseMessage
        datetime createdAt
        datetime lastAttemptAt
    }
```

> **Obs om svenska tecken i API-kontraktet:** ER-diagrammet ovan använder ASCII-kommentarer för Mermaid-kompatibilitet. Exakta JSON-strängvärden inklusive `å/ä/ö` (t.ex. `"Godkänd"`, `"ÅtgärdKrävs"`, `"Miljö"`, `"SaknatTillbehör"`, `"Köad"`) definieras normativt i [API_CONTRACT.md](API_CONTRACT.md) och i `ByggKMA.Domain.Enums`.

---

## 4. Affärsflöden & Domäninvarianter

### 4.1 Plocklistans livscykel & Lagerbokföring

```mermaid
stateDiagram-v2
    [*] --> Utkast : Skapa plocklista
    Utkast --> AiGranskad : Kör Hybrid AI-granskning
    AiGranskad --> AiGranskad : Åtgärda (1-klick) / Ignorera avvikelse
    Utkast --> Godkänd : Godkänn (utan kritiska avvikelser)
    AiGranskad --> Godkänd : Godkänn -> Reserverar lagersaldo
    Godkänd --> UnderPlock : Lagergolv startar plock (pick-progress)
    UnderPlock --> Packad : Plock klart & packat
    Packad --> Skickad : Utleverans -> Drar saldo + Köar Fortnox & KMA-synk
    Skickad --> Levererad : Kvitterad leverans (TransportOrder)
    Levererad --> Levererad : Retur från byggarbetsplats -> Återför saldo + Fortnox kredit
```

### Viktiga lager- och ekonomiinvarianter
- **Tillgängligt saldo:** `availableQuantity = stockQuantity - reservedQuantity`.
- **Reservation (`Godkänd`):** Ökar `Article.reservedQuantity` med `requestedQuantity` och skriver en `StockMovement` av typ `Reservation` med `quantityDelta = 0` och `reservedDelta = +requestedQuantity` (inget lämnar hyllan).
- **Packning (`Packad`):** Plockade antal är det som skickas. En rad med `pickedQuantity = 0` är inte plockad; den fylls aldrig i automatiskt (utom när listan packas direkt från `Godkänd` utan plockläge, då packas allt som beställt).
- **Uttag (`Skickad`):** Minskar `Article.stockQuantity` med `pickedQuantity`, släpper hela reservationen (`reservedQuantity -= requestedQuantity`), skriver `StockMovement` av typ `Uttag` (`reservedDelta = -requestedQuantity`) eller, för en rad där inget plockades, en `Reservation` med `reservedDelta = -requestedQuantity`, samt skapar Outbox-poster mot `Fortnox Ekonomi` (kostnadsverifikation) och `KMA-plattform` (levererade SDB/miljökrav). Summan av `quantityDelta` respektive `reservedDelta` i historiken stämmer därmed med artikelns saldo och reserverade antal.
- **Vikt och kostnad på listan:** Beställt antal fram till `Packad`, därefter plockat antal (`PicklistQuantities`).
- **Retur från byggarbetsplats (`/returns`):** Validerar `returnQuantity <= pickedQuantity - returnedQuantity`, ökar `Article.stockQuantity`, uppdaterar `PicklistItem.returnedQuantity`, skriver `StockMovement` av typ `Retur` och skapar kreditsynk i `Fortnox Ekonomi`.
- **Ekonomiberäkning:**
  - `reservedSek`: summa av aktiva godkända/plockade/packade plocklistor före utleverans.
  - `spentSek`: bruttovärde av `Uttag` kopplade till projektet.
  - `returnedSek`: värde av `Retur` kopplade till projektet.
  - `netCostSek = spentSek - returnedSek`.
  - `remainingBudgetSek = budgetSek - netCostSek - reservedSek`.

### 4.2 Hybrid AI-Granskningsmotor

Granskningsmotorn arbetar i två steg för hög precision, förklarbarhet och driftssäkerhet:
1. **Deterministisk regelmotor (`Regelmotor`):**
   - `SaknatTillbehör` / `KmaSäkerhet`: Evaluerar `AccessoryRule` (`ObligatorisktTillbehör`, `RekommenderatTillbehör`, `Inkompatibel`, `Skyddsutrustning`) med beräknad kvot (`Math.Max(minQuantity, Math.Ceiling(sourceQty * quantityRatio))`).
   - `Dimensionskrock`: Jämför `dimensionMm` mellan rör, kopplingar, reglar, skivor och fästdon i samma plocklista (t.ex. 32 mm PEM-rör kombinerat med 25 mm koppling).
   - `Miljöklassning`: Kontrollerar `Article.environmentClass` mot `Project.environmentType` (t.ex. artikel för `Inomhus` på ett `Utomhus`- eller `MarkAnlaggning`-projekt) samt `ecoCertification` mot projektets `kmaRequirements` (t.ex. krav på `BASTA` eller `SundaHus A`).
   - `KmaSäkerhet`: Flaggor när artiklar med `requiresSafetyDataSheet` eller `requiresPpe` saknar rekommenderad skyddsutrustning (`recommendedPpeSku`) eller öppen KMA-kontrollpunkt.
   - `Lagersaldo`: Kontrollerar `requestedQuantity > availableQuantity` och föreslår `ADJUST_QTY` eller inköpsvarning.
   - `Budget`: Kontrollerar om plocklistan får projektet att närma sig (>85%) eller överskrida `budgetSek`.
2. **Pluggbar Live LLM-förstärkning (`AI-modell` / `Hybrid`, EU & On-prem):**
   - Bakom `IAiReviewProvider` + trådsäker `IAiConfigurationStore` (`AiRuntimeConfigurationStore`) stöds fem färdiga presets utan omstart (via UI eller miljövariabler):
     - **`local-hybrid`**: 100 % lokal deterministisk regelmotor (ingen extern dataöverföring).
     - **`mistral-eu`**: **Mistral AI (EU / Paris, Frankrike)** (`https://api.mistral.ai/v1`, t.ex. `mistral-small-latest` / `ministral-8b-latest`) — europeisk GDPR-kompatibel leverantör.
     - **`ollama-local`**: **Lokal Ollama (on-prem utan API-nyckel)** (`http://localhost:11434/v1`, t.ex. `mistral-small3.1`, `mistral:7b`, `gemma3:12b`, `qwen3:8b`) med automatisk modellsökning via `/v1/models` och 60 s lokal timeout.
     - **`azure-se`**: **Azure OpenAI (Sweden Central)** för svensk molnregion och företags-DPA.
     - **`openai-compatible`**: Valfri OpenAI-kompatibel endpoint (LM Studio, vLLM, OpenAI, Gemini).
   - **Härdad JSON-parsning & hallucinationsskydd:** Svarsparson strippar automatiskt `<think>...</think>`-resonemangsblock (t.ex. Qwen3/Mistral reasoning), markdown-kodblock (` ```json `) och eventuell fritext, samt validerar samtliga returnerade `articleId` strikt mot aktiv artikelkatalog i SQL-databasen.
   - Resultaten slås samman och dedupliceras mot regelmotorns fynd (`source = "Hybrid"` eller `"AI-modell"`). Om extern AI-tjänst saknas eller inte svarar faller motorn sömlöst tillbaka till `Hybrid Lokal` utan driftstopp.

---

## 5. Produktionsplan & Utbytbara Integrationspunkter (Swap Points)

Lösningen är byggd med tydliga gränssnitt (Dependency Inversion) så att varje demo-/utvecklingskomponent kan bytas mot produktionsinfrastruktur via DI och konfiguration utan ändringar i domänlogik eller frontend.

| Område | Demo / Lokal Implementation | Produktionsmål | Exakt Swap Point i Kodbasen |
|---|---|---|---|
| **Databas** | SQLite (`byggkma.db`) via `Microsoft.EntityFrameworkCore.Sqlite` | Azure SQL / SQL Server eller PostgreSQL | `ByggKMA.Infrastructure` DI-registrering (`UseSqlite` → `UseSqlServer` / `UseNpgsql`) + EF Core Migrations på `ByggKmaDbContext`. |
| **Autentisering & RBAC** | Demokontext / `performedBy`-fält i requests | Microsoft Entra ID (OIDC/JWT Bearer) + Roller (`Platschef`, `Lagerarbetare`, `KmaAnsvarig`, `Ekonomi`, `Admin`) | Lägg till `AddAuthentication(JwtBearerDefaults)` & `AddAuthorization()` i `ByggKMA.Api/Program.cs`, ersätt `performedBy` med `ICurrentUserService` som läser `ClaimsPrincipal`. |
| **Fortnox Ekonomi** | Simulerad Outbox-adapter som sparar verifikations-JSON i `IntegrationSyncLog` | Live Fortnox REST API v3 (OAuth2 Client Credentials / Refresh Token, `/vouchers` & `/projects`) | Implementera `IExternalIntegrationAdapter` (`FortnoxIntegrationAdapter`) + bakgrundsjobb (`BackgroundService` / Hangfire / MassTransit) som pollar `IntegrationSyncLog` med status `Köad`. |
| **KMA-plattform** | Intern domänmodell + Outbox-logg för händelser | Webhook / Azure Service Bus mot kundens befintliga KMA-svit (t.ex. SmartDok, Next, Dalux, eget KMA) | Byt `KmaIntegrationAdapter` bakom `IExternalIntegrationAdapter` för att skicka signerade webhooks med SDB-referenser och leveranskvittenser. |
| **Transport-API** | Simulerad bokning & leveransstatus i `TransportOrder` + Outbox | nShift (Unifaun) / Bring / DHL / åkeriets TMS-API | Implementera `NShiftTransportAdapter` bakom `IExternalIntegrationAdapter` för fraktsedlar, EDI och GPS-spårning. |
| **AI-Granskning** | Deterministisk regelmotor (`Hybrid Lokal`) + pluggbar live-adapter (`Mistral EU`, `Ollama on-prem`, `Azure Sweden`, `OpenAI-kompatibel`) | Mistral AI (EU/Paris), Azure OpenAI (Sweden Central) eller intern on-prem Ollama/vLLM med Structured Outputs | Byt modell live via `PUT /api/integrations/ai-config` (eller sätt `AI_PRESET`, `MISTRAL_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`) bakom `IAiReviewProvider` + `IAiConfigurationStore`. |

### Säkerhet, Spårbarhet & Drift i Produktion
- **Idempotens:** Alla Outbox-händelser i `IntegrationSyncLog` bär `eventType` + `referenceId`, vilket möjliggör idempotenta anrop mot Fortnox och Transport-API vid retry.
- **Observability:** Redo för OpenTelemetry (traces för AI-granskning och Outbox-flöden) samt strukturerad loggning (Serilog).
- **Miljökonfiguration:** Alla känsliga nycklar (`ConnectionStrings`, `AiProvider`, `Fortnox`) läses via .NET Configuration / Azure Key Vault och checkas aldrig in i git.
