# ByggKMA — Frontend

React 19 + TypeScript + Vite + Tailwind CSS v4. Se [`../README.md`](../README.md) för hela systemet och snabbstart.

## Kom igång

```bash
npm install
npm run dev        # http://localhost:5173 — proxar /api och /health till backend
```

Kör backend på en annan port? Peka om proxyn:

```bash
BYGGKMA_API_URL=http://localhost:5056 npm run dev -- --port 5174
```

## Kontroller

```bash
npm run build      # typkontroll (tsc -b) + produktionsbygge
npm run lint       # oxlint
```

## Struktur

| Mapp | Innehåll |
|---|---|
| `src/pages/` | En vy per sida i menyn (Översikt, Projekt & KMA, Plocklistor, Lager, Transporter, Ekonomi, Integrationer) |
| `src/components/ui/` | Delade byggstenar: `Modal`, `Drawer`, `ConfirmDialog`, `HelpTip`, `Field`, `StatusBadge`, `ToastProvider`/`useToast`, tillstånds-block, och `controls.ts` (alla knapp-, fält- och flikklasser) |
| `src/components/<område>/` | Delar av respektive sida: `picklists`, `inventory`, `transports`, `economy`, `integrations` |
| `src/components/layout/` | Sidomeny och toppfält |
| `src/lib/api.ts` | Typad API-klient (speglar `docs/API_CONTRACT.md`) |
| `src/lib/router.ts` | Hash-routing: `#/plocklistor/1`, `#/projekt/2`, `#/lager?lagt-saldo` |
| `src/lib/format.ts` | Svensk formatering av belopp, datum och statusar |
| `src/lib/numberInput.ts` | Tolkar och validerar svenska decimaltal ("2,5") i formulär |
| `src/lib/useAsyncData.ts` | Hämtning som inte visar gammalt svar när man byter snabbt |
| `src/lib/glossary.ts` | Klarspråksförklaringar av facktermer (SDB, PPE, BASTA, netto …) som visas via `HelpTip` |
| `src/lib/tones.ts` | Statusfärger för alla statusmärken (en plats att ändra) |
| `src/index.css` | Designtokens (`@theme`), typsnitt, fokusmarkering, utskrift |

## UX-principer

- **Klarspråk på svenska.** Knappar är verb som säger vad som händer. Facktermer förklaras med `HelpTip`.
- **En primär knapp per sammanhang** — nästa steg i flödet. Övriga åtgärder är sekundära.
- **En status per objekt** med en kort förklaring av vad som händer härnäst (statusmärkena har tooltip).
- **Bekräfta det som inte går att ångra** med `ConfirmDialog`.
- **Tillgänglighet:** riktiga `<button>`, `aria-label` på ikonknappar, synlig fokusmarkering, dialoger fångar och återställer fokus, färg är aldrig enda signalen.
- **Mobil:** inga sidor får scrolla i sidled vid 390 px bredd; breda tabeller scrollar inuti sitt kort (kom ihåg `relative` på scrollbehållaren).

## Formspråk: "Byggritning"

Gränssnittet ska kännas som en ritning eller en följesedel, inte som en generisk SaaS-mall.

- **Ytor:** vita ark (`bg-paper`) på betonggrå bakgrund (`bg-canvas`). Ramar är tunna linjer (`border-line`); svart linje (`border-ink`) markerar rubrikrader, tabellhuvuden och nyckeltalsremsan.
- **Färgroller:** svart (`bg-brand`) = primär åtgärd, en per sammanhang. Signalgult (`bg-marker`, `bg-marker-soft`) = *vald / aktuell* (aktiv menypost, valt filter, aktuellt steg, markerad rad) och inget annat. Rött, bärnsten, grönt och blått används bara för status (stopp, uppmärksamhet, klart, pågår).
- **Statusmärken** ser ut som stämplar: tunn ram i statusfärgen. Bara tillstånd som stoppar arbetet är fyllda (`TONE.stop`).
- **Typsnitt:** Schibsted Grotesk, självhostad via `@fontsource-variable` — inga anrop till Google Fonts (GDPR). Id-nummer (`font-mono`) sätts i samma typsnitt; riktig kod (`<pre>`, `<code>`) får ett monospace-typsnitt. Siffror är proportionella: typsnittets tabellsiffror gör även `,` och `.` lika breda som en siffra.
- **Form:** 2 px hörn (`rounded-xs`) överallt utom runda statusprickar. Inga mjuka skuggor på ark; skugga bara på sådant som ligger ovanpå (dialoger, menyer, toasts).
- **Text:** minst 12 px (`text-xs`). Inga versala, spärrade småetiketter — skriv etiketter med vanlig versal i början.
- **Knappar och fält** hämtar sina klasser från `components/ui/controls.ts` — skriv inte egna varianter.
- **Använd tokens, inte hex.** `grep -rE "\[#[0-9A-Fa-f]{6}\]" src` ska inte ge några träffar.

