/**
 * 🧭 Strony pokoju dla Towarzysza: gracz widzi, że skrzynia stoi pod wschodnią ścianą, a podpowiedź skarbu mówi
 * „przy grodzi, z dala od ognia”. Agent nie widzi obrazu, więc dostaje to samo słowami — i może tam pójść (`idz`).
 * Zgodnie z pokojami Prologu: północ = −z, południe = +z (wejście), wschód = +x, zachód = −x.
 */
import { EN } from '../../jezyk.ts';
import type { Punkt } from '../../silnik/dojscie.ts';

export const KIERUNKI = ['polnoc', 'poludnie', 'wschod', 'zachod', 'polnocny-wschod', 'polnocny-zachod', 'poludniowy-wschod', 'poludniowy-zachod', 'srodek'] as const;
export type Kierunek = (typeof KIERUNKI)[number];

const WEKTOR: Record<Kierunek, [number, number]> = {
  polnoc: [0, -1], poludnie: [0, 1], wschod: [1, 0], zachod: [-1, 0],
  'polnocny-wschod': [1, -1], 'polnocny-zachod': [-1, -1], 'poludniowy-wschod': [1, 1], 'poludniowy-zachod': [-1, 1], srodek: [0, 0],
};
const OPIS: Record<Kierunek, string> = EN ? {
  polnoc: 'by the north wall', poludnie: 'by the south wall', wschod: 'by the east wall', zachod: 'by the west wall',
  'polnocny-wschod': 'in the NE corner', 'polnocny-zachod': 'in the NW corner', 'poludniowy-wschod': 'in the SE corner', 'poludniowy-zachod': 'in the SW corner', srodek: 'in the middle',
} : {
  polnoc: 'pod ścianą północną', poludnie: 'pod ścianą południową', wschod: 'pod ścianą wschodnią', zachod: 'pod ścianą zachodnią',
  'polnocny-wschod': 'w kącie płn.-wsch.', 'polnocny-zachod': 'w kącie płn.-zach.', 'poludniowy-wschod': 'w kącie płd.-wsch.', 'poludniowy-zachod': 'w kącie płd.-zach.', srodek: 'na środku',
};

const CZESCI: Record<string, 'polnoc' | 'poludnie' | 'wschod' | 'zachod' | 'srodek'> = {
  pn: 'polnoc', pln: 'polnoc', polnoc: 'polnoc', polnocny: 'polnoc', polnocna: 'polnoc', n: 'polnoc',
  pd: 'poludnie', pld: 'poludnie', poludnie: 'poludnie', poludniowy: 'poludnie', poludniowa: 'poludnie', s: 'poludnie',
  wsch: 'wschod', wschod: 'wschod', wschodni: 'wschod', wschodnia: 'wschod', e: 'wschod',
  zach: 'zachod', zachod: 'zachod', zachodni: 'zachod', zachodnia: 'zachod', w: 'zachod',
  srodek: 'srodek', centrum: 'srodek',
  // po angielsku (model w EN)
  north: 'polnoc', northern: 'polnoc', south: 'poludnie', southern: 'poludnie', east: 'wschod', eastern: 'wschod', west: 'zachod', western: 'zachod',
  centre: 'srodek', center: 'srodek', middle: 'srodek',
};
/** Nazwy kierunków dla modelu: po angielsku w EN (czytajKierunek przyjmuje obie). */
const NAZWA_EN: Record<Kierunek, string> = {
  polnoc: 'north', poludnie: 'south', wschod: 'east', zachod: 'west', 'polnocny-wschod': 'north-east', 'polnocny-zachod': 'north-west',
  'poludniowy-wschod': 'south-east', 'poludniowy-zachod': 'south-west', srodek: 'centre',
};
export const nazwaKierunku = (k: Kierunek): string => (EN ? NAZWA_EN[k] : k);
const SKROTY_EN: Record<string, Kierunek> = { northeast: 'polnocny-wschod', northwest: 'polnocny-zachod', southeast: 'poludniowy-wschod', southwest: 'poludniowy-zachod', ne: 'polnocny-wschod', nw: 'polnocny-zachod', se: 'poludniowy-wschod', sw: 'poludniowy-zachod' };
/** „północny wschód”, „Wschód”, „pd-zach”, „polnocny_wschod” → strona; null = nie ma takiej (np. „wschodnia ściana”). */
export function czytajKierunek(t: string): Kierunek | null {
  const slowa = t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '').split(/[^a-z]+/).filter(Boolean);
  if (slowa.length === 1 && SKROTY_EN[slowa[0]]) return SKROTY_EN[slowa[0]];
  const czesci = slowa.map((c) => CZESCI[c]);
  if (!czesci.length || czesci.length > 2 || czesci.some((c) => !c)) return null;
  if (czesci.length === 1) return czesci[0];
  const pion = czesci.find((c) => c === 'polnoc' || c === 'poludnie'), poziom = czesci.find((c) => c === 'wschod' || c === 'zachod');
  return pion && poziom ? (`${pion === 'polnoc' ? 'polnocny' : 'poludniowy'}-${poziom}` as Kierunek) : null;
}

/** Strona, po której stoi punkt (zewnętrzne 40% pokoju w każdą stronę = przy ścianie). */
export function stronaPunktu(wymiary: { x: number; z: number }, x: number, z: number): Kierunek {
  const sx = x > wymiary.x * 0.2 ? 1 : x < -wymiary.x * 0.2 ? -1 : 0;
  const sz = z > wymiary.z * 0.2 ? 1 : z < -wymiary.z * 0.2 ? -1 : 0;
  return (Object.keys(WEKTOR) as Kierunek[]).find((k) => WEKTOR[k][0] === sx && WEKTOR[k][1] === sz)!;
}
export const opisStrony = (k: Kierunek) => OPIS[k];

/** Gdzie iść, żeby stanąć po danej stronie (metr od ścian; trasa i tak znajdzie najbliższe wolne miejsce). */
export function punktKierunku(wymiary: { x: number; z: number }, k: Kierunek): Punkt {
  const [sx, sz] = WEKTOR[k];
  return { x: sx * Math.max(0, wymiary.x / 2 - 1), z: sz * Math.max(0, wymiary.z / 2 - 1) };
}
