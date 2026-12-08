/**
 * Plain-language explanations for domain terms that new users stumble over.
 * Keep each one to a sentence or two — what it is and why it matters here.
 */
export const GLOSSARY = {
  sdb: 'SDB = säkerhetsdatablad. Leverantörens dokument om hur en kemisk produkt hanteras säkert. Måste finnas på arbetsplatsen när produkten används.',
  ppe: 'PPE = personlig skyddsutrustning, t.ex. handskar, andningsskydd eller skyddsglasögon som krävs när materialet hanteras.',
  basta: 'BASTA och SundaHus är miljöbedömningar av byggmaterial. Projektets KMA-krav anger vilka klassningar som är godkända.',
  kma: 'KMA = Kvalitet, Miljö och Arbetsmiljö. Kontrollpunkter som måste vara godkända för att projektet ska uppfylla kraven.',
  netto: 'Netto = det som faktiskt plockats ut från lagret till projektet, minus det som lämnats tillbaka (returer).',
  reserverat: 'Reserverat = material på godkända plocklistor som ännu inte skickats. Det är bokat för projektet men inte förbrukat.',
  kvar: 'Kvar av budget = materialbudget − netto − reserverat.',
  bestallningspunkt: 'Beställningspunkt = lägsta lediga saldo innan artikeln behöver beställas hem. Ledigt = i lager minus reserverat.',
  ledigt: 'Ledigt = det som finns i lager minus det som redan är reserverat för godkända plocklistor.',
  outbox: 'Händelser som ska skickas till andra system (t.ex. Fortnox) läggs i en kö. Misslyckas ett anrop ligger händelsen kvar tills den skickas igen.',
  aiGranskning: 'Kontrollen går igenom plocklistan och letar efter saknade tillbehör, delar som inte passar ihop, fel miljöklass, saknade säkerhetskrav, för lågt lagersaldo och budgetöverdrag.',
} as const
