# ByggKMA — REST API Contract

> **Base URL (Backend):** `http://localhost:5055`  
> **Frontend Dev Proxy:** `http://localhost:5173/api/*` → `http://localhost:5055/api/*`  
> **Serialization:** `application/json; charset=utf-8`, `camelCase` property names, **string enums** (exakta värden nedan), ISO-8601 UTC-datum (`2026-04-15T08:30:00Z`). Alla tider skickas med `Z`; inskickade tider utan tidszon tolkas som UTC. Gränssnittet visar alla tider i svensk tid (`Europe/Stockholm`), oavsett webbläsarens tidszon.  
> **Error Format:** RFC 7807 `application/problem+json` (`title`, `status`, `detail`, optional `errors`).

Detta kontrakt är **1:1 synkroniserat** med:
- Backend enums & entiteter i `backend/ByggKMA.Domain`
- Frontend TypeScript-typer i `frontend/src/types/api.ts`
- Frontend API-klient i `frontend/src/lib/api.ts`

---

## 1. String Enums (Normativa värden)

| Enum | Tillåtna JSON-strängvärden |
|---|---|
| `EnvironmentType` | `"Inomhus"` \| `"Utomhus"` \| `"MarkAnlaggning"` \| `"Blandat"` |
| `ProjectStatus` | `"Planerad"` \| `"Aktiv"` \| `"Pausad"` \| `"Avslutad"` |
| `KmaStatus` | `"Godkänd"` \| `"Pågår"` \| `"ÅtgärdKrävs"` |
| `KmaCategory` | `"Kvalitet"` \| `"Miljö"` \| `"Arbetsmiljö"` |
| `KmaCheckStatus` | `"Godkänd"` \| `"Pågår"` \| `"ÅtgärdKrävs"` |
| `ArticleEnvironmentClass` | `"Inomhus"` \| `"Utomhus"` \| `"Alla"` |
| `EcoCertification` | `"BASTA"` \| `"SundaHus A"` \| `"SundaHus B"` \| `"Ej krav"` |
| `AccessoryRuleType` | `"ObligatorisktTillbehör"` \| `"RekommenderatTillbehör"` \| `"Inkompatibel"` \| `"Skyddsutrustning"` |
| `PicklistStatus` | `"Utkast"` \| `"AiGranskad"` \| `"Godkänd"` \| `"UnderPlock"` \| `"Packad"` \| `"Skickad"` \| `"Levererad"` |
| `AiReviewStatus` | `"EjGranskad"` \| `"AvvikelserHittade"` \| `"Godkänd"` |
| `FindingSeverity` | `"Kritisk"` \| `"Varning"` \| `"Förslag"` |
| `FindingCategory` | `"SaknatTillbehör"` \| `"Dimensionskrock"` \| `"Miljöklassning"` \| `"KmaSäkerhet"` \| `"Lagersaldo"` \| `"Budget"` |
| `FindingSource` | `"Regelmotor"` \| `"AI-modell"` \| `"Hybrid"` |
| `SuggestedActionType` | `"ADD_ARTICLE"` \| `"REPLACE_ARTICLE"` \| `"ADJUST_QTY"` \| `"INFO_ONLY"` |
| `FindingResolutionStatus` | `"Öppen"` \| `"Åtgärdad"` \| `"Ignorerad"` |
| `StockMovementType` | `"Inleverans"` \| `"Reservation"` \| `"Uttag"` \| `"Retur"` \| `"Justering"` |
| `TransportStatus` | `"Planerad"` \| `"Lastad"` \| `"UnderTransport"` \| `"Levererad"` |
| `IntegrationSystemName` | `"Fortnox Ekonomi"` \| `"KMA-plattform"` \| `"Transport-API"` \| `"AI-tjänst"` |
| `IntegrationSyncStatus` | `"Köad"` \| `"Synkad"` \| `"Misslyckad"` |

---

## 2. System & Hälsokontroll

### `GET /health`
- **Response `200 OK`:**
```json
{
  "status": "Healthy",
  "service": "ByggKMA.Api",
  "timestamp": "2026-04-15T08:00:00Z"
}
```

---

## 3. Dashboard

### `GET /api/dashboard`
Hämtar samlade KPI:er, AI-besparingsstatistik, lagersaldovarningar, projektbudgetöversikt och senaste händelser.

- **Response `200 OK` (`DashboardDto`):**
```json
{
  "kpis": {
    "activeProjects": 3,
    "openPicklists": 4,
    "picklistsAwaitingAiReview": 1,
    "openCriticalFindings": 2,
    "lowStockArticleCount": 3,
    "plannedTransports": 2,
    "totalBudgetSek": 1650000,
    "totalReservedSek": 64200,
    "totalSpentSek": 312500,
    "totalReturnedSek": 14800,
    "pendingSyncJobs": 1,
    "failedSyncJobs": 1
  },
  "aiSavings": {
    "totalReviewsRun": 8,
    "totalFindingsDetected": 19,
    "findingsApplied": 12,
    "findingsDismissed": 3,
    "criticalIssuesPrevented": 6,
    "estimatedPreventedErrorsSek": 84500,
    "estimatedSavedHours": 14.5
  },
  "lowStockAlerts": [
    {
      "articleId": 7,
      "sku": "SKR-GIPS-35",
      "name": "Gipsskruv 3,9x35mm (1000-pack)",
      "category": "Fästdon",
      "shelfLocation": "B-02-01",
      "stockQuantity": 14,
      "reservedQuantity": 6,
      "availableQuantity": 8,
      "minStockLevel": 15,
      "unit": "fpk"
    }
  ],
  "projectBudgets": [
    {
      "projectId": 1,
      "code": "PRJ-2026-01",
      "name": "Kv. Ekbacken Bostäder Etapp 2",
      "budgetSek": 650000,
      "reservedSek": 28500,
      "spentSek": 142000,
      "returnedSek": 6200,
      "netCostSek": 135800,
      "utilizationPercent": 25.3,
      "kmaStatus": "Godkänd"
    }
  ],
  "recentActivity": [
    {
      "id": "act-101",
      "type": "AiReview",
      "title": "AI-granskning av PL-2026-002",
      "description": "3 avvikelser identifierade (1 kritisk dimensionskrock)",
      "referenceId": "PL-2026-002",
      "actor": "Hybrid AI-motor",
      "timestamp": "2026-04-15T07:45:00Z",
      "severity": "Kritisk"
    }
  ],
  "recentPicklists": [
    {
      "id": 2,
      "picklistNumber": "PL-2026-002",
      "projectId": 2,
      "projectCode": "PRJ-2026-02",
      "projectName": "VA-omläggning Industrigatan",
      "title": "Markrör & kopplingar etapp 1",
      "createdBy": "Johan Lindqvist",
      "status": "AiGranskad",
      "neededByDate": "2026-04-18T06:00:00Z",
      "totalWeightKg": 486.5,
      "totalCostSek": 38900,
      "aiReviewStatus": "AvvikelserHittade",
      "itemCount": 5,
      "openFindingsCount": 3,
      "criticalFindingsCount": 1,
      "lastAiReviewedAt": "2026-04-15T07:45:00Z",
      "createdAt": "2026-04-14T13:20:00Z"
    }
  ]
}
```

---

## 4. Projekt & Befintlig KMA-modul

### `GET /api/projects`
- **Query Params (valfria):** `status?: ProjectStatus`, `search?: string`
- **Response `200 OK`:** `ProjectListItemDto[]`
```json
[
  {
    "id": 1,
    "code": "PRJ-2026-01",
    "name": "Kv. Ekbacken Bostäder Etapp 2",
    "customer": "Svea Bostadsutveckling AB",
    "siteAddress": "Ekbackevägen 14, Solna",
    "environmentType": "Inomhus",
    "kmaStatus": "Godkänd",
    "kmaRequirements": "SundaHus A eller BASTAgodkända material. SDB krävs för all kemi.",
    "budgetSek": 650000,
    "status": "Aktiv",
    "kmaApprovedCount": 4,
    "kmaTotalCount": 4,
    "kmaActionRequiredCount": 0,
    "picklistCount": 2,
    "reservedCostSek": 28500,
    "spentCostSek": 142000,
    "returnedCostSek": 6200,
    "netCostSek": 135800,
    "remainingBudgetSek": 485700
  }
]
```

### `GET /api/projects/{id}`
- **Response `200 OK` (`ProjectDetailDto`):** Alla fält från `ProjectListItemDto` plus:
  - `kmaChecks: KmaCheckItemDto[]`
  - `picklists: PicklistSummaryDto[]`
  - `transports: TransportOrderDto[]`

`KmaCheckItemDto`:
```json
{
  "id": 1,
  "projectId": 1,
  "category": "Arbetsmiljö",
  "title": "Skyddsutrustning och andningsskydd tillgängligt vid gipshantering",
  "status": "Godkänd",
  "responsible": "Anna Bergström",
  "updatedAt": "2026-04-12T10:15:00Z",
  "linkedSafetyDoc": "AMP-PRJ01-2026.pdf"
}
```

### `POST /api/projects/{id}/kma-checks`
Skapar en ny KMA-kontrollpunkt **eller** uppdaterar/växlar status på en befintlig (när `kmaCheckItemId` anges). Räknar om `Project.kmaStatus` automatiskt och skriver en händelse i `IntegrationSyncLog` för `KMA-plattform`.

- **Request Body (`UpsertKmaCheckRequest`):**
```json
{
  "kmaCheckItemId": null,
  "category": "Miljö",
  "title": "Verifiera BASTA-registrering för tätskikt",
  "status": "Pågår",
  "responsible": "Sara Holm",
  "linkedSafetyDoc": "SDB-TAT-04.pdf"
}
```
*(Vid toggle/uppdatering skickas `"kmaCheckItemId": 3` tillsammans med ny `"status"`, övriga fält är valfria.)*

- **Response `200 OK` (`KmaCheckMutationResponseDto`):**
```json
{
  "item": {
    "id": 11,
    "projectId": 1,
    "category": "Miljö",
    "title": "Verifiera BASTA-registrering för tätskikt",
    "status": "Pågår",
    "responsible": "Sara Holm",
    "updatedAt": "2026-04-15T09:10:00Z",
    "linkedSafetyDoc": "SDB-TAT-04.pdf"
  },
  "projectKmaStatus": "Pågår"
}
```

---

## 5. Lagerartiklar & Lagersaldobokföring

### `GET /api/articles`
- **Query Params (valfria):** `search?: string`, `category?: string`, `environmentClass?: ArticleEnvironmentClass`, `lowStockOnly?: boolean`, `includeInactive?: boolean`
- **Response `200 OK`:** `ArticleDto[]`
```json
[
  {
    "id": 1,
    "sku": "GIPS-STD-13",
    "name": "Gipsskiva Standard 13x900x2500mm",
    "category": "Skivmaterial",
    "unit": "st",
    "unitPriceSek": 119.0,
    "weightKg": 20.5,
    "stockQuantity": 240,
    "reservedQuantity": 40,
    "availableQuantity": 200,
    "minStockLevel": 60,
    "isLowStock": false,
    "shelfLocation": "A-01-01",
    "environmentClass": "Inomhus",
    "dimensionMm": "13mm",
    "ecoCertification": "BASTA",
    "requiresSafetyDataSheet": false,
    "safetyDataSheetCode": null,
    "requiresPpe": false,
    "recommendedPpeSku": null,
    "isActive": true
  }
]
```

### `POST /api/articles`
- **Request Body (`CreateArticleRequest`):**
```json
{
  "sku": "PEM-ROR-32",
  "name": "PEM-rör 32mm PN10 (rulle 50m)",
  "category": "Mark & VA",
  "unit": "rulle",
  "unitPriceSek": 1290.0,
  "weightKg": 16.0,
  "stockQuantity": 20,
  "minStockLevel": 5,
  "shelfLocation": "D-04-02",
  "environmentClass": "Utomhus",
  "dimensionMm": "32mm",
  "ecoCertification": "BASTA",
  "requiresSafetyDataSheet": false,
  "safetyDataSheetCode": null,
  "requiresPpe": false,
  "recommendedPpeSku": null,
  "performedBy": "Lagerchef"
}
```
- **Response `201 Created`:** `ArticleDto`

### `PUT /api/articles/{id}`
- **Request Body (`UpdateArticleRequest`):** Samma artikelmetadata som `CreateArticleRequest` plus `isActive: boolean` (exkl. direkt `stockQuantity`; lagersaldo ändras via `/restock`, plockuttag eller retur för revisionsspårbarhet, alternativt via valfri `stockAdjustmentDelta` som loggar `Justering`).
- **Response `200 OK`:** `ArticleDto`
- **`400 Bad Request`** om artikeln avaktiveras medan saldo är reserverat på godkända plocklistor, eller om `stockAdjustmentDelta` skulle ge ett saldo under det reserverade.

### `POST /api/articles/{id}/restock`
- **Request Body (`RestockArticleRequest`):**
```json
{
  "quantity": 50,
  "unitCostSek": 118.0,
  "performedBy": "Marcus Ek",
  "note": "Inleverans från Beijer Byggmaterial, följesedel #88412"
}
```
- **Response `200 OK` (`RestockResponseDto`):**
```json
{
  "article": { "...": "ArticleDto" },
  "movement": {
    "id": 42,
    "articleId": 1,
    "articleSku": "GIPS-STD-13",
    "articleName": "Gipsskiva Standard 13x900x2500mm",
    "unit": "st",
    "picklistId": null,
    "picklistNumber": null,
    "movementType": "Inleverans",
    "quantityDelta": 50,
    "reservedDelta": 0,
    "resultingStock": 290,
    "unitCostSek": 118.0,
    "performedBy": "Marcus Ek",
    "note": "Inleverans från Beijer Byggmaterial, följesedel #88412",
    "createdAt": "2026-04-15T09:15:00Z"
  }
}
```

`quantityDelta` är ändringen av det fysiska saldot och `reservedDelta` ändringen av reserverat antal:

| Typ | `quantityDelta` | `reservedDelta` |
| --- | --- | --- |
| `Reservation` vid godkännande | `0` | `+requestedQuantity` |
| `Reservation` vid utleverans av en rad där inget plockades | `0` | `-requestedQuantity` |
| `Uttag` | `-pickedQuantity` | `-requestedQuantity` (hela reservationen släpps) |
| `Inleverans`, `Retur`, `Justering` | ändringen | `0` |

### `GET /api/articles/movements`
- **Query Params (valfria):** `articleId?: number`, `picklistId?: number`, `movementType?: StockMovementType`, `take?: number` (default `50`)
- **Response `200 OK`:** `StockMovementDto[]`

---

## 6. Tillbehörs- & Domänregler (Regelmotor)

### `GET /api/accessory-rules`
- **Query Params (valfria):** `sourceArticleId?: number`, `activeOnly?: boolean`
- **Response `200 OK`:** `AccessoryRuleDto[]`
```json
[
  {
    "id": 1,
    "sourceArticleId": 1,
    "sourceArticleSku": "GIPS-STD-13",
    "sourceArticleName": "Gipsskiva Standard 13x900x2500mm",
    "requiredArticleId": 7,
    "requiredArticleSku": "SKR-GIPS-35",
    "requiredArticleName": "Gipsskruv 3,9x35mm (1000-pack)",
    "ruleType": "ObligatorisktTillbehör",
    "quantityRatio": 0.05,
    "minQuantity": 1,
    "description": "1 förpackning gipsskruv per 20 gipsskivor (minst 1 fpk).",
    "isActive": true
  }
]
```

### `POST /api/accessory-rules`
- **Request Body (`CreateAccessoryRuleRequest`):**
```json
{
  "sourceArticleId": 1,
  "requiredArticleId": 7,
  "ruleType": "ObligatorisktTillbehör",
  "quantityRatio": 0.05,
  "minQuantity": 1,
  "description": "1 förpackning gipsskruv per 20 gipsskivor.",
  "isActive": true
}
```
- **Response `201 Created`:** `AccessoryRuleDto`
- **`409 Conflict`** om en aktiv regel för samma artikelpar och regeltyp redan finns. **`400 Bad Request`** om både `quantityRatio` och `minQuantity` är 0 (regeln skulle aldrig slå till).

### `DELETE /api/accessory-rules/{id}`
- **Response `204 No Content`**

---

## 7. Plocklistor, Hybrid AI-Granskning, Lagergolv & Returer

### `GET /api/picklists`
- **Query Params (valfria):** `projectId?: number`, `status?: PicklistStatus`, `aiReviewStatus?: AiReviewStatus`, `search?: string`
- **Response `200 OK`:** `PicklistSummaryDto[]`

### `GET /api/picklists/{id}`
- **Response `200 OK` (`PicklistDetailDto`):**
```json
{
  "id": 2,
  "picklistNumber": "PL-2026-002",
  "projectId": 2,
  "project": {
    "id": 2,
    "code": "PRJ-2026-02",
    "name": "VA-omläggning Industrigatan",
    "siteAddress": "Industrigatan 40, Västerås",
    "environmentType": "MarkAnlaggning",
    "kmaStatus": "Pågår",
    "kmaRequirements": "Endast godkända markmaterial (BASTA). Hög synbarhet och skyddshandskar.",
    "budgetSek": 520000,
    "remainingBudgetSek": 388000
  },
  "title": "Markrör & kopplingar etapp 1",
  "createdBy": "Johan Lindqvist",
  "status": "AiGranskad",
  "neededByDate": "2026-04-18T06:00:00Z",
  "notes": "Leverans före kl 07:00 vid norra grinden.",
  "totalWeightKg": 486.5,
  "totalCostSek": 38900,
  "aiReviewStatus": "AvvikelserHittade",
  "lastAiReviewedAt": "2026-04-15T07:45:00Z",
  "createdAt": "2026-04-14T13:20:00Z",
  "items": [
    {
      "id": 10,
      "picklistId": 2,
      "articleId": 12,
      "articleSku": "PEM-ROR-32",
      "articleName": "PEM-rör 32mm PN10 (rulle 50m)",
      "category": "Mark & VA",
      "unit": "rulle",
      "requestedQuantity": 4,
      "pickedQuantity": 0,
      "returnedQuantity": 0,
      "unitPriceSnapshotSek": 1290.0,
      "unitWeightKg": 16.0,
      "lineWeightKg": 64.0,
      "lineCostSek": 5160.0,
      "shelfLocationSnapshot": "D-04-02",
      "stockQuantity": 20,
      "reservedQuantity": 0,
      "availableQuantity": 20,
      "environmentClass": "Utomhus",
      "dimensionMm": "32mm",
      "ecoCertification": "BASTA",
      "requiresSafetyDataSheet": false,
      "safetyDataSheetCode": null,
      "requiresPpe": false,
      "recommendedPpeSku": null,
      "notes": null
    }
  ],
  "findings": [
    {
      "id": 5,
      "picklistId": 2,
      "reviewRunId": "run-20260415-074500",
      "severity": "Kritisk",
      "category": "Dimensionskrock",
      "source": "Hybrid",
      "title": "Dimensionskrock: 32mm PEM-rör mot 25mm koppling",
      "explanation": "Plocklistan innehåller PEM-rör 32mm men koppling PRK 25mm. Dessa dimensioner är inkompatibla och orsakar driftstopp på arbetsplatsen.",
      "suggestedActionType": "REPLACE_ARTICLE",
      "targetArticleId": 13,
      "targetArticleSku": "KOP-PRK-25",
      "targetArticleName": "PRK-koppling Rak 25mm mässing",
      "replacementArticleId": 14,
      "replacementArticleSku": "KOP-PRK-32",
      "replacementArticleName": "PRK-koppling Rak 32mm mässing",
      "suggestedQuantity": 12,
      "confidence": 0.98,
      "resolutionStatus": "Öppen",
      "resolutionNote": null,
      "resolvedBy": null,
      "resolvedAt": null
    }
  ],
  "transports": [],
  "movements": []
}
```

### `POST /api/picklists`
- **Request Body (`CreatePicklistRequest`):**
```json
{
  "projectId": 1,
  "title": "Innerväggar plan 3",
  "createdBy": "Johan Lindqvist",
  "neededByDate": "2026-04-20T06:00:00Z",
  "notes": "Lyfts in med kran på morgonen.",
  "items": [
    { "articleId": 1, "requestedQuantity": 60, "notes": "Standardgips" }
  ]
}
```
- **Response `201 Created`:** `PicklistDetailDto`

### `POST /api/picklists/{id}/items`
Lägger till artikelrad (om artikeln redan finns på plocklistan summeras `requestedQuantity`). Räknar om `totalWeightKg` och `totalCostSek`.
- **Request Body (`CreatePicklistItemRequest`):** `{ "articleId": 7, "requestedQuantity": 3, "notes": null }`
- **Response `200 OK`:** `PicklistDetailDto`

### `PUT /api/picklists/{id}/items/{itemId}`
- **Request Body (`UpdatePicklistItemRequest`):** `{ "requestedQuantity": 4, "notes": "Uppdaterad mängd" }`
- **Response `200 OK`:** `PicklistDetailDto`

### `DELETE /api/picklists/{id}/items/{itemId}`
- **Response `200 OK`:** `PicklistDetailDto`

### `POST /api/picklists/{id}/ai-review`
Kör Hybrid AI-granskningsmotorn mot plocklistan, ersätter tidigare öppna fynd från äldre körningar (bevarar redan åtgärdade/ignorerade i historiken eller skapar ny `reviewRunId`), uppdaterar `aiReviewStatus` och `lastAiReviewedAt`, samt loggar körningen mot `AI-tjänst` i `IntegrationSyncLog`.

- **Request Body (`RunAiReviewRequest`, valfri):**
```json
{
  "triggeredBy": "Johan Lindqvist",
  "forceMode": "Auto"
}
```
*(Tillåtna värden för `forceMode`: `"Auto"` | `"LocalHybrid"` | `"LiveLlm"`.)*

- **Response `200 OK` (`AiReviewResultDto`):**
```json
{
  "picklistId": 2,
  "reviewRunId": "a4f9d2e1-...",
  "reviewedAt": "2026-04-15T09:20:00Z",
  "aiReviewStatus": "AvvikelserHittade",
  "engineMetadata": {
    "mode": "Hybrid Lokal",
    "providerName": "ByggKMA Deterministisk Regelmotor + Heuristik",
    "modelName": "byggkma-rules-v1",
    "rulesEvaluated": 14,
    "executionTimeMs": 28,
    "llmUsed": false,
    "fallbackReason": "Ingen extern LLM API-nyckel konfigurerad — kör deterministisk hybridmotor."
  },
  "summary": {
    "totalFindings": 3,
    "criticalCount": 1,
    "warningCount": 1,
    "suggestionCount": 1,
    "estimatedRiskSavingsSek": 12500
  },
  "findings": [ { "...": "AiReviewFindingDto" } ],
  "picklist": { "...": "PicklistDetailDto" }
}
```

### `POST /api/picklists/{id}/findings/{findingId}/apply`
1-klicksåtgärd som applicerar föreslagen korrigering (`ADD_ARTICLE`, `REPLACE_ARTICLE`, `ADJUST_QTY`, `INFO_ONLY`) direkt på plocklistan, markerar fyndet som `Åtgärdad` och räknar om `totalWeightKg`, `totalCostSek` samt `aiReviewStatus`.

- **Request Body (`ApplyFindingRequest`, valfri):**
```json
{
  "resolvedBy": "Johan Lindqvist",
  "resolutionNote": "Accepterat AI-förslag via 1-klick."
}
```
- **Response `200 OK` (`FindingResolutionResponseDto`):**
```json
{
  "finding": { "...": "AiReviewFindingDto (resolutionStatus: Åtgärdad)" },
  "picklist": { "...": "PicklistDetailDto" },
  "actionSummary": "Bytte KOP-PRK-25 mot KOP-PRK-32 (12 st)."
}
```

### `POST /api/picklists/{id}/findings/{findingId}/dismiss`
Human-in-the-loop avvisning med obligatorisk motivering för KMA/revisionsspårbarhet.

- **Request Body (`DismissFindingRequest`):**
```json
{
  "resolutionNote": "Koppling 25mm används till befintlig servisledning vid husliv.",
  "resolvedBy": "Johan Lindqvist"
}
```
- **Response `200 OK` (`FindingResolutionResponseDto`):** Samma svarsformat som `/apply`.

### `POST /api/picklists/{id}/status`
Hanterar statusövergångar med lager- och integrationssidoveffekter.

- **Request Body (`UpdatePicklistStatusRequest`):**
```json
{
  "targetStatus": "Godkänd",
  "performedBy": "Anna Bergström",
  "note": "Godkänd efter AI-granskning.",
  "overrideOpenCriticalFindings": false
}
```
- **Beteende per målstaus:**
  - `Godkänd`: Blockeras med `400 Bad Request` om öppna `Kritisk`-fynd finns (såvida inte `overrideOpenCriticalFindings: true` anges med motivering i `note`). Reserverar saldo (`Reservation` i `StockMovement`).
  - `UnderPlock`: Startar lagerplock.
  - `Packad`: Från `Godkänd` (plockläget användes inte) packas allt som beställt: `pickedQuantity = requestedQuantity` på alla rader. Från `UnderPlock` behålls de registrerade plockade antalen; en rad med `pickedQuantity == 0` är inte plockad och skickas inte. Är ingenting plockat svarar API:t `400`.
  - `Skickad`: Kräver status `Packad`. Drar det plockade antalet från saldot (`Uttag` i `StockMovement`), släpper hela reservationen för varje rad (rader där inget plockades får en `Reservation` med negativt `reservedDelta`) och skapar Outbox-jobb för `Fortnox Ekonomi` (`PicklistDispatched`, belopp = plockat antal × à-pris) samt `KMA-plattform` (`MaterialDeliveredKma`, bara för skickade rader).
  - Från `Packad` och framåt räknas `totalWeightKg`, `totalCostSek`, `lineWeightKg` och `lineCostSek` på plockat antal; dessförinnan på beställt antal.
  - `Levererad`: Kräver status `Skickad`. Markerar plocklistan levererad.
  - Samma målstatus som nuvarande status är en no-op (t.ex. dubbelklick på Godkänn reserverar inte två gånger).
- **Granskning & radändringar:** `POST /ai-review` kräver status `Utkast`/`AiGranskad` och minst en rad. Om rader läggs till, tas bort eller får ändrat antal efter en granskning sätts `status = Utkast` och `aiReviewStatus = EjGranskad` (granskningen är inaktuell) tills granskningen körs igen. 1-klicksåtgärder från granskningen påverkar inte detta.
- **Response `200 OK`:** `PicklistDetailDto`

### `POST /api/picklists/{id}/pick-progress`
Används i lagergolvsläge för att bocka av plockade kvantiteter rad för rad (sorterat på hyllplats).

- **Request Body (`UpdatePickProgressRequest`):**
```json
{
  "performedBy": "Marcus Ek",
  "items": [
    { "picklistItemId": 10, "pickedQuantity": 4, "notes": "Plockad från D-04-02" }
  ]
}
```
- **Response `200 OK`:** `PicklistDetailDto`

### `POST /api/picklists/{id}/returns`
Registrerar retur av oanvänt material från byggarbetsplats → återför `stockQuantity`, loggar `Retur` i `StockMovement`, krediterar projektkostnaden och köar kreditverifikation till `Fortnox Ekonomi`.

- **Request Body (`ReturnMaterialsRequest`):**
```json
{
  "performedBy": "Johan Lindqvist",
  "reason": "Överblivet oöppnat material efter etapp 1",
  "items": [
    { "picklistItemId": 10, "returnQuantity": 1, "note": "Obruten rulle" }
  ]
}
```
- **Response `200 OK` (`ReturnMaterialsResponseDto`):**
```json
{
  "picklist": { "...": "PicklistDetailDto" },
  "creditedAmountSek": 1290.0,
  "movements": [ { "...": "StockMovementDto (movementType: Retur)" } ],
  "syncLog": { "...": "IntegrationSyncLogDto (Fortnox Ekonomi)" }
}
```

---

## 8. Transport & Leveranskvittens

### `GET /api/transports`
- **Query Params (valfria):** `status?: TransportStatus`, `projectId?: number`
- **Response `200 OK`:** `TransportOrderDto[]`
```json
[
  {
    "id": 1,
    "transportNumber": "TR-2026-001",
    "picklistId": 1,
    "picklistNumber": "PL-2026-001",
    "picklistTitle": "Gips & reglar plan 2",
    "projectId": 1,
    "projectCode": "PRJ-2026-01",
    "projectName": "Kv. Ekbacken Bostäder Etapp 2",
    "vehicleName": "Kranbil Volvo FH (ABC 123)",
    "vehicleMaxWeightKg": 12000,
    "driverName": "Per Svensson",
    "plannedDate": "2026-04-16T07:00:00Z",
    "deliveryAddress": "Ekbackevägen 14, Solna",
    "status": "Planerad",
    "totalWeightKg": 1640.0,
    "weightUtilizationPercent": 13.7,
    "isOverweight": false,
    "recipientSignature": null,
    "deliveredAt": null
  }
]
```

### `POST /api/transports`
Bokar transport för en plocklista. Kontrollerar maxlast (`totalWeightKg <= vehicleMaxWeightKg`, returnerar `400 Bad Request` vid överlast) och köar `Transport-API`-synk.

- **`400 Bad Request`** om plocklistan inte är godkänd (status `Utkast`/`AiGranskad`) eller redan levererad, om `plannedDate` ligger bakåt i tiden, eller om fordon/chaufför saknas.
- **`409 Conflict`** om plocklistan redan har en aktiv transport.

- **Request Body (`CreateTransportOrderRequest`):**
```json
{
  "picklistId": 2,
  "vehicleName": "Flakbil Mercedes Sprinter (XYZ 789)",
  "vehicleMaxWeightKg": 1400,
  "driverName": "Erik Nyström",
  "plannedDate": "2026-04-18T06:30:00Z",
  "deliveryAddress": "Industrigatan 40, Västerås"
}
```
- **Response `201 Created`:** `TransportOrderDto`

### `POST /api/transports/{id}/status`
Uppdaterar transportstatus (`Planerad` → `Lastad` → `UnderTransport` → `Levererad`). Vid `Levererad` krävs `recipientSignature`, `deliveredAt` sätts, länkad plocklista sätts till `Levererad` (inkl. lageruttag om ej redan gjort) och händelse loggas till `Transport-API` & `KMA-plattform`.

- Status kan bara flyttas framåt och inte sättas till samma status igen (`400`).
- Lastning, avfärd och kvittens kräver att plocklistan är `Packad` (eller senare) (`400`).
- Vid kvittens görs lageruttaget **först**; avvisas det (t.ex. otillräckligt fysiskt saldo) sparas transporten inte som levererad (`400`).

- **Request Body (`UpdateTransportStatusRequest`):**
```json
{
  "targetStatus": "Levererad",
  "performedBy": "Per Svensson",
  "recipientSignature": "Johan Lindqvist (Platschef)",
  "note": "Lossat vid norra grinden utan skador."
}
```
- **Response `200 OK`:** `TransportOrderDto`

---

## 9. Ekonomi & Export

### `GET /api/economy/summary`
- **Query Params (valfria):** `projectId?: number`, `format?: "json" | "csv"` (default `"json"`)
- **Response `200 OK` när `format=json` (`EconomySummaryDto`):**
```json
{
  "totals": {
    "totalBudgetSek": 1650000,
    "totalReservedSek": 64200,
    "totalSpentSek": 312500,
    "totalReturnedSek": 14800,
    "netCostSek": 297700,
    "remainingBudgetSek": 1288100,
    "overallUtilizationPercent": 21.9
  },
  "projects": [
    {
      "projectId": 1,
      "code": "PRJ-2026-01",
      "name": "Kv. Ekbacken Bostäder Etapp 2",
      "customer": "Svea Bostadsutveckling AB",
      "status": "Aktiv",
      "kmaStatus": "Godkänd",
      "budgetSek": 650000,
      "reservedSek": 28500,
      "spentSek": 142000,
      "returnedSek": 6200,
      "netCostSek": 135800,
      "remainingBudgetSek": 485700,
      "utilizationPercent": 25.3,
      "isOverBudget": false,
      "picklistCount": 2,
      "lastFortnoxSyncAt": "2026-04-14T15:30:00Z",
      "lastProjectSummarySyncAt": "2026-04-14T15:30:00Z",
      "hasUnsyncedChanges": true
    }
  ],
  "costByCategory": [
    {
      "category": "Skivmaterial",
      "spentSek": 96400,
      "returnedSek": 4200,
      "netCostSek": 92200,
      "sharePercent": 31.0
    }
  ],
  "recentTransactions": [
    {
      "movementId": 28,
      "createdAt": "2026-04-14T15:25:00Z",
      "projectCode": "PRJ-2026-01",
      "projectName": "Kv. Ekbacken Bostäder Etapp 2",
      "picklistNumber": "PL-2026-001",
      "articleSku": "GIPS-STD-13",
      "articleName": "Gipsskiva Standard 13x900x2500mm",
      "movementType": "Uttag",
      "quantityDelta": -80,
      "amountSek": 9520.0,
      "performedBy": "Marcus Ek"
    }
  ]
}
```
- **Response `200 OK` när `format=csv`:** `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="byggkma-ekonomi.csv"` (semikolonseparerad CSV med UTF-8 BOM för svensk Excel; negativa tal skrivs med vanligt bindestreck `-` så att Excel läser dem som tal, och KMA-status skrivs läsbart, t.ex. "Åtgärd krävs").

`lastProjectSummarySyncAt` är när projektets kostnadssammanställning senast skickades till Fortnox (`null` om aldrig). `hasUnsyncedChanges` är `true` när aktuella siffror skiljer sig från den senast skickade sammanställningen.

---

## 10. Externa Integrationer & Outbox

### `GET /api/integrations/status`
Visar konfigurerade adaptrar, AI-läge (`Hybrid Lokal` vs `Live LLM`) samt hälsostatus per integrerat system.

- **Response `200 OK` (`IntegrationStatusResponseDto`):**
```json
{
  "aiEngine": {
    "activeMode": "Hybrid Lokal",
    "provider": "ByggKMA Deterministisk Regelmotor + Heuristik",
    "model": "byggkma-rules-v1",
    "isLiveLlmConfigured": false,
    "deterministicRulesCount": 12,
    "description": "Kör 100 % lokalt utan extern API-nyckel. Ange AiProvider:ApiKey för att aktivera Live LLM."
  },
  "providers": [
    {
      "systemName": "Fortnox Ekonomi",
      "mode": "Simulerad Adapter",
      "status": "Aktiv",
      "endpointHint": "https://api.fortnox.se/3/vouchers (mockad lokalt)",
      "totalSynced": 5,
      "queuedCount": 0,
      "failedCount": 1,
      "lastSyncAt": "2026-04-15T08:12:00Z",
      "simulatedFailureEnabled": false
    }
  ]
}
```

### `GET /api/integrations/logs`
- **Query Params (valfria):** `systemName?: IntegrationSystemName`, `status?: IntegrationSyncStatus`, `take?: number` (default `100`)
- **Response `200 OK`:** `IntegrationSyncLogDto[]`
```json
[
  {
    "id": 1,
    "systemName": "Fortnox Ekonomi",
    "eventType": "PicklistDispatched",
    "referenceId": "PL-2026-001",
    "status": "Synkad",
    "attempts": 1,
    "payloadJson": "{\"projectCode\":\"PRJ-2026-01\",\"picklistNumber\":\"PL-2026-001\",\"amountSek\":24600}",
    "responseMessage": "Verifikation #A-2026-104 bokförd i Fortnox (simulerad).",
    "createdAt": "2026-04-14T15:30:00Z",
    "lastAttemptAt": "2026-04-14T15:30:01Z"
  }
]
```

### `POST /api/integrations/simulate-failure`
Skapar ett simulerat integrationsfel i Outbox-loggen (t.ex. HTTP 503 mot Fortnox) för att demonstrera felhantering och återförsök.

- **Request Body (`SimulateIntegrationFailureRequest`):**
```json
{
  "systemName": "Fortnox Ekonomi",
  "eventType": "ProjectEconomySync",
  "referenceId": "PRJ-2026-01",
  "errorMessage": "Simulerat fel: Fortnox API svarade 503 Service Unavailable (rate limit)."
}
```
- **Response `201 Created`:** `IntegrationSyncLogDto` (med `status: "Misslyckad"`)

### `POST /api/integrations/logs/{id}/retry`
Kör om ett misslyckat eller köat Outbox-jobb, ökar `attempts`, uppdaterar `lastAttemptAt` och markerar som `Synkad`. Ett redan synkat jobb körs inte om (`400`, skulle annars ge dubbla verifikationer i Fortnox). En misslyckad projektsammanställning byggs om med aktuella siffror i stället för att skicka den gamla payloaden.
- **Response `200 OK`:** `IntegrationSyncLogDto`

### `POST /api/integrations/sync-economy/{projectId}`
Triggar manuell ekonomisynkronisering för angivet projekt mot `Fortnox Ekonomi` med aktuell projektkostnads-payload.
- **Response `200 OK`:** `IntegrationSyncLogDto`

### `GET /api/integrations/ai-config`
Returnerar aktiv AI-leverantörskonfiguration samt tillgängliga förkonfigurerade presets (`local-hybrid`, `mistral-eu`, `ollama-local`, `azure-se`, `openai-compatible`). Rå API-nyckel exponeras **aldrig** i svaret (`hasApiKey: true/false`).

- **Response `200 OK` (`AiConfigResponseDto`):**
```json
{
  "presetId": "local-hybrid",
  "providerName": "ByggKMA Regelmotor",
  "baseUrl": "",
  "model": "byggkma-rules-v1",
  "hasApiKey": false,
  "requiresApiKey": false,
  "dataResidency": "100 % Lokal",
  "timeoutSeconds": 30,
  "isLiveLlmEnabled": false,
  "presets": [
    {
      "id": "mistral-eu",
      "label": "Mistral AI (EU / Paris)",
      "providerName": "Mistral AI",
      "defaultBaseUrl": "https://api.mistral.ai/v1",
      "defaultModel": "mistral-small-latest",
      "recommendedModels": ["mistral-small-latest", "mistral-medium-latest", "ministral-8b-latest"],
      "requiresApiKey": true,
      "dataResidency": "EU (Frankrike)",
      "complianceNote": "Europeisk leverantör (GDPR / EU-datalagring). Rekommenderad för svenska entreprenadbolag."
    }
  ]
}
```

### `PUT /api/integrations/ai-config`
Uppdaterar aktiv AI-leverantör, modell, Base URL, timeout eller maskerad API-nyckel i drift (utan omstart) och loggar `AiConfigUpdated` i `IntegrationSyncLog` (utan att lagra API-nyckeln). Om `apiKey` utelämnas och `clearApiKey` är `false` behålls tidigare sparad nyckel.

- **Request Body (`UpdateAiConfigRequest`):**
```json
{
  "presetId": "mistral-eu",
  "providerName": "Mistral AI",
  "baseUrl": "https://api.mistral.ai/v1",
  "model": "mistral-small-latest",
  "apiKey": "sk-...",
  "clearApiKey": false,
  "timeoutSeconds": 30
}
```
- **Response `200 OK`:** `AiConfigResponseDto`

### `POST /api/integrations/ai-config/test`
Testar anslutningen mot aktiv AI-leverantör (`GET {baseUrl}/models`, 8 s timeout) eller bekräftar lokal deterministisk regelmotor. För Ollama/Mistral returneras även upptäckta modeller (`discoveredModels`) som kan väljas direkt i gränssnittet.

- **Response `200 OK` (`AiConnectionTestResultDto`):**
```json
{
  "success": true,
  "message": "Anslutning lyckades mot Ollama (http://localhost:11434/v1). 3 modeller hittades.",
  "latencyMs": 42,
  "discoveredModels": ["mistral-small3.1", "mistral:7b", "qwen3:8b"]
}
```
