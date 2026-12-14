/**
 * 🔗 Skąd gra bierze pliki. Bryły leżą w Składnicy Katedry (most: /api/skladnica/plik/…), muzyka w bibliotece
 * muzyki Katedry (most: /music/…). Gra serwowana przez most (/apki/swiaty-katedry/) i `npm run dev`
 * (proxy w vite.config.ts) pytają ten sam origin; `?most=http://…` wskazuje inny most.
 *
 * ⚠️ Straż: pliki Składnicy dostaje tylko maszyna Suwerena. Gość przez tunel ich nie zobaczy:
 * paczka gry dla innych Katedr musi je skopiować do public/assety (krok „zbierz”, etap pakowania).
 */
export const MOST = (new URLSearchParams(location.search).get('most') ?? '').replace(/\/+$/, '');

export function adresBryly(bryla: string): string {
  const m = bryla.match(/^skladnica:bryly\/([^/]+)\/(.+)$/);
  if (!m) throw new Error(`zły adres bryły: ${bryla}`);
  return `${MOST}/api/skladnica/plik/bryly/${encodeURIComponent(m[1])}/${encodeURIComponent(m[2])}`;
}

export function adresMuzyki(plik: string): string {
  const rel = plik.replace(/^muzyka:/, '');
  return `${MOST}/music/${rel.split('/').map(encodeURIComponent).join('/')}`;
}

/** Dane świata leżą w public/swiaty/<swiat>/ obok gry (względnie do strony, więc działa też pod /apki/…). */
export const adresDanych = (swiat: string, plik: string) => `swiaty/${encodeURIComponent(swiat)}/${plik}`;
