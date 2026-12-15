/**
 * 🤖 Ruchy Towarzysza (RooM Companion Faza 2a): JEDYNE, co agent może zrobić w pokoju — to samo, co gracz klika.
 * Model odpowiada tekstem; `czytajRuch` wyciąga z niego jeden obiekt JSON i przepuszcza tylko ruchy z białej listy,
 * z twardymi limitami długości. Tekst pokoju (także z linku gracza) jest dla agenta danymi: może co najwyżej
 * zmarnować kroki, bo poza tą listą nic się nie wykona.
 *
 * `idz` prowadzi pod ścianę albo w kąt (strony świata, jak w podpowiedziach skarbów) — tam, gdzie gracz po prostu podchodzi.
 *
 * Numery (`wybierz`, numery tarcz i składników) liczą się od 1 — tak, jak agent widzi listy w opisie widoku.
 */
import { KIERUNKI, czytajKierunek, type Kierunek } from './miejsca.ts';

export const RUCHY = ['uzyj', 'podejdz', 'idz', 'odpowiedz', 'podpowiedz', 'ustaw_tarcze', 'warz', 'wybierz', 'zanotuj', 'zamknij'] as const;
export type NazwaRuchu = (typeof RUCHY)[number];
export type Wybor = number | string;

export type Ruch =
  | { ruch: 'uzyj' | 'podejdz'; cel: string }
  | { ruch: 'idz'; kierunek: Kierunek }
  | { ruch: 'odpowiedz' | 'zanotuj'; tekst: string }
  | { ruch: 'podpowiedz' | 'zamknij' }
  | { ruch: 'ustaw_tarcze'; pozycje: Wybor[] }
  | { ruch: 'warz'; skladniki: Wybor[] }
  | { ruch: 'wybierz'; n: number };

export interface WynikRuchu {
  /** false = ruch niepoprawny albo niewykonalny (zły cel, nie ten moment); taki krok się liczy, ale nic nie zmienia. */
  ok: boolean;
  /** Co gracz by zobaczył: komunikat, wynik karty, powód odmowy. */
  tekst: string;
  /** Nowe odkrycie, skarb albo pokój. */
  postep: boolean;
  /** Bieg się skończył: Brama wpisała ukończenie albo agent wyszedł z pokoju gracza drzwiami powrotu. */
  koniec?: 'ukonczenie' | 'wyjscie';
}

export const LIMITY_RUCHU = { tekst: 120, notatka: 200, mysl: 300, lista: 12, id: 64 } as const;

/** Jedna linijka dla dziennika i promptu: `uzyj(lada)`, `odpowiedz("kolęda")`. */
export function opiszRuch(r: Ruch): string {
  switch (r.ruch) {
    case 'uzyj': case 'podejdz': return `${r.ruch}(${r.cel})`;
    case 'idz': return `idz(${r.kierunek})`;
    case 'odpowiedz': case 'zanotuj': return `${r.ruch}(${JSON.stringify(r.tekst)})`;
    case 'ustaw_tarcze': return `ustaw_tarcze(${JSON.stringify(r.pozycje)})`;
    case 'warz': return `warz(${JSON.stringify(r.skladniki)})`;
    case 'wybierz': return `wybierz(${r.n})`;
    default: return `${r.ruch}()`;
  }
}

/** Pierwszy kompletny obiekt JSON w tekście (model lubi dopisać zdanie przed albo blok ```json). */
function wyciagnijJson(t: string): unknown {
  const start = t.indexOf('{');
  if (start < 0) return undefined;
  let glebokosc = 0, wNapisie = false, ucieczka = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (wNapisie) { if (ucieczka) ucieczka = false; else if (c === '\\') ucieczka = true; else if (c === '"') wNapisie = false; continue; }
    if (c === '"') wNapisie = true;
    else if (c === '{') glebokosc++;
    else if (c === '}' && --glebokosc === 0) { try { return JSON.parse(t.slice(start, i + 1)); } catch { return undefined; } }
  }
  return undefined;
}

const napis = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);
const lista = (v: unknown): Wybor[] | null => {
  if (!Array.isArray(v) || !v.length || v.length > LIMITY_RUCHU.lista) return null;
  const w = v.map((x) => (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 99 ? x : napis(x, 40)));
  return w.every((x) => x !== null) ? (w as Wybor[]) : null;
};

export type Odczyt = { ok: true; ruch: Ruch; mysl: string } | { ok: false; blad: string };

/** 🔍 Ruch z odpowiedzi modelu (tekst albo gotowy obiekt). Każdy błąd ma powód, który agent dostanie w następnym kroku. */
export function czytajRuch(surowy: unknown): Odczyt {
  const v = typeof surowy === 'string' ? wyciagnijJson(surowy) : surowy;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, blad: 'odpowiedz jednym obiektem JSON: {"mysl": "…", "ruch": "…", …}' };
  const o = v as Record<string, unknown>;
  const mysl = typeof o.mysl === 'string' ? o.mysl.slice(0, LIMITY_RUCHU.mysl).trim() : '';
  const r = o.ruch;
  if (typeof r !== 'string' || !(RUCHY as readonly string[]).includes(r)) return { ok: false, blad: `ruch ma być jednym z: ${RUCHY.join(', ')}` };
  const zle = (co: string): Odczyt => ({ ok: false, blad: `${r}: ${co}` });
  switch (r as NazwaRuchu) {
    case 'uzyj': case 'podejdz': {
      const cel = napis(o.cel, LIMITY_RUCHU.id);
      return cel ? { ok: true, mysl, ruch: { ruch: r as 'uzyj' | 'podejdz', cel } } : zle('podaj "cel": id rzeczy z listy WIDZISZ');
    }
    case 'idz': {
      const k = typeof o.kierunek === 'string' ? czytajKierunek(o.kierunek) : null;
      return k ? { ok: true, mysl, ruch: { ruch: 'idz', kierunek: k } } : zle(`podaj "kierunek": jeden z ${KIERUNKI.join(', ')}`);
    }
    case 'odpowiedz': {
      const tekst = napis(o.tekst, LIMITY_RUCHU.tekst);
      return tekst ? { ok: true, mysl, ruch: { ruch: 'odpowiedz', tekst } } : zle(`podaj "tekst" (do ${LIMITY_RUCHU.tekst} znaków)`);
    }
    case 'zanotuj': {
      const tekst = napis(o.tekst, LIMITY_RUCHU.notatka);
      return tekst ? { ok: true, mysl, ruch: { ruch: 'zanotuj', tekst } } : zle(`podaj "tekst" (do ${LIMITY_RUCHU.notatka} znaków)`);
    }
    case 'ustaw_tarcze': {
      const pozycje = lista(o.pozycje);
      return pozycje ? { ok: true, mysl, ruch: { ruch: 'ustaw_tarcze', pozycje } } : zle('podaj "pozycje": lista nazw albo numerów (od 1), po jednej na tarczę');
    }
    case 'warz': {
      const skladniki = lista(o.skladniki);
      return skladniki ? { ok: true, mysl, ruch: { ruch: 'warz', skladniki } } : zle('podaj "skladniki": lista nazw albo numerów (od 1), w kolejności wrzucania');
    }
    case 'wybierz': {
      const n = o.n;
      return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 20 ? { ok: true, mysl, ruch: { ruch: 'wybierz', n } } : zle('podaj "n": numer opcji (od 1)');
    }
    default: return { ok: true, mysl, ruch: { ruch: r as 'podpowiedz' | 'zamknij' } };
  }
}
