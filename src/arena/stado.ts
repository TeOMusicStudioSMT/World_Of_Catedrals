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
import { CECHY, type Przedmiot, type RodzajKuli } from './zasady.ts';

export interface ZagadkaStada { id: string; tytul: string; tytulEn: string; wiersz: string; wierszEn: string; cel: Przedmiot; autor?: string }
export interface WrozbaKuli { id: string; rodzaj: RodzajKuli; pl: string; en: string; autor?: string }
export interface PaczkaStada { zagadki: ZagadkaStada[]; wrozby: WrozbaKuli[] }

/** Zdarzenia Kuli, do których Stado pisze wróżby (`nic` nie ma czego zapowiadać). */
export const RODZAJE_WROZB: readonly RodzajKuli[] = ['podpowiedz', 'nagroda', 'pulapka', 'skrot', 'przedmiot'];
export const MAX_ZAGADEK = 200, MAX_WROZB = 300;

const tekst = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const bezOgonkow = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
/** Id z listy, choćby model napisał je z ogonkami („kryształ”, „ogień”, „podpowiedź”) — czyste. */
const naId = (v: unknown) => bezOgonkow(String(v ?? '')).trim();
const slowaTekstu = (s: string) => bezOgonkow(s).split(/[^a-z0-9]+/).filter(Boolean);
/**
 * Tworzywo w tytule/wierszu: materiał to tajemnica Runy Materiału, więc wiersz nie mówi o ŻADNYM tworzywie — ani o
 * prawdziwym (zdrada), ani o innym (fałszywy trop: „metalowe zęby” przy drewnianym kluczu). Początki słów (PL odmiana, EN).
 */
export const TWORZYWA: readonly string[] = [   // początki słów
  'zlot', 'zloc', 'gold', 'gilded', 'gilt', 'srebr', 'silver', 'krysztal', 'crystal', 'szkl', 'glass',
  'drewn', 'drewien', 'wood', 'timber', 'metal', 'zardzew', 'zelaz', 'iron', 'stalow', 'steel',
  'bronze', 'miedzian', 'copper', 'mosiad', 'brass', 'kamien', 'kamieni', 'stone', 'marmur', 'marble',
];
/** Całe słowa (krótkie rdzenie dałyby fałszywe trafienia: „rdzeń”, „między”, „lead the way”). */
const TWORZYWA_SLOWA = new Set(['stal', 'stali', 'rdza', 'rdzy', 'rust', 'rusty', 'rusted', 'braz', 'brazu', 'miedz', 'miedzi', 'cyna', 'cyny', 'tin']);
const tworzywoW = (tekst: string) => slowaTekstu(tekst).find((w) => TWORZYWA_SLOWA.has(w) || TWORZYWA.some((r) => w.startsWith(r))) ?? null;
/** Liczby w wróżbie: zdarzenia Kuli nie mają stałych liczb (skrót niesie różnie), więc wróżba ich nie obiecuje. */
const LICZEBNIKI = new Set(['dwa', 'dwie', 'dwoch', 'dwu', 'trzy', 'trzech', 'cztery', 'czterech', 'szesc', 'siedem', 'osiem', 'dziewiec', 'dziesiec',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twice', 'thrice']);
/**
 * Wróżba to OBRAZ nastroju, nie etykieta zdarzenia: mały model przepisywał objaśnienia z promptu („Utrata tury”,
 * „Premia ruchu”, „Przeniesienie”) — to nic nie wnosi i zdradza zdarzenie, zanim Kula je pokaże. Początki słów PL/EN.
 */
export const MECHANIKA: readonly string[] = [
  'tura', 'tury', 'ture', 'turze', 'turn', 'premi', 'bonus', 'nagrod', 'reward', 'pulapk', 'trap', 'skrot', 'shortcut',
  'przeniesien', 'relocat', 'teleport', 'znalezisk', 'podpowiedz', 'hint', 'wskazowk', 'kostk', 'kosc', 'rzut', 'dice',
];
const MECHANIKA_SLOWA = new Set(['cel', 'celu', 'goal', 'pole', 'pola', 'pol', 'square', 'squares', 'tile', 'tiles', 'ruch', 'ruchu', 'move', 'movement']);
const mechanikaW = (tekst: string) => slowaTekstu(tekst).find((w) => MECHANIKA_SLOWA.has(w) || MECHANIKA.some((r) => w.startsWith(r))) ?? null;
/** Najmniej słów w wróżbie (pełne zdanie, nie etykieta). */
export const MIN_SLOW_WROZBY = 4;
const liczbaW = (tekst: string) => slowaTekstu(tekst).find((w) => /\d/.test(w) || LICZEBNIKI.has(w)) ?? null;

/** Zagadka od modelu / z pliku → czysta zagadka albo błędy (po polsku, do poprawki modelu). */
export function sprawdzZagadke(x: unknown, id = ''): { zagadka: ZagadkaStada | null; bledy: string[] } {
  const b: string[] = [];
  const z = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const c = (z.cel && typeof z.cel === 'object' ? z.cel : z) as Record<string, unknown>;
  const cel = { rodzaj: naId(c.rodzaj), material: naId(c.material), zywiol: naId(c.zywiol) };
  for (const k of ['rodzaj', 'material', 'zywiol'] as const) if (!(CECHY[k] as readonly string[]).includes(cel[k])) b.push(`${k} „${cel[k]}” spoza listy: ${CECHY[k].join(', ')}`);
  const tytul = tekst(z.tytul, 60), tytulEn = tekst(z.tytulEn, 60), wiersz = tekst(z.wiersz, 320), wierszEn = tekst(z.wierszEn, 320);
  if (tytul.length < 3) b.push('tytul: 3–60 znaków');
  if (tytulEn.length < 3) b.push('tytulEn: 3–60 znaków');
  if (wiersz.length < 20) b.push('wiersz: 20–320 znaków');
  if (wierszEn.length < 20) b.push('wierszEn: 20–320 znaków');
  const trop = tworzywoW(`${tytul} ${tytulEn} ${wiersz} ${wierszEn}`);
  if (trop) b.push(`tytuł/wiersz mówi o tworzywie („${trop}”) — nie wolno nazywać żadnego materiału ani metalu, drewna, kamienia (materiał celu jest tajemnicą Runy Materiału, inny materiał to fałszywy trop)`);
  return b.length ? { zagadka: null, bledy: b } : { zagadka: { id, tytul, tytulEn, wiersz, wierszEn, cel, ...(z.autor ? { autor: tekst(z.autor, 40) } : {}) }, bledy: [] };
}

export function sprawdzWrozbe(x: unknown, id = ''): { wrozba: WrozbaKuli | null; bledy: string[] } {
  const b: string[] = [];
  const z = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const rodzaj = naId(z.rodzaj) as RodzajKuli;
  if (!RODZAJE_WROZB.includes(rodzaj)) b.push(`rodzaj wróżby „${rodzaj}” spoza listy: ${RODZAJE_WROZB.join(', ')}`);
  const pl = tekst(z.pl, 140), en = tekst(z.en, 140);
  if (pl.length < 8) b.push('wróżba pl: 8–140 znaków');
  if (en.length < 8) b.push('wróżba en: 8–140 znaków');
  for (const [jez, t] of [['pl', pl], ['en', en]] as const) if (t.length >= 8 && slowaTekstu(t).length < MIN_SLOW_WROZBY) b.push(`wróżba ${jez} to etykieta, nie zdanie („${t}”) — napisz obraz nastroju, co najmniej ${MIN_SLOW_WROZBY} słowa`);
  const mech = mechanikaW(`${pl} ${en}`);
  if (mech) b.push(`wróżba nazywa zdarzenie albo zasadę („${mech}”) — Kula nie zdradza, co się stanie; napisz obraz nastroju (dźwięk, światło, cień, posadzka)`);
  const liczba = liczbaW(`${pl} ${en}`);
  if (liczba) b.push(`wróżba zawiera liczbę („${liczba}”) — Kula nie obiecuje liczb (ile pól, ile tur), tylko nastrój`);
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
