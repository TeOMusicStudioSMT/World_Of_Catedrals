/**
 * 🌱 Punkty Nasiona: każde odkrycie (flaga) w każdym świecie raz na zawsze. Księga rośnie tylko w górę — „↺ Od nowa”
 * świata kasuje flagi, ale nie to, czego Towarzysz już się nauczył. Klucz w księdze: `<świat>/<flaga>`
 * (pokoje gracza z Kreatora mają własny świat `moje-pokoje.<id>`, więc też się liczą).
 *
 * Punkty idą w gałąź wybraną w drzewku (kierunek rozwoju); bez wybranego kierunku czekają jako wolne.
 */
import { PIEN, GALEZIE, type IdGalezi } from './drzewko.ts';

const KLUCZ = 'room-companion:nasiono';
const FLAGI = 'swiaty-katedry:flagi:';
const MAX_KSIEGI = 5000;

export interface StanNasiona { ksiega: string[]; kierunek: IdGalezi | null; rozdane: Record<IdGalezi, number> }

const pusty = (): StanNasiona => ({ ksiega: [], kierunek: null, rozdane: { swiatlo: 0, mechanizm: 0, slowo: 0 } });

/** Przedrostek zapisu biegu Towarzysza (tryb oglądania). */
const AGENTA = 'towarzysz.';

export function czytajNasiono(): StanNasiona {
  const s = pusty();
  try {
    const v = JSON.parse(localStorage.getItem(KLUCZ) ?? '{}') as Partial<StanNasiona>;
    // odkrycia biegu Towarzysza (zapis `towarzysz.<świat>`) nie rosną w Nasiono gracza — sprząta też wpis, który wszedł przed poprawką
    if (Array.isArray(v.ksiega)) s.ksiega = v.ksiega.filter((x): x is string => typeof x === 'string' && !x.startsWith(AGENTA)).slice(0, MAX_KSIEGI);
    if (v.kierunek && v.kierunek in s.rozdane) s.kierunek = v.kierunek;
    for (const g of Object.keys(s.rozdane) as IdGalezi[]) {
      const n = v.rozdane?.[g];
      if (Number.isInteger(n) && (n as number) > 0) s.rozdane[g] = n as number;
    }
  } catch { /* od Nasiona */ }
  return rozdaj(s);
}

const zapisz = (s: StanNasiona) => localStorage.setItem(KLUCZ, JSON.stringify(s));

/** Wolne punkty (po pniu, przed wydaniem w gałęzie). */
export const wolne = (s: StanNasiona) => Math.max(0, s.ksiega.length - PIEN.at(-1)!.prog - Object.values(s.rozdane).reduce((a, b) => a + b, 0));

/** Wolne punkty wpadają w wybrany kierunek (do pełnej gałęzi; nadmiar zostaje wolny). */
function rozdaj(s: StanNasiona): StanNasiona {
  if (!s.kierunek) return s;
  const pelna = GALEZIE.find((g) => g.id === s.kierunek)!.umiejetnosci.at(-1)!.prog;
  s.rozdane[s.kierunek] += Math.min(wolne(s), Math.max(0, pelna - s.rozdane[s.kierunek]));
  return s;
}

/** Dopisuje odkrycia do księgi; zwraca nowy stan (zapisany, gdy coś przybyło). */
export function zasil(swiat: string, flagi: string[]): StanNasiona {
  const s = czytajNasiono();
  const znane = new Set(s.ksiega);
  let nowe = 0;
  for (const f of flagi) { const k = `${swiat}/${f}`; if (!znane.has(k) && s.ksiega.length < MAX_KSIEGI) { znane.add(k); s.ksiega.push(k); nowe++; } }
  if (nowe) zapisz(rozdaj(s));
  return s;
}

/** Zbiera odkrycia ze wszystkich światów w tej przeglądarce (także zdobyte przed Fazą 1). */
export function zbierzOdkrycia(): StanNasiona {
  let s = czytajNasiono();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith(FLAGI) || k.startsWith(FLAGI + AGENTA)) continue;   // świat agenta: osobny zapis, nie Twoje odkrycia
    try { const l: unknown = JSON.parse(localStorage.getItem(k) ?? '[]'); if (Array.isArray(l)) s = zasil(k.slice(FLAGI.length), l.filter((x): x is string => typeof x === 'string')); } catch { /* pomiń */ }
  }
  return s;
}

/** Gracz wskazuje kierunek rozwoju; już wydane punkty zostają w swoich gałęziach. */
export function wybierzKierunek(g: IdGalezi | null): StanNasiona {
  const s = czytajNasiono();
  s.kierunek = g;
  zapisz(rozdaj(s));
  return s;
}
