/**
 * ⚖️ Zasady akcji escape roomu (RooM Companion Faza 2a). Czyste: bez DOM i three.js, więc te same dla gracza
 * (karta, kule, pokrętła w grze) i dla Towarzysza (agent, Wyrocznia, symulator w Node). Tu decyduje się, czy
 * odpowiedź jest dobra i co gracz o tym przeczyta — karta i świat agenta tylko to pokazują.
 */
import { t } from '../jezyk.ts';
import { naOdpowiedz, type Akcja } from './manifest.ts';

type A<R extends Akcja['rodzaj']> = Extract<Akcja, { rodzaj: R }>;
export interface Ocena { dobrze: boolean; trafione: number }

// ── 🧩 zagadka ──
export const dobreHaslo = (a: Pick<A<'zagadka'>, 'odpowiedzi'>, tekst: string): boolean =>
  !!naOdpowiedz(tekst) && a.odpowiedzi.some((o) => naOdpowiedz(o) === naOdpowiedz(tekst));
export const opisHasla = (dobrze: boolean, a: Pick<A<'zagadka'>, 'po'>, prob: number): string =>
  dobrze ? `✓ ${a.po || t('Rozwiązane.', 'Solved.')}` : prob > 1 ? t(`To nie to (${prob}).`, `That’s not it (${prob}).`) : t('To nie to.', 'That’s not it.');

// ── 🧭 astrolabium ──
/** Położenie tarczy zawinięte w zakres jej pozycji. */
export const zawin = (p: number, n: number): number => ((p % n) + n) % n;
export function ocenKurs(a: Pick<A<'kurs'>, 'tarcze'>, ustawienia: readonly number[]): Ocena {
  const trafione = a.tarcze.filter((t, i) => zawin(ustawienia[i] ?? 0, t.pozycje.length) === t.dobra).length;
  return { dobrze: trafione === a.tarcze.length, trafione };
}
export const opisKursu = (o: Ocena, a: Pick<A<'kurs'>, 'tarcze' | 'po'>): string =>
  o.dobrze ? `✓ ${a.po || t('Kurs wyznaczony.', 'Course plotted.')}`
    : o.trafione ? t(`Igła drży i opada: ${o.trafione} z ${a.tarcze.length} tarcz wskazuje kurs.`, `The needle trembles and falls: ${o.trafione} of ${a.tarcze.length} dials point the course.`) : t('Igła ani drgnie: żadna tarcza nie wskazuje kursu.', 'The needle does not stir: no dial points the course.');

// ── ⚗️ kociołek ──
/** `trafione` = ile pierwszych składników było dobrych (kolejność się liczy). */
export function ocenWywar(a: Pick<A<'receptura'>, 'kolejnosc'>, wkociole: readonly number[]): Ocena & { zaMalo: boolean } {
  let trafione = 0;
  while (trafione < a.kolejnosc.length && wkociole[trafione] === a.kolejnosc[trafione]) trafione++;
  const zaMalo = wkociole.length < a.kolejnosc.length;
  return { dobrze: !zaMalo && trafione === a.kolejnosc.length && wkociole.length === a.kolejnosc.length, trafione, zaMalo };
}
export const opisWywaru = (o: Ocena & { zaMalo: boolean }, a: Pick<A<'receptura'>, 'kolejnosc' | 'po'>): string =>
  o.dobrze ? `✓ ${a.po || t('Eliksir uwarzony.', 'Elixir brewed.')}`
    : o.zaMalo ? t(`Za mało składników: receptura ma ich ${a.kolejnosc.length}.`, `Too few ingredients: the recipe has ${a.kolejnosc.length}.`)
    : o.trafione ? t(`Wywar mętnieje — ${o.trafione === 1 ? 'dobry był tylko pierwszy składnik' : `dobre były tylko ${o.trafione} pierwsze składniki`}. Wylewasz i zaczynasz od nowa.`, `The brew clouds — ${o.trafione === 1 ? 'only the first ingredient was right' : `only the first ${o.trafione} ingredients were right`}. You pour it out and start again.`)
    : t('Wywar od razu mętnieje — już pierwszy składnik był zły. Wylewasz i zaczynasz od nowa.', 'The brew clouds at once — the very first ingredient was wrong. You pour it out and start again.');

// ── 🕯️ kule w kolejności ──
export type WynikZnicza = 'zapalony' | 'gotowe' | 'juz' | 'zgasly' | 'osloniete' | 'brak';
/** Grupa ma `n` kul, płonie `zapalone` pierwszych; dotknięcie kuli nr `kolejnosc` (od 1). */
export function zapalKule(zapalone: number, n: number, kolejnosc: number): { zapalone: number; wynik: Exclude<WynikZnicza, 'brak'> } {
  if (zapalone >= n || kolejnosc <= zapalone) return { zapalone, wynik: 'juz' };
  if (kolejnosc !== zapalone + 1) return { zapalone: 0, wynik: 'zgasly' };
  return { zapalone: zapalone + 1, wynik: zapalone + 1 === n ? 'gotowe' : 'zapalony' };
}
export const opisKuli = (w: WynikZnicza, a: Pick<A<'znicz'>, 'po'>, nazwa: string): string =>
  w === 'zgasly' ? t('💨 Wszystkie kule gasną — nie ta kolejność. Zacznij od nowa.', '💨 All the orbs go out — wrong order. Start again.')
    : w === 'osloniete' ? t('🛡️ Płomienie przygasły, ale relikt Krzemika je osłonił. To nie ta kula.', '🛡️ The flames dimmed, but Flintling’s relic shielded them. Wrong orb.')
    : w === 'juz' ? t(`${nazwa || 'Kula'} już płonie.`, `${nazwa || 'The orb'} is already burning.`)
    : a.po || t(`✨ ${nazwa || 'Kula'} rozbłyska.`, `✨ ${nazwa || 'The orb'} flares up.`);

// ── 🔁 pokrętło ──
export const obrocPokretlo = (poz: number, a: Pick<A<'pokretlo'>, 'pozycje'>): number => (poz + 1) % a.pozycje.length;
export const opisPokretla = (poz: number, a: Pick<A<'pokretlo'>, 'pozycje' | 'dobra' | 'po'>, nazwa: string): string =>
  poz === a.dobra && a.po ? a.po : t(`🔁 ${nazwa} patrzy teraz: ${a.pozycje[poz]}`, `🔁 ${nazwa} now faces: ${a.pozycje[poz]}`);

/** 🔒 Komunikat zamkniętej rzeczy. */
export const opisZamkniecia = (a: Pick<Akcja, 'zamkniete'>): string => `🔒 ${a.zamkniete ?? t('Zamknięte. Czegoś jeszcze brakuje.', 'Locked. Something is still missing.')}`;
