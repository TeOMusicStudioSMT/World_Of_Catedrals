/**
 * 🔁 Pokrętła (§5, Komnata Składnicy): obracane rzeczy escape roomu. Klik = następne położenie (zgodnie ze wskazówkami
 * zegara, patrząc z góry). Flaga `daje` jest TYLKO w położeniu `dobra` — obrót dalej ją zabiera, więc przeklikanie
 * wszystkich położeń niczego nie otwiera. Położenia pamięta przeglądarka (`swiaty-katedry:pokretla:<swiat>`, klucz
 * `<pokój>/<obiekt>`), jak flagi; „Zacznij od nowa” czyści i to.
 *
 * Obrót: położenie 0 = `obrot` z manifestu, każde następne = −360°/n. Autor ustawia `obrot` tak, by położenie 0
 * patrzyło tam, co mówi `pozycje[0]` (przód bryły = +Z, więc obrot 180 = na północ, −Z).
 */
import * as THREE from 'three';
import type { Obiekt } from './manifest.ts';
import type { ElementPokoju } from './pokoj.ts';
import { obrocPokretlo } from './zasady.ts';

export const kluczPokretel = (swiat: string) => `swiaty-katedry:pokretla:${swiat}`;
type Pokretlo = Extract<NonNullable<Obiekt['akcja']>, { rodzaj: 'pokretlo' }>;

export interface Pokretla {
  /** Położenie (indeks w `pozycje`). */
  polozenie(id: string): number;
  /** Obraca o krok; zwraca nowe położenie. */
  obroc(id: string): number;
  /** Dosuwa widoczny obrót do docelowego (płynnie). */
  krok(dt: number): void;
  stan(): Record<string, number>;
}

export function utworzPokretla(swiat: string, pokoj: string, elementy: Map<string, ElementPokoju>,
  flagi: { daj(f?: string): boolean; zabierz(f?: string): boolean }, zapisuj: boolean): Pokretla {
  let zapisane: Record<string, number> = {};
  try { const j: unknown = JSON.parse(localStorage.getItem(kluczPokretel(swiat)) ?? '{}'); if (j && typeof j === 'object') zapisane = j as Record<string, number>; } catch { /* od zera */ }
  const pokretla = new Map<string, { el: ElementPokoju; a: Pokretlo; poz: number; cel: number }>();
  const katDla = (el: ElementPokoju, a: Pokretlo, poz: number) => THREE.MathUtils.degToRad((el.def as Obiekt).obrot - (poz * 360) / a.pozycje.length);
  const zgodnoscFlagi = (a: Pokretlo, poz: number) => { if (poz === a.dobra) flagi.daj(a.daje); else flagi.zabierz(a.daje); };
  for (const el of elementy.values()) {
    const a = (el.def as Obiekt).akcja;
    if (el.rodzaj !== 'obiekt' || a?.rodzaj !== 'pokretlo') continue;
    const z = zapisane[`${pokoj}/${el.id}`];
    const poz = Number.isInteger(z) && z >= 0 && z < a.pozycje.length ? z : a.start;
    const kat = katDla(el, a, poz);
    el.grupa.rotation.y = kat;
    pokretla.set(el.id, { el, a, poz, cel: kat });
    zgodnoscFlagi(a, poz);   // flaga zgodna z położeniem także po „cofnij” w przeglądarce czy zmianie manifestu
  }
  const zapisz = () => {
    if (!zapisuj) return;
    for (const [id, p] of pokretla) zapisane[`${pokoj}/${id}`] = p.poz;
    localStorage.setItem(kluczPokretel(swiat), JSON.stringify(zapisane));
  };
  return {
    polozenie: (id) => pokretla.get(id)?.poz ?? -1,
    obroc(id) {
      const p = pokretla.get(id);
      if (!p) return -1;
      p.poz = obrocPokretlo(p.poz, p.a);
      p.cel -= (Math.PI * 2) / p.a.pozycje.length;   // zawsze w tę samą stronę, bez cofania przez pełny obrót
      zgodnoscFlagi(p.a, p.poz);
      zapisz();
      return p.poz;
    },
    krok(dt) {
      for (const p of pokretla.values()) {
        const r = p.el.grupa.rotation;
        const d = p.cel - r.y;
        r.y = Math.abs(d) < 1e-3 ? p.cel : r.y + d * Math.min(1, dt * 7);
      }
    },
    stan: () => Object.fromEntries([...pokretla].map(([id, p]) => [id, p.poz])),
  };
}
