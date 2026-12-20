/**
 * 🔗 Skąd gra bierze pliki. Bryły leżą w Składnicy Katedry (most: /api/skladnica/plik/…), muzyka w bibliotece
 * muzyki Katedry (most: /music/…). Gra serwowana przez most (/apki/swiaty-katedry/) i `npm run dev`
 * (proxy w vite.config.ts) pytają ten sam origin; `?most=http://…` wskazuje inny most.
 *
 * ⚠️ Straż: pliki Składnicy dostaje tylko maszyna Suwerena. Gość przez tunel ich nie zobaczy:
 * paczka gry dla innych Katedr musi je skopiować do public/assety (krok „zbierz”, etap pakowania).
 *
 * 📦 Lekki katalog (Mini Katedra v3): `public/katalog/pliki.json` (scripts/zbierz-katalog.mjs) mówi, które bryły i utwory
 * leżą obok gry. Te idą z katalogu — u gościa przez tunel też — a reszta po staremu ze Składnicy i biblioteki muzyki.
 * Brak pliku (świeży klon bez katalogu) = wszystko po staremu. Bryły gotowych światów zbiera scripts/zbierz-swiaty.mjs
 * (Sala Portalu z Księgi dostawała 401 na 6 bryłach); odchudzone z nich gra bierze tylko poza tą maszyną.
 */
export const MOST = (new URLSearchParams(location.search).get('most') ?? '').replace(/\/+$/, '');
/**
 * 🏝️ Gość: gra przyszła przez tunel cudzej (albo własnej, ale z internetu) Katedry, a most to ten sam origin.
 * Straż wpuszcza do Ollamy i Skarbca tylko maszynę Suwerena — gość dostaje 401, więc mówimy mu prawdę zamiast „zły klucz”.
 */
export const GOSC_PRZEZ_TUNEL = !MOST && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

const katalog: { bryly: Record<string, string>; muzyka: Record<string, string> } = { bryly: {}, muzyka: {} };

/** Wczytuje spis lekkiego katalogu raz, przed zbudowaniem pokoju. Nie rzuca: bez spisu gra bierze pliki z mostu. */
export async function wczytajKatalog(): Promise<void> {
  try {
    const r = await fetch('katalog/pliki.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const j = await r.json() as Partial<typeof katalog>;
    for (const k of ['bryly', 'muzyka'] as const) if (j[k] && typeof j[k] === 'object') Object.assign(katalog[k], j[k]);
  } catch { /* bez katalogu */ }
}
const zKatalogu = (plik: string) => `katalog/${plik.split('/').map(encodeURIComponent).join('/')}`;

/** Ta maszyna (most na localhost) widzi Składnicę — odchudzone bryły światów (`swiaty/lekkie/`) są tylko dla gości przez tunel. */
export const NA_MASZYNIE = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export function adresBryly(bryla: string): string {
  const k = katalog.bryly[bryla];
  if (k && !(NA_MASZYNIE && k.startsWith('swiaty/lekkie/'))) return zKatalogu(k);
  const m = bryla.match(/^skladnica:bryly\/([^/]+)\/(.+)$/);
  if (!m) throw new Error(`zły adres bryły: ${bryla}`);
  return `${MOST}/api/skladnica/plik/bryly/${encodeURIComponent(m[1])}/${encodeURIComponent(m[2])}`;
}

export function adresMuzyki(plik: string): string {
  if (katalog.muzyka[plik]) return zKatalogu(katalog.muzyka[plik]);
  const rel = plik.replace(/^muzyka:/, '');
  return `${MOST}/music/${rel.split('/').map(encodeURIComponent).join('/')}`;
}

/** Dane świata leżą w public/swiaty/<swiat>/ obok gry (względnie do strony, więc działa też pod /apki/…). */
export const adresDanych = (swiat: string, plik: string) => `swiaty/${encodeURIComponent(swiat)}/${plik}`;
