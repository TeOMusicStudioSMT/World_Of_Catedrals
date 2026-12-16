/**
 * 📤 Pokoje gracza: zapis w przeglądarce, link, kod i plik .json (Mini Katedra v3). Bez backendu.
 *
 *  · `#p=<…>` — cały manifest: JSON → deflate-raw (CompressionStream) → base64url. Przeżyje zmianę generatora.
 *  · `#g=g1.<motyw>.<mechaniki>.<ziarno>` — kod generatora: krótki, ale działa tylko w tej samej WERSJI_GENERATORA.
 *  · plik `.json` — sam manifest.
 * Cokolwiek przyjdzie z zewnątrz, przechodzi `sprawdzPokojGracza` (walidator + łańcuch + dojście + tylko katalog).
 * Część po „#” nie jedzie do serwera, więc pokój z linku nie zostawia śladu w dziennikach mostu.
 */
import { t as tr } from '../jezyk.ts';
import type { ManifestPokoju } from './manifest.ts';
import { sprawdzPokojGracza, czytajKod, generujPokoj, SWIAT_GRACZA, type ZamowieniePokoju } from './generator.ts';

export const KLUCZ_MOICH = 'swiaty-katedry:moje-pokoje';
export const LIMIT_MOICH = 30;
/** Rozpakowany manifest nie może puchnąć bez końca (bomba zip w linku). */
const MAKS_ROZPAKOWANY = 200_000;
const MAKS_SPAKOWANY = 60_000;

const naBase64url = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const zBase64url = (t: string) => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
async function przepusc(dane: Uint8Array, strumien: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const czytnik = new Blob([dane as BlobPart]).stream().pipeThrough(strumien).getReader();
  const kawalki: Uint8Array[] = [];
  let dl = 0;
  for (;;) {
    const { done, value } = await czytnik.read();
    if (done) break;
    dl += value.length;
    if (dl > limit) { await czytnik.cancel(); throw new Error('za duży pokój'); }
    kawalki.push(value);
  }
  const wynik = new Uint8Array(dl);
  let o = 0;
  for (const k of kawalki) { wynik.set(k, o); o += k.length; }
  return wynik;
}

export async function spakuj(m: ManifestPokoju): Promise<string> {
  return naBase64url(await przepusc(new TextEncoder().encode(JSON.stringify(m)), new CompressionStream('deflate-raw')));
}
export async function rozpakuj(t: string): Promise<unknown> {
  if (t.length > MAKS_SPAKOWANY || !/^[A-Za-z0-9_-]+$/.test(t)) throw new Error('to nie jest zapis pokoju');
  const surowe = await przepusc(zBase64url(t), new DecompressionStream('deflate-raw'), MAKS_ROZPAKOWANY);
  return JSON.parse(new TextDecoder().decode(surowe));
}

/** Link do pokoju pod adresem tej gry (`baza` = adres strony bez zapytania). */
export async function linkPokoju(m: ManifestPokoju, baza: string): Promise<string> {
  return `${baza}?swiat=${SWIAT_GRACZA}&pokoj=${encodeURIComponent(m.id)}#p=${await spakuj(m)}`;
}
/** Kod generatora, jeśli pokój przyszedł z Kreatora (`autor_zmiany: "Kreator g1.…"`). */
export const kodZPokoju = (m: ManifestPokoju) => m.autor_zmiany?.match(/^Kreator (g\d+\.\S+)$/)?.[1] ?? null;

export type WynikWczytania = { ok: true; manifest: ManifestPokoju; skad: 'link' | 'kod' | 'json' } | { ok: false; bledy: string[] };

/** Wczytuje pokój z czegokolwiek, co gracz wkleił: link, `#p=…`, sam zapis, kod `g1.…` albo tekst JSON. */
export async function wczytajPokoj(wejscie: string): Promise<WynikWczytania> {
  const t = wejscie.trim();
  if (!t) return { ok: false, bledy: [tr('Wklej link, kod albo treść pliku .json.', 'Paste a link, a code or the contents of a .json file.')] };
  const sprawdzony = (surowy: unknown, skad: 'link' | 'kod' | 'json'): WynikWczytania => {
    const w = sprawdzPokojGracza(surowy);
    return w.ok ? { ok: true, manifest: w.manifest, skad } : { ok: false, bledy: w.bledy };
  };
  if (t.startsWith('{')) {
    try { return sprawdzony(JSON.parse(t), 'json'); } catch { return { ok: false, bledy: [tr('To wygląda na JSON, ale się nie czyta.', 'This looks like JSON but does not parse.')] }; }
  }
  const hash = t.includes('#') ? t.slice(t.indexOf('#') + 1) : t;
  const g = hash.match(/(?:^|&)g=([^&]+)/)?.[1] ?? (/^g\d+\./.test(hash) ? hash : null);
  if (g) {
    const z = czytajKod(decodeURIComponent(g));
    if ('blad' in z) return { ok: false, bledy: [z.blad] };
    const w = generujPokoj(z);
    return w.ok ? { ok: true, manifest: w.manifest, skad: 'kod' } : { ok: false, bledy: w.bledy };
  }
  const p = hash.match(/(?:^|&)p=([^&]+)/)?.[1] ?? (/^[A-Za-z0-9_-]{40,}$/.test(hash) ? hash : null);
  if (!p) return { ok: false, bledy: [tr('Nie widzę tu pokoju: link ma część „#p=…” albo „#g=…”, kod zaczyna się od „g1.”.', 'I see no room here: a link has a “#p=…” or “#g=…” part, a code starts with “g1.”.')] };
  try { return sprawdzony(await rozpakuj(p), 'link'); }
  catch (e) { return { ok: false, bledy: [tr(`Zapis pokoju jest uszkodzony (${(e as Error).message}). Link mógł się uciąć przy kopiowaniu.`, `The room data is damaged (${(e as Error).message}). The link may have been cut while copying.`)] }; }
}

// ── zapis w przeglądarce ──
/** `od` = 🛒 metka twórcy (nick jego Katedry), gdy pokój jest kupiony w Mini-Sklepie Pokojów. */
export interface MojPokoj { manifest: ManifestPokoju; zapisano: string; od?: string }
const NICK_TWORCY = /^[a-z0-9][a-z0-9-]{2,31}$/;

export function mojePokoje(): MojPokoj[] {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(KLUCZ_MOICH) ?? '[]');
    if (!Array.isArray(l)) return [];
    // każdy wpis znów przez sprawdziany — localStorage da się zmienić ręcznie
    return l.flatMap((x) => {
      const w = sprawdzPokojGracza((x as MojPokoj)?.manifest);
      const od = String((x as MojPokoj).od ?? '');
      return w.ok ? [{ manifest: w.manifest, zapisano: String((x as MojPokoj).zapisano ?? ''), ...(NICK_TWORCY.test(od) ? { od } : {}) }] : [];
    });
  } catch { return []; }
}
export function zapiszMojPokoj(m: ManifestPokoju, od?: string): { ok: boolean; komunikat: string } {
  const wszystkie = mojePokoje();
  od ??= wszystkie.find((x) => x.manifest.id === m.id)?.od;   // poprawiony kupiony pokój zostaje z metką twórcy
  const l = wszystkie.filter((x) => x.manifest.id !== m.id);
  if (l.length >= LIMIT_MOICH) return { ok: false, komunikat: tr(`Masz już ${LIMIT_MOICH} pokojów — usuń któryś, żeby zapisać nowy.`, `You already have ${LIMIT_MOICH} rooms — remove one to save a new one.`) };
  l.unshift({ manifest: m, zapisano: new Date().toISOString(), ...(od && NICK_TWORCY.test(od) ? { od } : {}) });
  try { localStorage.setItem(KLUCZ_MOICH, JSON.stringify(l)); }
  catch { return { ok: false, komunikat: tr('Przeglądarka nie ma miejsca na zapis.', 'The browser has no room left to save.') }; }
  return { ok: true, komunikat: `💾 Zapisano „${m.nazwa}” w Twoich pokojach.` };
}
export function usunMojPokoj(id: string) {
  localStorage.setItem(KLUCZ_MOICH, JSON.stringify(mojePokoje().filter((x) => x.manifest.id !== id)));
}
export const znajdzMojPokoj = (id: string) => mojePokoje().find((x) => x.manifest.id === id)?.manifest ?? null;

export function pobierzJson(m: ManifestPokoju) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`${JSON.stringify(m, null, 2)}\n`], { type: 'application/json' }));
  a.download = `${m.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export type { ZamowieniePokoju };
