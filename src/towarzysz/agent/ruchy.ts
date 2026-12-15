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
import { KIERUNKI, czytajKierunek, nazwaKierunku, type Kierunek } from './miejsca.ts';
import { EN, t } from '../../jezyk.ts';

export const RUCHY = ['uzyj', 'podejdz', 'idz', 'odpowiedz', 'podpowiedz', 'ustaw_tarcze', 'warz', 'wybierz', 'zanotuj', 'zamknij'] as const;
export type NazwaRuchu = (typeof RUCHY)[number];
/** 🌐 W EN model widzi i pisze ruchy po angielsku (`use`, `approach`…); SYNONIMY sprowadzają je do nazw z RUCHY. */
const NAZWA_EN: Record<NazwaRuchu, string> = {
  uzyj: 'use', podejdz: 'approach', idz: 'go', odpowiedz: 'answer', podpowiedz: 'hint', ustaw_tarcze: 'set_dials', warz: 'brew',
  wybierz: 'choose', zanotuj: 'note', zamknij: 'close',
};
export const nazwaRuchu = (r: NazwaRuchu): string => (EN ? NAZWA_EN[r] : r);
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

/** Numer od 1 albo nazwa (bez wielkich liter i polskich znaków) → indeks; null = nie ma takiej. */
export function indeksWyboru(w: Wybor, nazwy: readonly string[]): number | null {
  if (typeof w === 'number') return w >= 1 && w <= nazwy.length ? w - 1 : null;
  const n = (t: string) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
  const i = nazwy.findIndex((x) => n(x) === n(w));
  return i >= 0 ? i : null;
}

/**
 * 🎯 Cel jak klik człowieka: dokładne id, id z doklejoną nazwą („kapitan „Kapitan Arkadiusz””, „[lada] Lada”), albo sama
 * nazwa („Kapitan Arkadiusz”). Małe modele przepisują linijkę listy zamiast samego id — to nie powód, żeby nie kliknąć.
 * Nazwa wspólna dla kilku rzeczy (trzy „Beczka”) nie wskazuje żadnej: null.
 */
export function rozpoznajCel(cel: string, rzeczy: readonly { id: string; nazwa: string }[]): string | null {
  const n = (t: string) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{M}/gu, '').replace(/[„”"'`«»\[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (rzeczy.some((r) => r.id === cel)) return cel;
  const c = n(cel);
  const poId = rzeczy.filter((r) => c === r.id || c.split(' ')[0] === r.id);
  if (poId.length === 1) return poId[0].id;
  const poNazwie = rzeczy.filter((r) => n(r.nazwa) === c || (c.split(' ').slice(1).join(' ') === n(r.nazwa) && c.startsWith(r.id)));
  return poNazwie.length === 1 ? poNazwie[0].id : null;
}

/** Jedna linijka dla dziennika i promptu: `uzyj(lada)`, `odpowiedz("kolęda")`. */
export function opiszRuch(r: Ruch): string {
  switch (r.ruch) {
    case 'uzyj': case 'podejdz': return `${nazwaRuchu(r.ruch)}(${r.cel})`;
    case 'idz': return `${nazwaRuchu('idz')}(${nazwaKierunku(r.kierunek)})`;
    case 'odpowiedz': case 'zanotuj': return `${nazwaRuchu(r.ruch)}(${JSON.stringify(r.tekst)})`;
    case 'ustaw_tarcze': return `${nazwaRuchu('ustaw_tarcze')}(${JSON.stringify(r.pozycje)})`;
    case 'warz': return `${nazwaRuchu('warz')}(${JSON.stringify(r.skladniki)})`;
    case 'wybierz': return `${nazwaRuchu('wybierz')}(${r.n})`;
    default: return `${nazwaRuchu(r.ruch)}()`;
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
/** Słowa, którymi małe modele nazywają ruchy z listy (to ten sam klik, nie nowy ruch). */
const SYNONIMY: Record<string, string> = {
  uzyj: 'uzyj', zabierz: 'uzyj', wez: 'uzyj', podnies: 'uzyj', otworz: 'uzyj', czytaj: 'uzyj', przeczytaj: 'uzyj', rozmawiaj: 'uzyj', porozmawiaj: 'uzyj', zbadaj: 'uzyj', interakcja: 'uzyj', use: 'uzyj',
  podejdz: 'podejdz', idz_do: 'podejdz', przejdz: 'podejdz', zblizsie: 'podejdz', 'zbliz_sie': 'podejdz', approach: 'podejdz',
  idz: 'idz', wybierz: 'wybierz', odpowiedz: 'odpowiedz', podpowiedz: 'podpowiedz', zanotuj: 'zanotuj', notuj: 'zanotuj', zamknij: 'zamknij', warz: 'warz', ustaw_tarcze: 'ustaw_tarcze',
  // po angielsku (model w EN)
  take: 'uzyj', pick_up: 'uzyj', pickup: 'uzyj', open: 'uzyj', read: 'uzyj', talk: 'uzyj', talk_to: 'uzyj', examine: 'uzyj', inspect: 'uzyj', interact: 'uzyj', solve: 'uzyj', enter: 'uzyj',
  walk_to: 'podejdz', go_to: 'podejdz', move_to: 'podejdz', look: 'podejdz',
  go: 'idz', walk: 'idz', move: 'idz', answer: 'odpowiedz', hint: 'podpowiedz', set_dials: 'ustaw_tarcze', dials: 'ustaw_tarcze', brew: 'warz',
  choose: 'wybierz', select: 'wybierz', option: 'wybierz', note: 'zanotuj', close: 'zamknij',
};

export function czytajRuch(surowy: unknown): Odczyt {
  const v = typeof surowy === 'string' ? wyciagnijJson(surowy) : surowy;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, blad: t('odpowiedz jednym obiektem JSON: {"mysl": "…", "ruch": "…", …}', 'answer with one JSON object: {"thought": "…", "move": "…", …}') };
  const o = v as Record<string, unknown>;
  const m0 = o.mysl ?? o.thought, r0 = o.ruch ?? o.move ?? o.action;
  const mysl = typeof m0 === 'string' ? m0.slice(0, LIMITY_RUCHU.mysl).trim() : '';
  const r = typeof r0 === 'string' ? SYNONIMY[r0.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/[\s-]+/g, '_').trim()] ?? r0 : r0;
  if (typeof r !== 'string' || !(RUCHY as readonly string[]).includes(r)) return { ok: false, blad: t(`ruch ma być jednym z: ${RUCHY.join(', ')}`, `the move must be one of: ${RUCHY.map((x) => nazwaRuchu(x)).join(', ')}`) };
  const zle = (co: string): Odczyt => ({ ok: false, blad: `${nazwaRuchu(r as NazwaRuchu)}: ${co}` });
  // małe modele mylą nazwy pól („opcja” zamiast „n”, „id” zamiast „cel”): pierwsze podane z listy synonimów
  const pole = (...klucze: string[]) => { for (const k of klucze) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return undefined; };
  switch (r as NazwaRuchu) {
    case 'uzyj': case 'podejdz': {
      const cel = napis(pole('cel', 'id', 'obiekt', 'rzecz', 'target', 'object', 'item'), LIMITY_RUCHU.id);
      return cel ? { ok: true, mysl, ruch: { ruch: r as 'uzyj' | 'podejdz', cel } } : zle(t('podaj "cel": id rzeczy z listy WIDZISZ', 'give "target": the id of a thing from YOU SEE'));
    }
    case 'idz': {
      const kk = pole('kierunek', 'strona', 'direction', 'cel', 'target');
      const k = typeof kk === 'string' ? czytajKierunek(kk) : null;
      return k ? { ok: true, mysl, ruch: { ruch: 'idz', kierunek: k } } : zle(t(`podaj "kierunek": jeden z ${KIERUNKI.join(', ')}`, `give "direction": one of ${KIERUNKI.map(nazwaKierunku).join(', ')}`));
    }
    case 'odpowiedz': {
      const tekst = napis(pole('tekst', 'odpowiedz', 'haslo', 'kod', 'odpowiedź', 'text', 'answer', 'password', 'code'), LIMITY_RUCHU.tekst);
      return tekst ? { ok: true, mysl, ruch: { ruch: 'odpowiedz', tekst } } : zle(t(`podaj "tekst" (do ${LIMITY_RUCHU.tekst} znaków)`, `give "text" (up to ${LIMITY_RUCHU.tekst} characters)`));
    }
    case 'zanotuj': {
      const tekst = napis(pole('tekst', 'notatka', 'text', 'note'), LIMITY_RUCHU.notatka);
      return tekst ? { ok: true, mysl, ruch: { ruch: 'zanotuj', tekst } } : zle(t(`podaj "tekst" (do ${LIMITY_RUCHU.notatka} znaków)`, `give "text" (up to ${LIMITY_RUCHU.notatka} characters)`));
    }
    case 'ustaw_tarcze': {
      const pozycje = lista(pole('pozycje', 'tarcze', 'ustawienie', 'positions', 'dials'));
      return pozycje ? { ok: true, mysl, ruch: { ruch: 'ustaw_tarcze', pozycje } } : zle(t('podaj "pozycje": lista nazw albo numerów (od 1), po jednej na tarczę', 'give "positions": a list of names or numbers (from 1), one per dial'));
    }
    case 'warz': {
      const skladniki = lista(pole('skladniki', 'składniki', 'kolejnosc', 'ingredients', 'order'));
      return skladniki ? { ok: true, mysl, ruch: { ruch: 'warz', skladniki } } : zle(t('podaj "skladniki": lista nazw albo numerów (od 1), w kolejności wrzucania', 'give "ingredients": a list of names or numbers (from 1), in the order added'));
    }
    case 'wybierz': {
      const surowe = pole('n', 'opcja', 'numer', 'nr', 'wybor', 'option', 'number', 'choice', 'cel', 'target');
      const n = typeof surowe === 'number' ? surowe : typeof surowe === 'string' && /^\D{0,12}?(\d{1,2})\D*$/.test(surowe.trim()) ? Number(/(\d{1,2})/.exec(surowe)![1]) : NaN;
      return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 20 ? { ok: true, mysl, ruch: { ruch: 'wybierz', n } } : zle(t('podaj "n": numer opcji (od 1)', 'give "n": the option number (from 1)'));
    }
    default: return { ok: true, mysl, ruch: { ruch: r as 'podpowiedz' | 'zamknij' } };
  }
}
