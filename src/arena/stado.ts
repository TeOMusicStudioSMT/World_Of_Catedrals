/**
 * 📜🔮 ACH SQUER C — treści areny od Stada (TeOgochi Budowniczy, most `services/ArenaStada.js`): zagadki rundy i wróżby
 * Kuli. Wchodzą do gry dopiero po ✓ Suwerena w 📥 Izbie zgód (most dopisuje je do `public/arena/stado.json` i `dist/`).
 *
 * Zagadka = CEL z cechami z list gry (rodzaj, materiał, żywioł) + tytuł i wiersz PL/EN. Wiersz NIE nazywa materiału
 * (to tajemnica Runy Materiału — pieczęć 1). Wróżba = jedno zdanie nastroju przed zdarzeniem Kuli (mechanika bez zmian).
 * Zasady rozgrywki się nie zmieniają: zagadka tylko wybiera cel rundy (haszem ziarna — ta sama plansza i liczba losowań).
 *
 * Czyste (bez DOM) — tego samego `sprawdzPaczke` używa most (osobny proces generatora) i test.
 */
import { CECHY, SLOWA, type Przedmiot, type RodzajKuli } from './zasady.ts';

export interface ZagadkaStada { id: string; tytul: string; tytulEn: string; wiersz: string; wierszEn: string; cel: Przedmiot; autor?: string }
export interface WrozbaKuli { id: string; rodzaj: RodzajKuli; pl: string; en: string; autor?: string }
export interface PaczkaStada { zagadki: ZagadkaStada[]; wrozby: WrozbaKuli[] }

/** Zdarzenia Kuli, do których Stado pisze wróżby (`nic` nie ma czego zapowiadać). */
export const RODZAJE_WROZB: readonly RodzajKuli[] = ['podpowiedz', 'nagroda', 'pulapka', 'skrot', 'przedmiot'];
export const MAX_ZAGADEK = 200, MAX_WROZB = 300;

const tekst = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const bezOgonkow = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
/** Słowa, którymi wiersz zdradziłby materiał (PL z odmianą przez rdzeń, EN). */
const ZDRADZA: Record<string, string[]> = {
  zloto: ['zlot', 'gold'], srebro: ['srebr', 'silver'], krysztal: ['krysztal', 'crystal'], drewno: ['drewn', 'drzew', 'wood', 'timber'],
};

/** Zagadka od modelu / z pliku → czysta zagadka albo błędy (po polsku, do poprawki modelu). */
export function sprawdzZagadke(x: unknown, id = ''): { zagadka: ZagadkaStada | null; bledy: string[] } {
  const b: string[] = [];
  const z = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const c = (z.cel && typeof z.cel === 'object' ? z.cel : z) as Record<string, unknown>;
  const cel = { rodzaj: String(c.rodzaj ?? ''), material: String(c.material ?? ''), zywiol: String(c.zywiol ?? '') };
  for (const k of ['rodzaj', 'material', 'zywiol'] as const) if (!(CECHY[k] as readonly string[]).includes(cel[k])) b.push(`${k} „${cel[k]}” spoza listy: ${CECHY[k].join(', ')}`);
  const tytul = tekst(z.tytul, 60), tytulEn = tekst(z.tytulEn, 60), wiersz = tekst(z.wiersz, 320), wierszEn = tekst(z.wierszEn, 320);
  if (tytul.length < 3) b.push('tytul: 3–60 znaków');
  if (tytulEn.length < 3) b.push('tytulEn: 3–60 znaków');
  if (wiersz.length < 20) b.push('wiersz: 20–320 znaków');
  if (wierszEn.length < 20) b.push('wierszEn: 20–320 znaków');
  if ((CECHY.material as readonly string[]).includes(cel.material)) {
    const wszystko = bezOgonkow(`${tytul} ${tytulEn} ${wiersz} ${wierszEn}`);
    const zdrada = ZDRADZA[cel.material].find((r) => wszystko.includes(r));
    if (zdrada) b.push(`tytuł/wiersz zdradza materiał (${SLOWA[cel.material]}: „${zdrada}…”) — materiał ma być tajemnicą Runy Materiału`);
  }
  return b.length ? { zagadka: null, bledy: b } : { zagadka: { id, tytul, tytulEn, wiersz, wierszEn, cel, ...(z.autor ? { autor: tekst(z.autor, 40) } : {}) }, bledy: [] };
}

export function sprawdzWrozbe(x: unknown, id = ''): { wrozba: WrozbaKuli | null; bledy: string[] } {
  const b: string[] = [];
  const z = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const rodzaj = String(z.rodzaj ?? '') as RodzajKuli;
  if (!RODZAJE_WROZB.includes(rodzaj)) b.push(`rodzaj wróżby „${rodzaj}” spoza listy: ${RODZAJE_WROZB.join(', ')}`);
  const pl = tekst(z.pl, 140), en = tekst(z.en, 140);
  if (pl.length < 8) b.push('wróżba pl: 8–140 znaków');
  if (en.length < 8) b.push('wróżba en: 8–140 znaków');
  return b.length ? { wrozba: null, bledy: b } : { wrozba: { id, rodzaj, pl, en, ...(z.autor ? { autor: tekst(z.autor, 40) } : {}) }, bledy: [] };
}

/** Plik `stado.json` → paczka (złe wpisy po cichu odpadają — gra ma grać, nie się wywracać). */
export function czytajPaczke(j: unknown): PaczkaStada {
  const d = (j && typeof j === 'object' ? j : {}) as { zagadki?: unknown[]; wrozby?: unknown[] };
  const zagadki = (Array.isArray(d.zagadki) ? d.zagadki : []).slice(0, MAX_ZAGADEK)
    .map((x, i) => sprawdzZagadke(x, String((x as { id?: unknown })?.id ?? `z${i}`)).zagadka).filter((x): x is ZagadkaStada => !!x);
  const wrozby = (Array.isArray(d.wrozby) ? d.wrozby : []).slice(0, MAX_WROZB)
    .map((x, i) => sprawdzWrozbe(x, String((x as { id?: unknown })?.id ?? `w${i}`)).wrozba).filter((x): x is WrozbaKuli => !!x);
  return { zagadki, wrozby };
}
