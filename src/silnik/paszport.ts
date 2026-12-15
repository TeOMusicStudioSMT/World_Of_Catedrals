/**
 * 🛂 Paszport Gracza: jeden klucz `teo:paszport` w localStorage, wspólny dla wszystkich gier pod mostem
 * (`/apki/<gra>/` = ten sam origin, więc Teterhia czy statki mogą go przeczytać). Ta gra zapisuje tylko SWOJE pola
 * (`ukonczone`, `odwiedzone` z kluczami `swiaty-katedry/<swiat>`), cudze pola zostawia nietknięte.
 *
 * Kształt (wersja 1): { wersja: 1, ukonczone: { <id>: { gra, swiat, pokoj, data, pokoje } }, odwiedzone: { <gra>/<swiat>: [pokoje] } }
 * „↺ Od nowa” świata go NIE czyści: ukończenie zostaje ukończeniem (osobne `zapomnij`).
 */
export const KLUCZ_PASZPORTU = 'teo:paszport';
const GRA = 'swiaty-katedry';

export interface Ukonczenie { gra: string; swiat: string; pokoj: string; data: string; pokoje: string[] }
export interface Paszport { wersja: 1; ukonczone: Record<string, Ukonczenie>; odwiedzone: Record<string, string[]> }

const obiekt = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Paszport z przeglądarki; zepsuty albo obcy kształt = pusty (cudzych pól nie ruszamy przy zapisie). */
export function czytajPaszport(): Paszport & Record<string, unknown> {
  let surowy: unknown = null;
  try { surowy = JSON.parse(localStorage.getItem(KLUCZ_PASZPORTU) ?? 'null'); } catch { /* od zera */ }
  const p = obiekt(surowy) ? surowy : {};
  return { ...p, wersja: 1, ukonczone: obiekt(p.ukonczone) ? p.ukonczone as Record<string, Ukonczenie> : {}, odwiedzone: obiekt(p.odwiedzone) ? p.odwiedzone as Record<string, string[]> : {} };
}
const zapisz = (p: Paszport) => localStorage.setItem(KLUCZ_PASZPORTU, JSON.stringify(p));

/** Pokój odwiedzony (raz na pokój). */
export function odwiedz(swiat: string, pokoj: string): void {
  const p = czytajPaszport(), k = `${GRA}/${swiat}`;
  const l = Array.isArray(p.odwiedzone[k]) ? p.odwiedzone[k] : [];
  if (l.includes(pokoj)) return;
  p.odwiedzone[k] = [...l, pokoj];
  zapisz(p);
}

/** Wpis ukończenia; `true` = nowy (pierwszy raz). Drugi raz nic nie nadpisuje — data zostaje z pierwszego przejścia. */
export function ukoncz(id: string, swiat: string, pokoj: string): boolean {
  const p = czytajPaszport();
  if (p.ukonczone[id]) return false;
  p.ukonczone[id] = { gra: GRA, swiat, pokoj, data: new Date().toISOString(), pokoje: [...(p.odwiedzone[`${GRA}/${swiat}`] ?? [])] };
  zapisz(p);
  return true;
}

/** Zapomnij wpisy TEJ gry (cudze zostają). */
export function zapomnijPaszport(): void {
  const p = czytajPaszport();
  for (const [id, u] of Object.entries(p.ukonczone)) if (u?.gra === GRA) delete p.ukonczone[id];
  for (const k of Object.keys(p.odwiedzone)) if (k.startsWith(`${GRA}/`)) delete p.odwiedzone[k];
  zapisz(p);
}
