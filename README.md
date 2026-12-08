# ByggKMA — Integrerad Lager-, Logistik- & AI-modul på KMA-plattform

**ByggKMA** är en fungerande, produktionsförberedd fullstack-prototyp som bygger ut en befintlig webbaserad **KMA-plattform** (Kvalitet, Miljö och Arbetsmiljö) för bygg- och anläggningsbranschen med ett skräddarsytt **lagersystem**, **plocklistor**, **hybrid AI-granskning**, **transporter**, **projektekonomi** och **externa systemintegrationer**.

---

## Funktionalitet i korthet

- **KMA & Projekt (befintlig plattformskärna):** Byggprojekt med miljötyp (`Inomhus`, `Utomhus`, `Mark & Anläggning`, `Blandat`), interaktiva KMA-kontrollpunkter (Kvalitet, Miljö, Arbetsmiljö) och direkt spårbarhet till material med säkerhetsdatablad (SDB) och skyddsutrustning (PPE).
- **Plocklistor & Hybrid AI-granskning:**
  - Full livscykel: `Utkast` → `AI-granskad` → `Godkänd` (reserverar saldo) → `Under plock` → `Packad` → `Skickad` (drar saldo + synkar Fortnox/KMA) → `Levererad`.
  - **Deterministisk regelmotor + pluggbar LLM:** Kontrollerar automatiskt obligatoriska tillbehör med mängdformler, dimensionskrockar (t.ex. 32 mm PEM-slang + 25 mm koppling), miljöklassning (`Inomhus`-material på utomhus-/markprojekt), saknade SDB/PPE-krav, lagersaldo och budgetutnyttjande.
  - **Human-in-the-Loop:** Varje AI-fynd visar tydlig före→efter-korrigering med 1-klicksåtgärd (`Tillämpa` / `Tillämpa alla`) eller motiverad avvisning med revisionsspår.
- **Lager-plockläge (Lagergolv):** Högkontrastläge sorterat efter hyllplats med handskvänliga kontroller och snabbscan för SKU/streckkod.
- **Returer från byggarbetsplats:** Återför överblivet material till lagret, loggar `Retur` i lagerbokföringen och krediterar projektets ekonomi + Fortnox-outbox automatiskt.
- **Lager, AI-regler & Spårbar bokföring:** Artikelregister med beställningspunkter, inleverans, konfigurerbara AI-tillbehörsregler och komplett transaktionslogg (`StockMovement`).
- **Transporter & Följesedlar:** Transportbokning med fordons maxlastkontroll, utskriftsbar följesedel och digital leveranskvittens.
- **Ekonomi & Externa integrationer (Outbox):** Budget vs. nettoförbrukat vs. reserverat per projekt, svensk Excel-kompatibel CSV-export (UTF-8 BOM, semikolon) samt Outbox-logg mot Fortnox Ekonomi, KMA-plattform och Transport-API med simulerad driftstörning, JSON-inspektion och retry.

---

## Teknikstack & Arkitektur

Byggd enligt **Clean Architecture** med tydliga utbytespunkter (Swap Points) för produktionsdrift:

- **Backend (`backend/ByggKMA.sln`):** `.NET 10`, ASP.NET Core Web API, Entity Framework Core, SQLite (för lokal demo — 1 rad att byta till Azure SQL / SQL Server eller PostgreSQL), xUnit + `WebApplicationFactory` (42 automatiserade enhets- och integrationstester).
- **Frontend (`frontend/`):** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, 100 % typad API-klient synkroniserad med API-kontraktet.

Läs mer i:
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Systemarkitektur, ER-diagram, livscykelinvarianter och produktionsplan.
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — Komplett REST API-kontrakt (alla endpoints, DTO:er och felformat).

---

## Snabbstart lokalt

### Förutsättningar
- [.NET 10 SDK](https://dotnet.microsoft.com/)
- [Node.js 20+](https://nodejs.org/) (på Windows PowerShell med strikt execution policy används `npm.cmd`)

### 1. Starta Backend API (`http://localhost:5055`)
Databasen (`byggkma.db`) skapas och seedas automatiskt vid första start med 4 svenska byggprojekt, 22 artiklar, 10 tillbehörsregler, 4 plocklistor (inkl. demo-plocklistan `PL-2026-001` med avsiktliga avvikelser) och integrationsloggar.

```powershell
cd backend
dotnet build ByggKMA.sln
dotnet run --project ByggKMA.Api --urls http://localhost:5055
```

API:t lyssnar på `http://localhost:5055` om inget annat anges. En annan port väljs med `--urls` eller miljövariabeln `ASPNETCORE_URLS`.

En befintlig `byggkma.db` från en äldre version uppgraderas automatiskt vid start (nya kolumner läggs till); den behöver inte raderas.

### 2. Starta Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Öppna sedan `http://localhost:5173` i webbläsaren. Vite proxar automatiskt `/api` och `/health` till `http://localhost:5055`.

> **Återställa demodata:** Stoppa backend och ta bort filen `backend/ByggKMA.Api/byggkma.db` (inkl. eventuella `-wal`/`-shm`-filer). Vid nästa start skapas en helt fräsch databas.

---

## Pluggbart & EU-säkert AI-modellstöd

Systemet kör **100 % fungerande lokalt utan API-nyckel** via den deterministiska regelmotorn (`local-hybrid`), men kan när som helst kopplas mot en extern eller lokal LLM — antingen **live i UI under Integrationer → Konfigurera AI-modell** eller via miljövariabler:

| Preset | Leverantör | Datalagring / Compliance | Exempel på modeller |
|---|---|---|---|
| `local-hybrid` | ByggKMA Regelmotor | 100 % Lokal (offline) | `byggkma-rules-v1` |
| `mistral-eu` | **Mistral AI** | **EU (Paris, Frankrike — GDPR)** | `mistral-small-latest`, `mistral-medium-latest`, `ministral-8b-latest` |
| `ollama-local` | **Lokal Ollama** | **100 % On-prem (ingen API-nyckel)** | `mistral-small3.1`, `mistral:7b`, `ministral-3:8b`, `gemma3:12b`, `qwen3:8b` |
| `azure-se` | **Azure OpenAI** | **EU (Sweden Central)** | `gpt-4.1-mini`, `gpt-4o-mini` |
| `openai-compatible` | Valfri OpenAI-kompatibel | Valfri (LM Studio / vLLM / OpenAI / Gemini) | Valfri modell |

### Exempel: Koppla Mistral AI (EU) via miljövariabler
```powershell
$env:MISTRAL_API_KEY = "din-mistral-api-nyckel"
$env:AI_MODEL = "mistral-small-latest"
dotnet run --project backend/ByggKMA.Api --urls http://localhost:5055
```

### Exempel: Koppla lokal Ollama (on-prem, utan API-nyckel)
```powershell
ollama pull mistral-small3.1
$env:AI_PRESET = "ollama-local"
$env:AI_MODEL = "mistral-small3.1"
dotnet run --project backend/ByggKMA.Api --urls http://localhost:5055
```

Backend strippar automatiskt `<think>...</think>`-block och markdown-kodblock från resonerande modeller, validerar samtliga föreslagna `articleId` mot den riktiga artikelkatalogen i databasen och faller sömlöst tillbaka till den deterministiska regelmotorn vid nätverks- eller API-fel.

---

## Tester & Verifiering

```powershell
# Backend — bygge + 42 enhets- och integrationstester
cd backend
dotnet build ByggKMA.sln
dotnet test ByggKMA.sln

# Frontend — TypeScript-kontroll, produktionsbygge och lint
cd frontend
npm.cmd run build
npm.cmd run lint
```
