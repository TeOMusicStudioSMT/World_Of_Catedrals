/**
 * 🏅 ACH SQUER A4: rekordy Solo (najmniej tur do wygranej) na planszę i tryb — klucz `<zasady>:<ziarno>`.
 * W localStorage tej przeglądarki; najwyżej 200 plansz (najstarsze wypadają). Czyste z wstrzykniętym magazynem (test).
 */
export const KLUCZ_REKORDOW = 'room-companion:arena-rekordy';
export const MAX_REKORDOW = 200;
type Magazyn = Pick<Storage, 'getItem' | 'setItem'>;
const domyslny = (): Magazyn | null => { try { return localStorage; } catch { return null; } };

function rekordy(m: Magazyn | null): Record<string, number> {
  try { const r = JSON.parse(m?.getItem(KLUCZ_REKORDOW) ?? '{}'); return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; } catch { return {}; }
}
export function najlepszy(klucz: string, m: Magazyn | null = domyslny()): number | null {
  const v = rekordy(m)[klucz];
  return Number.isInteger(v) && v > 0 ? v : null;
}
/** Zapisuje wynik, jeśli lepszy; zwraca rekord po zapisie i czy jest nowy. */
export function zapiszRekord(klucz: string, tury: number, m: Magazyn | null = domyslny()): { tury: number; nowy: boolean } {
  const r = rekordy(m), stary = najlepszy(klucz, m);
  if (stary !== null && stary <= tury) return { tury: stary, nowy: false };
  delete r[klucz]; r[klucz] = tury;
  const klucze = Object.keys(r);
  for (const k of klucze.slice(0, Math.max(0, klucze.length - MAX_REKORDOW))) delete r[k];
  try { m?.setItem(KLUCZ_REKORDOW, JSON.stringify(r)); } catch { /* pełna pamięć — rekord tylko na ekranie */ }
  return { tury, nowy: true };
}
