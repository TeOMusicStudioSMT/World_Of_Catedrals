/**
 * ♟️ ACH SQUER — Kratko-Achy: Eskapada (Suweren 2026-12-19, krok A0): ZASADY areny 8×8. Czyste — bez DOM i three.js,
 * więc te same dla sceny (A1), Towarzysza AI i botów (A3/A4) i dla testów w Node.
 *
 * Runda: na środku Piedestał (blok D4–E5). Zagadka podaje cel — przedmiot o trzech cechach (rodzaj, materiał, żywioł);
 * tytuł („Klucz Nasiona”) zdradza rodzaj i żywioł, materiał trzeba odkryć. Pieczęcie 1 → 2 → 3 odwiedza się PO KOLEI:
 *   1 · Runa Materiału — mówi, z czego ma być przedmiot,
 *   2 · Odbicie — mówi, które cechy TWOJEGO przedmiotu pasują do celu,
 *   3 · Pieczęć Piedestału — otwiera metę.
 * Piec Alchemiczny (stoisz obok) przekuwa JEDNĄ cechę przedmiotu i kończy turę. Przedmiot kładzie się na Piedestale
 * stojąc obok niego po trzech pieczęciach: pasuje we wszystkim = wygrana, nie pasuje = Piedestał mówi, ile cech chybia.
 *
 * Tryby zasad: `adventure` — rzut kością k6, ruch do ≤ n pól, Magiczna Kula działa na jej polach;
 * `ruch` (1 Ruch / Tura) — jedno pole na turę, KAŻDE wejście na pole budzi Kulę (na jej polach — mocniej).
 *
 * 🎲 „Random, nie-random”: cała losowość idzie z jednego ziarna (`stan.los`, mulberry32) — to samo ziarno i te same ruchy
 * = ta sama gra (nagranie, boty, później multiplayer z jednym sędzią). `wykonaj` nie zmienia stanu wejściowego.
 */
import { t } from '../jezyk.ts';

// ── plansza ──
export const BOK = 8;
export const KOLUMNY = 'ABCDEFGH';
export interface Pole { k: number; w: number }   // k = kolumna 0–7 (A–H), w = wiersz 0–7 (1–8)
export const nazwaPola = (p: Pole) => `${KOLUMNY[p.k]}${p.w + 1}`;
export function pole(nazwa: string): Pole | null {
  const m = /^([A-Ha-h])([1-8])$/.exec(String(nazwa).trim());
  return m ? { k: KOLUMNY.indexOf(m[1].toUpperCase()), w: Number(m[2]) - 1 } : null;
}
const klucz = (p: Pole) => p.k * BOK + p.w;
const rowne = (a: Pole, b: Pole) => a.k === b.k && a.w === b.w;
const naPlanszy = (p: Pole) => p.k >= 0 && p.k < BOK && p.w >= 0 && p.w < BOK;
/** Sąsiad w 8 kierunkach (obok Pieca i Piedestału stoi się także po skosie). */
export const obok = (a: Pole, b: Pole) => Math.max(Math.abs(a.k - b.k), Math.abs(a.w - b.w)) === 1;
/** Piedestał: środkowy blok 2×2. */
export const PIEDESTAL: readonly Pole[] = [{ k: 3, w: 3 }, { k: 4, w: 3 }, { k: 3, w: 4 }, { k: 4, w: 4 }];
export const STARTY: readonly Pole[] = [{ k: 2, w: 0 }, { k: 5, w: 7 }, { k: 0, w: 4 }, { k: 7, w: 3 }];   // C1, F8, A5, H4
export const MAX_GRACZY = STARTY.length;
export const K = 6;   // kość
export const MAX_TUR = 60;

// ── cechy przedmiotu ──
export const CECHY = {
  rodzaj: ['klucz', 'korona', 'kielich', 'lampa', 'miecz', 'roza'],
  material: ['zloto', 'srebro', 'krysztal', 'drewno'],
  zywiol: ['ogien', 'woda', 'ziemia', 'powietrze'],
} as const;
export type Cecha = keyof typeof CECHY;
export const NAZWY_CECH: readonly Cecha[] = ['rodzaj', 'material', 'zywiol'];
export interface Przedmiot { rodzaj: string; material: string; zywiol: string }
export const NAZWA_CECHY: Record<Cecha, string> = { rodzaj: t('rodzaj', 'kind'), material: t('materiał', 'material'), zywiol: t('żywioł', 'element') };
export const SLOWA: Record<string, string> = {
  klucz: t('Klucz', 'Key'), korona: t('Korona', 'Crown'), kielich: t('Kielich', 'Chalice'), lampa: t('Lampa', 'Lamp'), miecz: t('Miecz', 'Sword'), roza: t('Róża', 'Rose'),
  zloto: t('złoto', 'gold'), srebro: t('srebro', 'silver'), krysztal: t('kryształ', 'crystal'), drewno: t('drewno', 'wood'),
  ogien: t('ogień', 'fire'), woda: t('woda', 'water'), ziemia: t('ziemia', 'earth'), powietrze: t('powietrze', 'air'),
};
const DOPELNIACZ: Record<string, string> = { ogien: t('Płomienia', 'of Flame'), woda: t('Źródła', 'of the Spring'), ziemia: t('Nasiona', 'of the Seed'), powietrze: t('Wiatru', 'of the Wind') };
export const tytulCelu = (c: Przedmiot) => `${SLOWA[c.rodzaj]} ${DOPELNIACZ[c.zywiol]}`;
export const opisPrzedmiotu = (p: Przedmiot) => `${SLOWA[p.rodzaj]} · ${SLOWA[p.material]} · ${SLOWA[p.zywiol]}`;
export const zgodne = (a: Przedmiot, b: Przedmiot) => NAZWY_CECH.filter((c) => a[c] === b[c]);
/**
 * ✨ Mini-Katedra: Słowo (A2) — przedmiot z wolnego słowa gracza, deterministycznie, bez modelu: każde słowo frazy
 * (bez ogonków, małe litery) porównane z rdzeniami cech PL i EN („srebrna lampa wiatru”, „Silver Lantern of the Wind”).
 * Pierwsze trafienie w cesze wygrywa; cechy, o których słowo milczy, zostają z `zapas` (obecny przedmiot).
 */
const RDZENIE: Record<string, RegExp> = {
  klucz: /^(klucz|key)/, korona: /^(koron|crown|diadem)/, kielich: /^(kielich|chalice|puchar|cup|grail|graal)/,
  lampa: /^(lamp|latarn|lantern|kaganek|kagan)/, miecz: /^(miecz|sword|ostrz|blade)/, roza: /^(roz(a|y|e|any|ana|ane|ami)?$|rose)/,
  zloto: /^(zlot|zloc|gold)/, srebro: /^(srebr|silver)/, krysztal: /^(kryszta|crystal)/, drewno: /^(drewn|drzew|wood|debow|oak)/,
  ogien: /^(ogien|ogni|ognist|plomie|plomien|fire|flame|zar$|zaru$)/, woda: /^(wod|zrodl|spring|water|rzek|river|morsk|sea$)/,
  ziemia: /^(ziem|nasion|nasien|seed|earth|ziarn|grain)/, powietrze: /^(powietrz|wiatr|wind|air$|chmur|cloud|oddech)/,
};
const bezOgonkow = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
export const MAX_SLOWA = 80;
export function przedmiotZeSlowa(slowo: string, zapas: Przedmiot): { przedmiot: Przedmiot; rozpoznane: Cecha[] } {
  const p: Przedmiot = { ...zapas };
  const rozpoznane: Cecha[] = [];
  for (const wyraz of bezOgonkow(String(slowo).slice(0, MAX_SLOWA)).split(/[^a-z]+/).filter(Boolean)) {
    for (const c of NAZWY_CECH) {
      if (rozpoznane.includes(c)) continue;
      const w = (CECHY[c] as readonly string[]).find((x) => RDZENIE[x].test(wyraz));
      if (w) { p[c] = w; rozpoznane.push(c); break; }
    }
  }
  return { przedmiot: p, rozpoznane };
}
/** Słowo, które rzeźbi Sculta dla rodzaju (most zna m.in. klucz, kielich, latarnia; reszta — model gracza albo zalążek). */
export const SLOWO_SCULTY: Record<string, string> = { klucz: 'klucz', korona: 'korona', kielich: 'kielich', lampa: 'latarnia', miecz: 'miecz', roza: 'róża' };

export function czyPrzedmiot(p: unknown): p is Przedmiot {
  const x = p as Record<string, unknown> | null;
  return !!x && NAZWY_CECH.every((c) => (CECHY[c] as readonly string[]).includes(String(x[c])));
}

// ── losowość z ziarna ──
/** mulberry32: następny stan i liczba [0,1). */
export function krokLosu(s: number): { s: number; x: number } {
  const n = (s + 0x6d2b79f5) >>> 0;
  let z = n;
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return { s: n, x: ((z ^ (z >>> 14)) >>> 0) / 4294967296 };
}
function losowacz(ziarno: number) {
  let s = ziarno >>> 0;
  return { x: () => { const r = krokLosu(s); s = r.s; return r.x; }, int: (n: number) => { const r = krokLosu(s); s = r.s; return Math.floor(r.x * n); }, stan: () => s };
}

// ── stan gry ──
/** Tryby: Adventure (kość), 1 Ruch / Tura (krok na turę), Taktyczny (A5: kość + własny wzorzec ruchu „3 z 9”). */
export type Zasady = 'adventure' | 'ruch' | 'taktyczny';
export const czytajZasady = (v: unknown): Zasady => (v === 'ruch' || v === 'taktyczny' ? v : 'adventure');
/** Tryby z kością (rzut → kroki → akcja). */
export const zKoscia = (z: Zasady) => z !== 'ruch';
export type Faza = 'rzut' | 'ruch' | 'akcja' | 'koniec';
export type RodzajKuli = 'podpowiedz' | 'nagroda' | 'pulapka' | 'skrot' | 'nic';
/** 🤖 A4: poziom bota. Średni = uczciwy plan (A0). Łatwy: bez słowa, co jakiś czas błądzi. Trudny: kolejność celów najkrótszą drogą. */
export type Poziom = 'latwy' | 'sredni' | 'trudny';
export const POZIOMY: readonly Poziom[] = ['latwy', 'sredni', 'trudny'];
export const czytajPoziom = (v: unknown): Poziom => (POZIOMY.includes(v as Poziom) ? v as Poziom : 'sredni');
export interface Gracz {
  id: string; nazwa: string; postac: string; bot: boolean;
  /** tylko bot; brak = średni */ poziom?: Poziom;
  /** 🧭 A5 tryb taktyczny: 3 pola z siatki 3×3 (0–8, wierszami od góry; 4 = środek = „zostań”) — z odbiciem, patrz `krokiGracza` */
  wzorzec?: number[];
  pole: Pole; przedmiot: Przedmiot;
  /** ile pieczęci zdobył (0–3, po kolei) */ pieczecie: number;
  /** co wie o celu */ wie: Partial<Przedmiot>;
  /** Odbicie i Piedestał: które cechy jego przedmiotu pasowały w chwili sprawdzenia */ sprawdzone: Cecha[] | null;
  bonus: number; czeka: number;
  /** ✨ wytworzył już przedmiot ze słowa w tej rundzie (raz na rundę); `slowo` = jego słowo albo słowo z Mini-Katedry */
  wytworzyl: boolean; slowo: string | null;
}
export interface Zdarzenie { gracz: string | null; rodzaj: string; tekst: string }
export interface StanAreny {
  wersja: 1; ziarno: number; zasady: Zasady;
  cel: Przedmiot;
  pieczecie: Pole[];   // pola 1, 2, 3
  piec: Pole; kule: Pole[];
  gracze: Gracz[]; kolej: number; tura: number; faza: Faza;
  rzut: number | null; zostalo: number;
  los: number;
  zwyciezca: string | null; koniecPowod: string | null;
  dziennik: Zdarzenie[];
}
export interface OpcjeRundy { zasady?: Zasady; gracze: { id: string; nazwa: string; postac: string; bot?: boolean; poziom?: Poziom; wzorzec?: number[]; przedmiot?: Przedmiot; slowo?: string }[] }

const zajetePrzez = (s: StanAreny, p: Pole) => s.gracze.find((g) => rowne(g.pole, p)) ?? null;
/** Pole, na które się nie wchodzi: Piedestał i Piec. */
export const zablokowane = (s: Pick<StanAreny, 'piec'>, p: Pole) => PIEDESTAL.some((x) => rowne(x, p)) || rowne(s.piec, p);

/**
 * Nowa runda z ziarna — czyste (test). Cel, pieczęcie, Piec i Kule rozstawione deterministycznie; przedmiot gracza bez
 * podanego = „surowy” (losowe cechy — prawie zawsze trzeba go przekuć). Pieczęcie stoją z dala od siebie i od mety.
 */
export function nowaRunda(ziarno: number, o: OpcjeRundy): StanAreny {
  if (!o.gracze.length || o.gracze.length > MAX_GRACZY) throw new Error(t(`Graczy ma być 1–${MAX_GRACZY}.`, `There must be 1–${MAX_GRACZY} players.`));
  const L = losowacz(ziarno);
  const wybierz = <T,>(l: readonly T[]) => l[L.int(l.length)];
  const cel: Przedmiot = { rodzaj: wybierz(CECHY.rodzaj), material: wybierz(CECHY.material), zywiol: wybierz(CECHY.zywiol) };
  const zajete = new Set([...PIEDESTAL, ...STARTY].map(klucz));
  const wolne = () => Array.from({ length: BOK * BOK }, (_, i) => ({ k: Math.floor(i / BOK), w: i % BOK })).filter((p) => !zajete.has(klucz(p)));
  const dystMety = (p: Pole) => Math.min(...PIEDESTAL.map((x) => Math.max(Math.abs(x.k - p.k), Math.abs(x.w - p.w))));
  const pieczecie: Pole[] = [];
  for (let proba = 0; pieczecie.length < 3; proba++) {
    const kand = wolne().filter((p) => dystMety(p) >= 2 && pieczecie.every((q) => Math.abs(q.k - p.k) + Math.abs(q.w - p.w) >= (proba < 200 ? 4 : 2)));
    const p = wybierz(kand); pieczecie.push(p); zajete.add(klucz(p));
  }
  // Piec obok żadnego startu ani pieczęci (stoi się OBOK niego), dwie Kule w różnych połowach planszy
  const piec = wybierz(wolne().filter((p) => dystMety(p) >= 2 && p.k > 0 && p.k < BOK - 1 && p.w > 0 && p.w < BOK - 1 && ![...STARTY, ...pieczecie].some((q) => obok(p, q))));
  zajete.add(klucz(piec));
  const kule = [wybierz(wolne().filter((p) => p.k < 4)), wybierz(wolne().filter((p) => p.k >= 4))];
  const gracze: Gracz[] = o.gracze.map((g, i) => {
    // surowy przedmiot losowany ZAWSZE (ta sama liczba losowań = ta sama runda, z przedmiotem z Mini-Katedry czy bez)
    const surowy: Przedmiot = { rodzaj: wybierz(CECHY.rodzaj), material: wybierz(CECHY.material), zywiol: wybierz(CECHY.zywiol) };
    const slowo = typeof g.slowo === 'string' && g.slowo.trim() ? g.slowo.trim().slice(0, MAX_SLOWA) : null;
    const przedmiot = czyPrzedmiot(g.przedmiot) ? { ...g.przedmiot } : slowo ? przedmiotZeSlowa(slowo, surowy).przedmiot : surowy;
    return {
      id: g.id, nazwa: g.nazwa, postac: g.postac, bot: !!g.bot, ...(g.bot && g.poziom && g.poziom !== 'sredni' ? { poziom: czytajPoziom(g.poziom) } : {}), pole: STARTY[i], przedmiot,
      pieczecie: 0, wie: { rodzaj: cel.rodzaj, zywiol: cel.zywiol }, sprawdzone: null, bonus: 0, czeka: 0, wytworzyl: false, slowo,
    };
  });
  const zasady = czytajZasady(o.zasady);
  // 🧭 tryb taktyczny: wzorzec podany (człowiek) musi być grywalny; brak = losowy grywalny z ziarna (boty, Towarzysz)
  if (zasady === 'taktyczny') gracze.forEach((g, i) => {
    const podany = o.gracze[i].wzorzec;
    if (podany !== undefined) {
      const w = czytajWzorzec(podany);
      if (!w) throw new Error(t('Wzorzec ruchu to 3 różne pola z 9 (0–8).', 'A move pattern is 3 different squares out of 9 (0–8).'));
      if (!wzorzecGrywalny({ pieczecie, piec }, w, STARTY[i])) throw new Error(t('Z tym wzorcem nie dojdziesz do wszystkich pieczęci i Piedestału — wybierz inne pola.', 'With this pattern you cannot reach every seal and the Pedestal — pick other squares.'));
      g.wzorzec = w;
    } else g.wzorzec = losowyWzorzec({ pieczecie, piec }, ziarno, i);
  });
  const s: StanAreny = {
    wersja: 1, ziarno: ziarno >>> 0, zasady, cel, pieczecie, piec, kule, gracze, kolej: 0, tura: 1,
    faza: zKoscia(zasady) ? 'rzut' : 'ruch', rzut: null, zostalo: zasady === 'ruch' ? 1 : 0, los: L.stan(),
    zwyciezca: null, koniecPowod: null,
    dziennik: [{ gracz: null, rodzaj: 'zagadka', tekst: t(`Zagadka rundy: wytwórz „${tytulCelu(cel)}”. Z czego? Powie Runa Materiału (pieczęć 1).`, `Round riddle: craft “${tytulCelu(cel)}”. Made of what? The Rune of Material (seal 1) will tell.`) }],
  };
  return s;
}

// ── ruchy ──
export type Ruch =
  | { typ: 'rzut' }
  | { typ: 'idz'; pole: string }
  | { typ: 'stoj' }
  /** ✨ Mini-Katedra: Słowo — raz na rundę, na początku własnej tury (przed rzutem / przed krokiem); nie kończy tury */
  | { typ: 'wytworz'; slowo: string }
  | { typ: 'piec'; cecha: Cecha; wartosc: string }
  | { typ: 'poloz' }
  | { typ: 'koniec' };

export const aktywny = (s: StanAreny) => s.gracze[s.kolej];

/** Trasy BFS po 4 kierunkach: przez pola wolne (inni gracze przepuszczają, ale na nich się nie staje). */
/** Krok o jedno pole: [Δkolumna, Δwiersz]. */
export type Krok = readonly [number, number];
/** Ruch podstawowy (Adventure, 1 Ruch / Tura): 4 kierunki. */
export const KROKI: readonly Krok[] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
/**
 * 🧭 Jak gracz się porusza — jedno miejsce dla całych zasad (trasy, osiągalne pola). Dziś zawsze KROKI.
 * A5 (tryb taktyczny „3 z 9”): tu wejdzie wzorzec gracza — 3 pola z siatki 3×3 wokół niego; odległości bota
 * (`odleglosci`, BFS wstecz) dostaną wtedy kroki odwrócone.
 */
export function krokiGracza(g: Pick<Gracz, 'wzorzec'>): readonly Krok[] { return g.wzorzec ? krokiWzorca(g.wzorzec) : KROKI; }

/** Pole siatki 3×3 (0–8, wierszami od góry: 0 1 2 / 3 4 5 / 6 7 8) → krok; góra = w stronę 8. rzędu. */
export const krokPola = (i: number): Krok => [(i % 3) - 1, 1 - Math.floor(i / 3)];
/** Wzorzec z odbiciem (decyzja Suwerena): każde pole działa też w stronę przeciwną; środek = „zostań” (bez kroku). */
export function krokiWzorca(w: readonly number[]): Krok[] {
  const r: Krok[] = [];
  for (const i of w) {
    if (i === 4) continue;
    const [dk, dw] = krokPola(i);
    for (const k of [[dk, dw], [0 - dk || 0, 0 - dw || 0]] as Krok[]) if (!r.some((x) => x[0] === k[0] && x[1] === k[1])) r.push(k);
  }
  return r;
}
/** 3 różne liczby 0–8 (posortowane) albo null. */
export function czytajWzorzec(v: unknown): number[] | null {
  const l = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,;]+/).filter(Boolean).map(Number) : null;
  if (!l || l.length !== 3 || !l.every((x) => Number.isInteger(x) && x >= 0 && x <= 8) || new Set(l).size !== 3) return null;
  return [...l].sort((a, b) => a - b);
}
/** Czy z tym wzorcem da się ze startu dojść do każdej pieczęci, pod Piec i pod Piedestał (gracze nie blokują). */
export function wzorzecGrywalny(s: Pick<StanAreny, 'pieczecie' | 'piec'>, w: readonly number[], start: Pole): boolean {
  const kroki = krokiWzorca(w);
  if (!kroki.length) return false;
  const byl = new Set([klucz(start)]);
  for (let fala = [start]; fala.length;) {
    const nowa: Pole[] = [];
    for (const p of fala) for (const [dk, dw] of kroki) {
      const q = { k: p.k + dk, w: p.w + dw };
      if (naPlanszy(q) && !zablokowane(s, q) && !byl.has(klucz(q))) { byl.add(klucz(q)); nowa.push(q); }
    }
    fala = nowa;
  }
  const jest = (p: Pole) => byl.has(klucz(p));
  const wolneObok = (c: Pole) => [...byl].map((k) => ({ k: Math.floor(k / BOK), w: k % BOK })).some((p) => obok(p, c));
  return s.pieczecie.every(jest) && wolneObok(s.piec) && PIEDESTAL.some(wolneObok);
}
/** Losowy grywalny wzorzec „3 z 8” (bez środka) z ziarna i numeru gracza — bez ruszania losu rundy. */
export function losowyWzorzec(s: Pick<StanAreny, 'pieczecie' | 'piec'>, ziarno: number, nr: number): number[] {
  const pola = [0, 1, 2, 3, 5, 6, 7, 8];
  for (let proba = 0; proba < 60; proba++) {
    const l = [...pola];
    for (let i = l.length - 1; i > 0; i--) { const j = hasz(ziarno, nr, proba, i) % (i + 1); [l[i], l[j]] = [l[j], l[i]]; }
    const w = l.slice(0, 3).sort((a, b) => a - b);
    if (wzorzecGrywalny(s, w, STARTY[nr])) return w;
  }
  return [1, 3, 5];   // góra, lewo, prawo (+ odbicia) = ruch podstawowy — zawsze grywalny
}

export function trasy(s: StanAreny, od: Pole, max: number, kroki: readonly Krok[] = KROKI): Map<number, Pole[]> {
  const wynik = new Map<number, Pole[]>([[klucz(od), [od]]]);
  let fala: Pole[][] = [[od]];
  for (let d = 0; d < max; d++) {
    const nowa: Pole[][] = [];
    for (const droga of fala) {
      const p = droga[droga.length - 1];
      for (const [dk, dw] of kroki) {
        const q = { k: p.k + dk, w: p.w + dw };
        if (!naPlanszy(q) || zablokowane(s, q) || wynik.has(klucz(q))) continue;
        const d2 = [...droga, q];
        wynik.set(klucz(q), d2); nowa.push(d2);
      }
    }
    fala = nowa;
  }
  return wynik;
}
/** Pola, na które aktywny gracz może teraz wejść, z drogą (bez pola startu i pól zajętych). */
export function osiagalne(s: StanAreny): { pole: Pole; droga: Pole[] }[] {
  if (s.faza !== 'ruch') return [];
  const g = aktywny(s);
  return [...trasy(s, g.pole, s.zostalo, krokiGracza(g)).values()].map((d) => ({ pole: d[d.length - 1], droga: d }))
    .filter((x) => !rowne(x.pole, g.pole) && !zajetePrzez(s, x.pole));
}
export const obokPieca = (s: StanAreny, g: Gracz) => obok(g.pole, s.piec);
export const obokPiedestalu = (g: Gracz) => PIEDESTAL.some((p) => obok(g.pole, p));
/** Czy aktywny gracz może teraz wytworzyć przedmiot ze słowa. */
export const moznaWytworzyc = (s: StanAreny) => s.faza !== 'koniec' && !aktywny(s).wytworzyl
  && (s.faza === 'rzut' || (s.zasady === 'ruch' && s.faza === 'ruch' && s.rzut === null));

/** Wszystkie dozwolone ruchy aktywnego gracza (UI, Towarzysz, testy). */
export function dozwolone(s: StanAreny): Ruch[] {
  if (s.faza === 'koniec') return [];
  const g = aktywny(s);
  // ✨ „wytworz” przyjmuje dowolne słowo — tu stoi jako wzór z pustym słowem (UI i Towarzysz wpisują własne)
  const slowo: Ruch[] = moznaWytworzyc(s) ? [{ typ: 'wytworz', slowo: '' }] : [];
  if (s.faza === 'rzut') return [{ typ: 'rzut' }, ...slowo];
  if (s.faza === 'ruch') return [...osiagalne(s).map((x) => ({ typ: 'idz', pole: nazwaPola(x.pole) }) as Ruch), { typ: 'stoj' }, ...slowo];
  const r: Ruch[] = [];
  if (obokPieca(s, g)) for (const c of NAZWY_CECH) for (const w of CECHY[c]) if (g.przedmiot[c] !== w) r.push({ typ: 'piec', cecha: c, wartosc: w });
  if (obokPiedestalu(g) && g.pieczecie >= 3) r.push({ typ: 'poloz' });
  r.push({ typ: 'koniec' });
  return r;
}

const KULA_POLE: [RodzajKuli, number][] = [['podpowiedz', 3], ['nagroda', 3], ['skrot', 2], ['pulapka', 2]];
const KULA_KRATKA: [RodzajKuli, number][] = [['nic', 12], ['podpowiedz', 2], ['nagroda', 2], ['skrot', 1], ['pulapka', 1]];

export type Wynik = { ok: true; stan: StanAreny; zdarzenia: Zdarzenie[] } | { ok: false; blad: string };

/** Jeden ruch aktywnego gracza → nowy stan + zdarzenia. Zły ruch = powód, stan nietknięty. */
export function wykonaj(s0: StanAreny, ruch: Ruch): Wynik {
  if (s0.faza === 'koniec') return { ok: false, blad: t('Runda skończona.', 'The round is over.') };
  const s: StanAreny = structuredClone(s0);
  const g = aktywny(s);
  const zd: Zdarzenie[] = [];
  const mow = (rodzaj: string, tekst: string, kto: string | null = g.id) => zd.push({ gracz: kto, rodzaj, tekst });
  const L = { int: (n: number) => { const r = krokLosu(s.los); s.los = r.s; return Math.floor(r.x * n); } };
  const losKuli = (tab: [RodzajKuli, number][]) => { let n = L.int(tab.reduce((a, [, w]) => a + w, 0)); for (const [r, w] of tab) { if (n < w) return r; n -= w; } return 'nic' as RodzajKuli; };

  function kula(tab: [RodzajKuli, number][]) {
    const r = losKuli(tab);
    if (r === 'nic') return;
    if (r === 'podpowiedz') {
      const nie = NAZWY_CECH.filter((c) => g.wie[c] === undefined);
      if (nie.length) { const c = nie[0]; g.wie[c] = s.cel[c]; mow('kula', t(`🔮 Kula szepcze: ${NAZWA_CECHY[c]} celu to ${SLOWA[s.cel[c]]}.`, `🔮 The Orb whispers: the target's ${NAZWA_CECHY[c]} is ${SLOWA[s.cel[c]]}.`)); }
      else { const zle = NAZWY_CECH.filter((c) => g.przedmiot[c] !== s.cel[c]); mow('kula', zle.length ? t(`🔮 Kula: w Twoim przedmiocie nie pasuje ${zle.map((c) => NAZWA_CECHY[c]).join(', ')}.`, `🔮 The Orb: your item's ${zle.map((c) => NAZWA_CECHY[c]).join(', ')} does not match.`) : t('🔮 Kula: Twój przedmiot jest gotowy.', '🔮 The Orb: your item is ready.')); }
    } else if (r === 'nagroda') {
      g.bonus += zKoscia(s.zasady) ? 2 : 1;
      mow('kula', zKoscia(s.zasady) ? t('🔮 Kula: +2 do następnego rzutu.', '🔮 The Orb: +2 to your next roll.') : t('🔮 Kula: dodatkowy krok w następnej turze.', '🔮 The Orb: an extra step next turn.'));
    } else if (r === 'pulapka') {
      g.czeka += 1;
      mow('kula', t('🔮 Kula: pułapka — tracisz następną turę.', '🔮 The Orb: a trap — you lose your next turn.'));
    } else if (r === 'skrot') {
      // na następną pieczęć (albo obok niej, gdy zajęta), po trzech — obok Piedestału
      const nast = g.pieczecie < 3 ? s.pieczecie[g.pieczecie] : null;
      const kand = Array.from({ length: BOK * BOK }, (_, i) => ({ k: Math.floor(i / BOK), w: i % BOK }))
        .filter((p) => !zablokowane(s, p) && !zajetePrzez(s, p) && (nast ? rowne(p, nast) || obok(p, nast) : PIEDESTAL.some((c) => obok(p, c))))
        .sort((a, b) => (Math.abs(a.k - g.pole.k) + Math.abs(a.w - g.pole.w)) - (Math.abs(b.k - g.pole.k) + Math.abs(b.w - g.pole.w)) || klucz(a) - klucz(b));
      if (kand.length) {
        g.pole = kand[0];
        mow('kula', t(`🔮 Kula: skrót — przenosi Cię na ${nazwaPola(g.pole)}.`, `🔮 The Orb: a shortcut — you land on ${nazwaPola(g.pole)}.`));
        wejdz(false);
      }
    }
  }
  /** Skutki stania na polu: pieczęć (tylko następna w kolejności), Kula. */
  function wejdz(budzKule = true) {
    const nr = s.pieczecie.findIndex((p) => rowne(p, g.pole));
    if (nr >= 0) {
      if (nr === g.pieczecie) {
        g.pieczecie++;
        if (nr === 0) { g.wie.material = s.cel.material; mow('pieczec', t(`🗝️ Pieczęć 1 · Runa Materiału: przedmiot ma być z materiału: ${SLOWA[s.cel.material]}.`, `🗝️ Seal 1 · Rune of Material: the item must be made of ${SLOWA[s.cel.material]}.`)); }
        else if (nr === 1) {
          const z = zgodne(g.przedmiot, s.cel); g.sprawdzone = z;
          mow('pieczec', t(`🗝️ Pieczęć 2 · Odbicie: pasuje ${z.length}/3${z.length ? ` (${z.map((c) => NAZWA_CECHY[c]).join(', ')})` : ''}.`, `🗝️ Seal 2 · Reflection: ${z.length}/3 match${z.length ? ` (${z.map((c) => NAZWA_CECHY[c]).join(', ')})` : ''}.`));
        } else mow('pieczec', t('🗝️ Pieczęć 3 · Piedestał otwarty — połóż przedmiot, stojąc obok niego.', '🗝️ Seal 3 · The Pedestal is open — place the item while standing next to it.'));
      } else if (nr > g.pieczecie) mow('pieczec', t(`🔒 Pieczęć ${nr + 1} milczy — najpierw pieczęć ${g.pieczecie + 1}.`, `🔒 Seal ${nr + 1} is silent — first seal ${g.pieczecie + 1}.`));
    }
    if (!budzKule) return;
    const naKuli = s.kule.some((p) => rowne(p, g.pole));
    if (naKuli) kula(KULA_POLE);
    else if (s.zasady === 'ruch') kula(KULA_KRATKA);
  }
  function nastepny() {
    s.rzut = null;
    for (let i = 0; i < s.gracze.length * 2; i++) {
      s.kolej = (s.kolej + 1) % s.gracze.length;
      if (s.kolej === 0) s.tura++;
      if (s.tura > MAX_TUR) { s.faza = 'koniec'; s.koniecPowod = t(`Minęło ${MAX_TUR} tur — remis.`, `${MAX_TUR} turns passed — a draw.`); mow('koniec', s.koniecPowod, null); return; }
      const n = aktywny(s);
      if (n.czeka > 0) { n.czeka--; zd.push({ gracz: n.id, rodzaj: 'czeka', tekst: t(`${n.nazwa} stoi w pułapce (tura stracona).`, `${n.nazwa} is stuck in a trap (turn lost).`) }); continue; }
      break;
    }
    const n = aktywny(s);
    if (zKoscia(s.zasady)) { s.faza = 'rzut'; s.zostalo = 0; }
    else { s.faza = 'ruch'; s.zostalo = 1 + n.bonus; n.bonus = 0; }
  }

  switch (ruch.typ) {
    case 'wytworz': {
      if (!moznaWytworzyc(s)) return { ok: false, blad: g.wytworzyl ? t('Przedmiot ze słowa wytwarza się raz na rundę — teraz zmienia go już tylko Piec.', 'An item is crafted from a word once per round — now only the Furnace changes it.') : t('Słowo — na początku Twojej tury, przed ruchem.', 'The word — at the start of your turn, before moving.') };
      const tekst = String(ruch.slowo ?? '').trim().slice(0, MAX_SLOWA);
      const w = przedmiotZeSlowa(tekst, g.przedmiot);
      if (!w.rozpoznane.length) return { ok: false, blad: t(`Słowo „${tekst}” nic nie mówi o przedmiocie — nazwij rodzaj, materiał albo żywioł (np. „srebrna lampa wiatru”).`, `The word “${tekst}” says nothing about an item — name a kind, material or element (e.g. “silver lamp of the wind”).`) };
      g.przedmiot = w.przedmiot; g.wytworzyl = true; g.slowo = tekst; g.sprawdzone = null;
      mow('wytworz', t(`✨ ${g.nazwa} wypowiada „${tekst}” — Mini-Katedra wytwarza: ${opisPrzedmiotu(g.przedmiot)}.`, `✨ ${g.nazwa} speaks “${tekst}” — the Mini-Cathedral crafts: ${opisPrzedmiotu(g.przedmiot)}.`));
      break;
    }
    case 'rzut': {
      if (s.faza !== 'rzut') return { ok: false, blad: t('Teraz nie rzuca się kością.', 'This is not the time to roll.') };
      const oczka = 1 + L.int(K);
      s.rzut = oczka; s.zostalo = oczka + g.bonus;
      mow('rzut', g.bonus ? t(`🎲 ${g.nazwa} wyrzuca ${oczka} (+${g.bonus}).`, `🎲 ${g.nazwa} rolls ${oczka} (+${g.bonus}).`) : t(`🎲 ${g.nazwa} wyrzuca ${oczka}.`, `🎲 ${g.nazwa} rolls ${oczka}.`));
      g.bonus = 0; s.faza = 'ruch';
      break;
    }
    case 'idz': {
      if (s.faza !== 'ruch') return { ok: false, blad: t('Teraz nie ma ruchu.', 'There is no move now.') };
      const cel = pole(ruch.pole);
      const x = cel && osiagalne(s).find((o) => rowne(o.pole, cel));
      if (!x) return { ok: false, blad: t(`Na ${ruch.pole} nie dojdziesz (masz ${s.zostalo} ${s.zostalo === 1 ? 'pole' : 'pól'}).`, `You cannot reach ${ruch.pole} (you have ${s.zostalo}).`) };
      mow('idz', t(`${g.nazwa} → ${nazwaPola(cel)}.`, `${g.nazwa} → ${nazwaPola(cel)}.`));
      // 1 Ruch / Tura: KAŻDE pole drogi budzi Kulę (zwykle to jedno pole; nagroda daje więcej). Skrót Kuli kończy drogę.
      let przeniesiony = false;
      if (s.zasady === 'ruch') for (const p of x.droga.slice(1, -1)) { g.pole = p; wejdz(); if (!rowne(g.pole, p)) { przeniesiony = true; break; } }
      if (!przeniesiony) { g.pole = cel; wejdz(); }
      s.faza = 'akcja';
      break;
    }
    case 'stoj': {
      if (s.faza !== 'ruch') return { ok: false, blad: t('Teraz nie ma ruchu.', 'There is no move now.') };
      mow('stoj', t(`${g.nazwa} zostaje na ${nazwaPola(g.pole)}.`, `${g.nazwa} stays on ${nazwaPola(g.pole)}.`));
      s.faza = 'akcja';
      break;
    }
    case 'piec': {
      if (s.faza !== 'akcja') return { ok: false, blad: t('Do Pieca — po ruchu.', 'The Furnace — after moving.') };
      if (!obokPieca(s, g)) return { ok: false, blad: t('Piec jest za daleko — stań obok niego.', 'The Furnace is too far — stand next to it.') };
      if (!NAZWY_CECH.includes(ruch.cecha) || !(CECHY[ruch.cecha] as readonly string[]).includes(ruch.wartosc)) return { ok: false, blad: t('Piec nie zna takiej cechy.', 'The Furnace knows no such trait.') };
      if (g.przedmiot[ruch.cecha] === ruch.wartosc) return { ok: false, blad: t('Przedmiot już taki jest.', 'The item already is like that.') };
      const bylo = g.przedmiot[ruch.cecha];
      g.przedmiot[ruch.cecha] = ruch.wartosc; g.sprawdzone = null;
      mow('piec', t(`🔥 Piec przekuwa ${NAZWA_CECHY[ruch.cecha]}: ${SLOWA[bylo]} → ${SLOWA[ruch.wartosc]}.`, `🔥 The Furnace reforges the ${NAZWA_CECHY[ruch.cecha]}: ${SLOWA[bylo]} → ${SLOWA[ruch.wartosc]}.`));
      nastepny();
      break;
    }
    case 'poloz': {
      if (s.faza !== 'akcja') return { ok: false, blad: t('Na Piedestał — po ruchu.', 'The Pedestal — after moving.') };
      if (g.pieczecie < 3) return { ok: false, blad: t(`Piedestał zamknięty — brakuje pieczęci ${g.pieczecie + 1}.`, `The Pedestal is closed — seal ${g.pieczecie + 1} is missing.`) };
      if (!obokPiedestalu(g)) return { ok: false, blad: t('Stań obok Piedestału.', 'Stand next to the Pedestal.') };
      const z = zgodne(g.przedmiot, s.cel);
      if (z.length === 3) {
        s.faza = 'koniec'; s.zwyciezca = g.id; s.koniecPowod = t(`🏆 ${g.nazwa} kładzie „${tytulCelu(s.cel)}” (${SLOWA[s.cel.material]}) na Piedestale!`, `🏆 ${g.nazwa} places “${tytulCelu(s.cel)}” (${SLOWA[s.cel.material]}) on the Pedestal!`);
        mow('wygrana', s.koniecPowod);
        break;
      }
      g.sprawdzone = z;
      mow('piedestal', t(`⛔ Piedestał odrzuca: nie pasuje ${3 - z.length}/3 (${NAZWY_CECH.filter((c) => !z.includes(c)).map((c) => NAZWA_CECHY[c]).join(', ')}).`, `⛔ The Pedestal refuses: ${3 - z.length}/3 do not match (${NAZWY_CECH.filter((c) => !z.includes(c)).map((c) => NAZWA_CECHY[c]).join(', ')}).`));
      nastepny();
      break;
    }
    case 'koniec': {
      if (s.faza !== 'akcja') return { ok: false, blad: t('Najpierw ruch.', 'Move first.') };
      nastepny();
      break;
    }
    default: return { ok: false, blad: t('Nieznany ruch.', 'Unknown move.') };
  }
  s.dziennik = [...s.dziennik, ...zd].slice(-80);
  return { ok: true, stan: s, zdarzenia: zd };
}

// ── 🤖 bot (Vs Bot, Wyrocznia testów) ──
/**
 * Ruch bota: gra UCZCIWIE — wie tylko to, co wie jego gracz (`wie`, `sprawdzone`), nie zagląda do `cel`.
 * Plan: pieczęcie po kolei → Piec (przekuć cechy, które zna, a które się nie zgadzają) → Piedestał.
 */
export function ruchBota(s: StanAreny): Ruch {
  const g = aktywny(s);
  const zle = NAZWY_CECH.filter((c) => g.wie[c] !== undefined && g.przedmiot[c] !== g.wie[c]);
  const znaWszystko = NAZWY_CECH.every((c) => g.wie[c] !== undefined);
  const poziom = g.poziom ?? 'sredni';
  // ✨ raz na rundę: słowo z tego, co bot wie (materiał zgaduje z obecnego przedmiotu) — tylko gdy coś zmieni; łatwy nie zna słów
  // trudny czeka ze słowem, aż zna cały cel (Runa Materiału) — wtedy jedno słowo naprawia wszystko, bez drogi do Pieca
  if (poziom !== 'latwy' && moznaWytworzyc(s) && zle.length && (poziom !== 'trudny' || znaWszystko)) return { typ: 'wytworz', slowo: NAZWY_CECH.map((c) => g.wie[c] ?? g.przedmiot[c]).join(' ') };
  if (s.faza === 'rzut') return { typ: 'rzut' };
  if (s.faza === 'akcja') {
    if (zle.length && obokPieca(s, g)) return { typ: 'piec', cecha: zle[0], wartosc: g.wie[zle[0]]! };
    if (g.pieczecie >= 3 && !zle.length && znaWszystko && obokPiedestalu(g)) return { typ: 'poloz' };
    return { typ: 'koniec' };
  }
  // faza ruch — dokąd: znana, a niezgodna cecha → do Pieca; inaczej następna pieczęć; po trzech → obok Piedestału
  const doPieca = sasiedzi(s, s.piec), dalej = g.pieczecie < 3 ? [s.pieczecie[g.pieczecie]] : PIEDESTAL.flatMap((p) => sasiedzi(s, p));
  // trudny: Piec po drodze — przed pieczęciami tylko, gdy jest bliżej niż następna pieczęć (i tak trzeba tam być przed Piedestałem)
  // trudny z wolnym słowem nie idzie do Pieca — naprawi wszystko słowem na początku tury
  const cele: Pole[] = !zle.length || (poziom === 'trudny' && !g.wytworzyl) ? dalej
    : poziom === 'trudny' && g.pieczecie < 3 && (odleglosci(s, doPieca, krokiGracza(g)).get(klucz(g.pole)) ?? 99) > (odleglosci(s, dalej, krokiGracza(g)).get(klucz(g.pole)) ?? 99) ? dalej
    : doPieca;
  // kroki z odbiciem są symetryczne, więc BFS wstecz od celu = droga gracza do celu
  const odleglosc = odleglosci(s, cele, krokiGracza(g));
  const teraz = odleglosc.get(klucz(g.pole)) ?? 99;
  if (teraz === 0) return { typ: 'stoj' };
  const najlepsze = osiagalne(s).map((x) => ({ x, d: odleglosc.get(klucz(x.pole)) ?? 99 })).sort((a, b) => a.d - b.d || klucz(a.x.pole) - klucz(b.x.pole));
  if (!najlepsze.length) return { typ: 'stoj' };
  // łatwy: co ~czwarty ruch błądzi — pole wybrane z ziarna i chwili (deterministycznie, bez ruszania losu rundy)
  if (poziom === 'latwy' && hasz(s.ziarno, s.tura, s.kolej, klucz(g.pole)) % 4 === 0) {
    const w = najlepsze[hasz(s.ziarno, s.tura, 7, s.kolej) % najlepsze.length];
    return { typ: 'idz', pole: nazwaPola(w.x.pole) };
  }
  if (najlepsze[0].d < teraz) return { typ: 'idz', pole: nazwaPola(najlepsze[0].x.pole) };
  // zator (ktoś stoi na jedynej drodze): krok w bok, wybór zależny od tury — dwa boty nie czekają na siebie w nieskończoność
  const bok = najlepsze.filter((o) => o.d === najlepsze[0].d);
  return { typ: 'idz', pole: nazwaPola(bok[(s.tura + s.kolej) % bok.length].x.pole) };
}
/** Liczba z kilku liczb (mieszanie jak w mulberry32) — wybory bota bez zmiany losu rundy. */
function hasz(...l: number[]): number {
  let h = 0x9e3779b9;
  for (const x of l) { h = Math.imul(h ^ (x >>> 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  return h >>> 0;
}
function sasiedzi(s: StanAreny, p: Pole): Pole[] {
  const r: Pole[] = [];
  for (let dk = -1; dk <= 1; dk++) for (let dw = -1; dw <= 1; dw++) {
    const q = { k: p.k + dk, w: p.w + dw };
    if ((dk || dw) && naPlanszy(q) && !zablokowane(s, q)) r.push(q);
  }
  return r;
}
/** Odległość (kroki w 4 kierunkach) od każdego pola do najbliższego z `cele` — BFS wstecz, gracze nie blokują. */
function odleglosci(s: StanAreny, cele: Pole[], kroki: readonly Krok[] = KROKI): Map<number, number> {
  const d = new Map<number, number>();
  let fala = cele.filter((p) => !zablokowane(s, p));
  for (const p of fala) d.set(klucz(p), 0);
  for (let n = 1; fala.length; n++) {
    const nowa: Pole[] = [];
    for (const p of fala) for (const [dk, dw] of kroki) {
      const q = { k: p.k + dk, w: p.w + dw };
      if (!naPlanszy(q) || zablokowane(s, q) || d.has(klucz(q))) continue;
      d.set(klucz(q), n); nowa.push(q);
    }
    fala = nowa;
  }
  return d;
}

/** Widok tekstowy dla Towarzysza AI (A3) i dziennika testów — czyste. */
export function opisStanu(s: StanAreny, dla: string): string {
  const g = s.gracze.find((x) => x.id === dla) ?? aktywny(s);
  const wie = NAZWY_CECH.map((c) => `${NAZWA_CECHY[c]}: ${g.wie[c] ? SLOWA[g.wie[c]!] : '?'}`).join(', ');
  return [
    t(`Zagadka: „${tytulCelu(s.cel)}” (cel — ${wie}).`, `Riddle: “${tytulCelu(s.cel)}” (target — ${wie}).`),
    t(`Twój przedmiot: ${opisPrzedmiotu(g.przedmiot)}. Pieczęcie: ${g.pieczecie}/3. Stoisz na ${nazwaPola(g.pole)}.`, `Your item: ${opisPrzedmiotu(g.przedmiot)}. Seals: ${g.pieczecie}/3. You stand on ${nazwaPola(g.pole)}.`),
    t(`Pieczęcie: ${s.pieczecie.map((p, i) => `${i + 1}=${nazwaPola(p)}`).join(', ')} · Piec: ${nazwaPola(s.piec)} · Kule: ${s.kule.map(nazwaPola).join(', ')} · Piedestał: D4–E5.`, `Seals: ${s.pieczecie.map((p, i) => `${i + 1}=${nazwaPola(p)}`).join(', ')} · Furnace: ${nazwaPola(s.piec)} · Orbs: ${s.kule.map(nazwaPola).join(', ')} · Pedestal: D4–E5.`),
  ].join('\n');
}
