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
| `src/components/ui/` | Delade byggstenar: `Modal`, `Drawer`, `ConfirmDialog`, `InfoTip`, `StatusBadge`, `ToastProvider`, tillstånds-block |
| `src/components/layout/` | Sidomeny och toppfält |
| `src/lib/api.ts` | Typad API-klient (speglar `docs/API_CONTRACT.md`) |
| `src/lib/router.ts` | Hash-routing: `#/plocklistor/1`, `#/projekt/2`, `#/lager?lagt-saldo` |
| `src/lib/format.ts` | Svensk formatering av belopp, datum och statusar |
| `src/lib/glossary.ts` | Klarspråksförklaringar av facktermer (SDB, PPE, BASTA, netto …) som visas via `InfoTip` |

## UX-principer

- **Klarspråk på svenska.** Knappar är verb som säger vad som händer. Facktermer förklaras med `InfoTip`.
- **En primär knapp per sammanhang** — nästa steg i flödet. Övriga åtgärder är sekundära.
- **En status per objekt** med en kort förklaring av vad som händer härnäst (statusmärkena har tooltip).
- **Bekräfta det som inte går att ångra** med `ConfirmDialog`.
- **Tillgänglighet:** riktiga `<button>`, `aria-label` på ikonknappar, synlig fokusmarkering, dialoger fångar och återställer fokus, färg är aldrig enda signalen.
- **Mobil:** inga sidor får scrolla i sidled vid 390 px bredd; breda tabeller scrollar inuti sitt kort (kom ihåg `relative` på scrollbehållaren).
