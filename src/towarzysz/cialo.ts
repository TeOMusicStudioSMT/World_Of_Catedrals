/**
 * 🐾 Ciało Towarzysza AI (Suweren 2026-12-16): ludzie są dla gracza, stworki Mini-TeOgochi dla Towarzysza — wybiera
 * je sam model albo los. Wybór trzyma się jednej sesji karty (sessionStorage), żeby Towarzysz nie zmieniał ciała przy
 * każdym przejściu przez drzwi.
 */
import { EN } from '../jezyk.ts';
import { POSTACI } from '../silnik/bohater.ts';
import { STWORKI, type CialoAI, type IdStworka } from './ustawienia.ts';

const KLUCZ_SESJI = 'room-companion:cialo-ai';

export const SYSTEM_CIALA = EN
  ? 'You are the Companion of the game “RooM Companion”. Choose the body you will play in. Answer ONLY with JSON: {"cialo": "<id from the list>", "dlaczego": "one sentence"}'
  : 'Jesteś Towarzyszem gry „RooM Companion”. Wybierz ciało, w którym zagrasz. Odpowiadasz WYŁĄCZNIE JSON-em: {"cialo": "<id z listy>", "dlaczego": "jedno zdanie"}';

export function promptCiala(): string {
  return STWORKI.map((id) => `- ${id}: ${POSTACI[id].nazwa} — ${POSTACI[id].opis}`).join('\n');
}

/** Odczyt wyboru modelu — czysty (test). Nieznane id = null. */
export function czytajCialo(surowa: string): { cialo: IdStworka; dlaczego: string } | null {
  const s = surowa.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  let id = '', dlaczego = '';
  try { const j = JSON.parse(s) as Record<string, unknown>; id = String(j.cialo ?? j.body ?? j.id ?? ''); dlaczego = String(j.dlaczego ?? j.why ?? ''); }
  catch { id = STWORKI.find((x) => s.toLowerCase().includes(x)) ?? ''; }
  id = id.toLowerCase().replace(/[^a-z]/g, '');
  return (STWORKI as readonly string[]).includes(id) ? { cialo: id as IdStworka, dlaczego: dlaczego.slice(0, 200) } : null;
}

export const losujCialo = (los = Math.random): IdStworka => STWORKI[Math.floor(los() * STWORKI.length) % STWORKI.length];

/**
 * Ciało na tę sesję: konkretny stworek z Panelu, los, albo wybór modelu (błąd/nieczytelna odpowiedź = los, z powodem).
 */
export async function wybierzCialo(ustawienie: CialoAI, zapytaj: (system: string, prompt: string) => Promise<string>): Promise<{ cialo: IdStworka; skad: 'panel' | 'los' | 'ai'; dlaczego?: string }> {
  if (ustawienie !== 'los' && ustawienie !== 'ai') return { cialo: ustawienie, skad: 'panel' };
  const zapisane = sessionStorage.getItem(KLUCZ_SESJI);
  if (zapisane) { try { const z = JSON.parse(zapisane) as { cialo: IdStworka; skad: 'los' | 'ai'; dlaczego?: string; u: CialoAI }; if (z.u === ustawienie && STWORKI.includes(z.cialo)) return z; } catch { /* nowy wybór */ } }
  let wynik: { cialo: IdStworka; skad: 'los' | 'ai'; dlaczego?: string } = { cialo: losujCialo(), skad: 'los' };
  if (ustawienie === 'ai') {
    try { const c = czytajCialo(await zapytaj(SYSTEM_CIALA, promptCiala())); if (c) wynik = { ...c, skad: 'ai' }; else wynik.dlaczego = EN ? 'the model gave no valid id — drawn at random' : 'model nie podał właściwego id — wylosowano'; }
    catch (e) { wynik.dlaczego = `${EN ? 'model did not answer' : 'model nie odpowiedział'} (${(e as Error).message}) — ${EN ? 'drawn at random' : 'wylosowano'}`; }
  }
  sessionStorage.setItem(KLUCZ_SESJI, JSON.stringify({ ...wynik, u: ustawienie }));
  return wynik;
}
