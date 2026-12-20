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
import type { PaczkaStada } from './stado.ts';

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
/** 🏅 A5b tryb taktyczny: próg Chwały kończący rundę i nagrody. */
export const PROG_CHWALY = 10;
export const CHWALA = { pieczec: 1, pulapka: 1, wiezyczka: 1, budowla: 2, piedestal: 5 } as const;
/**
 * 🏛️ A5c: budowle (tryb taktyczny). Stoją jak Piec (nie wchodzi się na nie); obok którejś, po ruchu, gracz zaczyna jej
 * mini-gierkę — kończy to turę. Udana: +2 Chwały i ulepszenie. Każda budowla raz na rundę dla gracza (udana czy nie).
 * Wynik mini-gierki daje scena (człowiek gra), bot i Towarzysz — `probaBudowli` (szansa z poziomu, z ziarna).
 */
export type RodzajBudowli = 'astrolabium' | 'kociolek' | 'postument';
export const BUDOWLE: readonly RodzajBudowli[] = ['astrolabium', 'kociolek', 'postument'];
export interface Budowla { rodzaj: RodzajBudowli; pole: Pole }
export const NAZWA_BUDOWLI: Record<RodzajBudowli, string> = { astrolabium: t('Astrolabium', 'Astrolabe'), kociolek: t('Kociołek Alchemika', 'Alchemist’s Cauldron'), postument: t('Postument Kryształu', 'Crystal Plinth') };
export const ULEPSZENIE: Record<RodzajBudowli, string> = {
  astrolabium: t('+2 do następnego rzutu', '+2 to your next roll'),
  kociolek: t('+1 wieżyczka i +1 pułapka, Twoje wieżyczki +2 strzały', '+1 turret and +1 trap, your turrets +2 shots'),
  postument: t('tarcza — odbija następną pułapkę albo wieżyczkę', 'a shield — deflects the next trap or turret'),
};
/** Szansa (%) udanej mini-gierki bota i Towarzysza wg poziomu. */
export const SZANSA_BUDOWLI: Record<Poziom, number> = { latwy: 40, sredni: 60, trudny: 80 };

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
export type RodzajKuli = 'podpowiedz' | 'nagroda' | 'pulapka' | 'skrot' | 'przedmiot' | 'nic';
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
  /** 🏅 A5b (tylko tryb taktyczny): Chwała, zapas przedmiotów taktycznych, pomocnik na planszy, akcja taktyczna w tej turze,
   * Kule już obudzone przez pomocnika (indeksy s.kule) */
  chwala?: number; zapas?: Record<TypObiektu, number>; pomocnik?: Pole | null; taktyka?: boolean; kulePomocnika?: number[];
  /** 🏛️ A5c: budowle już odwiedzone (indeksy s.budowle) i tarcza z Postumentu */ budowle?: number[]; tarcza?: boolean;
  /** 🤝 B2 (runda z sojuszami): id sojusznika; oferta czekająca na odpowiedź (od kogo); komu już proponował w tej rundzie */
  sojusznik?: string | null; oferta?: string | null; zaproszeni?: string[];
}
export type TypObiektu = 'pulapka' | 'wiezyczka';
/** Przedmiot taktyczny na planszy. Pułapki rywali są niewidoczne (scena i widoki ich nie pokazują). */
export interface Obiekt { id: number; typ: TypObiektu; wlasciciel: string; pole: Pole; /** wieżyczka: strzały do rozpadu */ ladunki?: number }
export const LADUNKI_WIEZYCZKI = 3;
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
  /** A5b: pułapki i wieżyczki (tylko tryb taktyczny) */
  obiekty?: Obiekt[];
  /** A5c: budowle z mini-gierkami (tylko tryb taktyczny) */
  budowle?: Budowla[];
  /** 🤝 B2: sojusze w tej rundzie; `zwyciezcy` — wspólna wygrana sojuszu (zwycięzca i jego sojusznik) */
  sojusze?: boolean; zwyciezcy?: string[];
  /** 📜 C: zagadka Stada, która wybrała cel tej rundy (tekst już w języku gry) */
  zagadka?: { id: string; tytul: string; wiersz: string; autor?: string };
  /** 🔮 C: wróżby Kuli od Stada (zdanie nastroju przed zdarzeniem; mechanika bez zmian) */
  wrozby?: { rodzaj: RodzajKuli; tekst: string }[];
}
export interface OpcjeRundy { zasady?: Zasady; /** 📜🔮 C: zagadki i wróżby Stada (po ✓ w Izbie) */ stado?: PaczkaStada; /** 🤝 B2: sojusze dozwolone (≥ 3 graczy) */ sojusze?: boolean; gracze: { id: string; nazwa: string; postac: string; bot?: boolean; poziom?: Poziom; wzorzec?: number[]; przedmiot?: Przedmiot; slowo?: string }[] }

const zajetePrzez = (s: StanAreny, p: Pole) => s.gracze.find((g) => rowne(g.pole, p)) ?? null;
/** Pole, na które się nie wchodzi: Piedestał i Piec. */
export const zablokowane = (s: { piec: Pole; budowle?: Budowla[] }, p: Pole) => PIEDESTAL.some((x) => rowne(x, p)) || rowne(s.piec, p) || !!s.budowle?.some((b) => rowne(b.pole, p));
/** A5b: pole zajęte przez wieżyczkę albo pomocnika (nikt przez nie nie przechodzi). Pułapki nie blokują. */
export const stoiObiekt = (s: Pick<StanAreny, 'obiekty' | 'gracze'>, p: Pole) =>
  !!s.obiekty?.some((o) => o.typ === 'wiezyczka' && rowne(o.pole, p)) || s.gracze.some((g) => g.pomocnik && rowne(g.pomocnik, p));
const pulapkaNa = (s: StanAreny, p: Pole) => s.obiekty?.find((o) => o.typ === 'pulapka' && rowne(o.pole, p)) ?? null;
/**
 * A5b: gdzie wolno postawić pułapkę/wieżyczkę albo pomocnika: sąsiednie pole (8 kierunków) wokół `wokol`, na planszy,
 * wolne (bez gracza, obiektu, pomocnika, pułapki), nie pieczęć, nie przy Piedestale; przedmioty także nie na Kuli
 * (pomocnik — wolno, po to chodzi).
 */
export function miejscaTaktyki(s: StanAreny, wokol: Pole, naKule = false): Pole[] {
  const r: Pole[] = [];
  for (let dk = -1; dk <= 1; dk++) for (let dw = -1; dw <= 1; dw++) {
    const q = { k: wokol.k + dk, w: wokol.w + dw };
    if (!(dk || dw) || !naPlanszy(q) || zablokowane(s, q) || stoiObiekt(s, q) || pulapkaNa(s, q) || zajetePrzez(s, q)) continue;
    if (s.pieczecie.some((p) => rowne(p, q)) || PIEDESTAL.some((p) => obok(p, q))) continue;
    if (!naKule && s.kule.some((p) => rowne(p, q))) continue;
    r.push(q);
  }
  return r;
}
/**
 * Czy nowa przeszkoda na `p` (wieżyczka, pomocnik) zostawia każdemu graczowi drogę jego krokami do brakujących pieczęci,
 * do pola przy Piecu i przy Piedestale. `bez` = pole, które przeszkoda zwalnia (pomocnik w drodze).
 */
export function nieOdcina(s: StanAreny, p: Pole, bez?: Pole): boolean {
  const blok = (q: Pole) => rowne(q, p) || (zablokowane(s, q) || stoiObiekt(s, q)) && !(bez && rowne(q, bez));
  return s.gracze.every((g) => {
    const byl = new Set([klucz(g.pole)]);
    for (let fala = [g.pole]; fala.length;) {
      const nowa: Pole[] = [];
      for (const a of fala) for (const [dk, dw] of krokiGracza(g)) {
        const q = { k: a.k + dk, w: a.w + dw };
        if (naPlanszy(q) && !blok(q) && !byl.has(klucz(q))) { byl.add(klucz(q)); nowa.push(q); }
      }
      fala = nowa;
    }
    const pola = [...byl].map((k) => ({ k: Math.floor(k / BOK), w: k % BOK }));
    return s.pieczecie.slice(g.pieczecie).every((c) => byl.has(klucz(c)))
      && pola.some((q) => obok(q, s.piec)) && pola.some((q) => PIEDESTAL.some((c) => obok(q, c)));
  });
}
/** Gdzie aktywny gracz może postawić pułapkę / wieżyczkę (wieżyczka nikomu nie odcina drogi). */
export const miejscaStawiania = (s: StanAreny, co: TypObiektu) => miejscaTaktyki(s, aktywny(s).pole).filter((p) => co === 'pulapka' || nieOdcina(s, p));
/** Dokąd może stanąć / pójść pomocnik aktywnego gracza (nikomu nie odcina drogi). */
export const miejscaPomocnika = (s: StanAreny) => { const g = aktywny(s); return miejscaTaktyki(s, g.pomocnik ?? g.pole, true).filter((p) => nieOdcina(s, p, g.pomocnik ?? undefined)); };
/** 🏛️ Budowle obok aktywnego gracza, których jeszcze nie odwiedził (indeksy s.budowle). */
export function budowleObok(s: StanAreny): number[] {
  if (s.zasady !== 'taktyczny' || s.faza !== 'akcja') return [];
  const g = aktywny(s);
  return (s.budowle ?? []).flatMap((b, i) => (obok(g.pole, b.pole) && !(g.budowle ?? []).includes(i) ? [i] : []));
}
/** 🎲 Mini-gierka bota / Towarzysza: szansa z poziomu, wynik z ziarna (deterministycznie, bez ruszania losu rundy). */
export function probaBudowli(s: StanAreny, nr: number, poziom: Poziom = 'sredni'): boolean {
  return hasz(s.ziarno, s.tura, s.kolej, 9100 + nr) % 100 < SZANSA_BUDOWLI[poziom];
}
/** Czy aktywny gracz może teraz zrobić akcję taktyczną (tryb taktyczny, po ruchu, raz na turę). */
export const moznaTaktyke = (s: StanAreny) => s.zasady === 'taktyczny' && s.faza === 'akcja' && !aktywny(s).taktyka;
/** Ranking Chwały (malejąco); remis = kilku na szczycie. */
export function rankingChwaly(s: StanAreny): { id: string; nazwa: string; chwala: number }[] {
  return s.gracze.map((g) => ({ id: g.id, nazwa: g.nazwa, chwala: g.chwala ?? 0 })).sort((a, b) => b.chwala - a.chwala);
}

/**
 * 🏛️ Trzy budowle: wolne pola z dala od mety (≥ 2), od startów, pieczęci, Pieca, Kul i od siebie nawzajem (nie obok), każda
 * z wolnym sąsiadem; po rozstawieniu zwykły ruch (4 strony) wciąż dochodzi wszędzie, gdzie trzeba. Kolejność z hasza.
 */
function rozstawBudowle(ziarno: number, pieczecie: Pole[], piec: Pole, kule: Pole[]): Budowla[] {
  const pola = Array.from({ length: BOK * BOK }, (_, i) => ({ k: Math.floor(i / BOK), w: i % BOK }));
  const dystMety = (p: Pole) => Math.min(...PIEDESTAL.map((x) => Math.max(Math.abs(x.k - p.k), Math.abs(x.w - p.w))));
  for (let proba = 0; proba < 60; proba++) {
    // po 20 próbach wolno stanąć obok Kuli, po 40 — obok pieczęci (nigdy na nich, nigdy obok startu ani Pieca)
    const obokNie = [...STARTY, piec, ...(proba < 40 ? pieczecie : []), ...(proba < 20 ? kule : [])];
    const kand = pola.filter((p) => dystMety(p) >= 2 && ![...pieczecie, ...kule].some((q) => rowne(p, q)) && !obokNie.some((q) => rowne(p, q) || obok(p, q)))
      .map((p) => ({ p, h: hasz(ziarno, 4242, proba, klucz(p)) })).sort((a, b) => a.h - b.h).map((x) => x.p);
    const wybrane: Pole[] = [];
    for (const p of kand) { if (wybrane.length < 3 && wybrane.every((q) => Math.max(Math.abs(q.k - p.k), Math.abs(q.w - p.w)) >= 2)) wybrane.push(p); }
    if (wybrane.length < 3) continue;
    const budowle = BUDOWLE.map((rodzaj, i) => ({ rodzaj, pole: wybrane[i] }));
    if (STARTY.every((st) => wzorzecGrywalny({ pieczecie, piec, budowle }, [1, 3, 5], st))) return budowle;
  }
  return [];
}

/**
 * Nowa runda z ziarna — czyste (test). Cel, pieczęcie, Piec i Kule rozstawione deterministycznie; przedmiot gracza bez
 * podanego = „surowy” (losowe cechy — prawie zawsze trzeba go przekuć). Pieczęcie stoją z dala od siebie i od mety.
 */
export function nowaRunda(ziarno: number, o: OpcjeRundy): StanAreny {
  if (!o.gracze.length || o.gracze.length > MAX_GRACZY) throw new Error(t(`Graczy ma być 1–${MAX_GRACZY}.`, `There must be 1–${MAX_GRACZY} players.`));
  const L = losowacz(ziarno);
  const wybierz = <T,>(l: readonly T[]) => l[L.int(l.length)];
  let cel: Przedmiot = { rodzaj: wybierz(CECHY.rodzaj), material: wybierz(CECHY.material), zywiol: wybierz(CECHY.zywiol) };
  // 📜 C: zagadka Stada wybiera cel haszem ziarna — losowania rundy zostają te same (plansza bez zmian)
  const zs = o.stado?.zagadki ?? [];
  const zagadka = zs.length ? zs[hasz(ziarno >>> 0, 7177) % zs.length] : null;
  if (zagadka) cel = { ...zagadka.cel };
  const wrozby = (o.stado?.wrozby ?? []).map((w) => ({ rodzaj: w.rodzaj, tekst: t(w.pl, w.en) }));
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
  // 🏛️ budowle (A5c) — z hasza ziarna, bez ruszania losu rundy (reszta rundy jak w innych trybach)
  const budowle = zasady === 'taktyczny' ? rozstawBudowle(ziarno, pieczecie, piec, kule) : undefined;
  // 🧭 tryb taktyczny: wzorzec podany (człowiek) musi być grywalny; brak = losowy grywalny z ziarna (boty, Towarzysz)
  if (o.sojusze && gracze.length >= 3) for (const g of gracze) Object.assign(g, { sojusznik: null, oferta: null, zaproszeni: [] });
  if (zasady === 'taktyczny') gracze.forEach((g, i) => {
    const podany = o.gracze[i].wzorzec;
    if (podany !== undefined) {
      const w = czytajWzorzec(podany);
      if (!w) throw new Error(t('Wzorzec ruchu to 3 różne pola z 9 (0–8).', 'A move pattern is 3 different squares out of 9 (0–8).'));
      if (!wzorzecGrywalny({ pieczecie, piec, budowle }, w, STARTY[i])) throw new Error(t('Z tym wzorcem nie dojdziesz do wszystkich pieczęci i Piedestału — wybierz inne pola.', 'With this pattern you cannot reach every seal and the Pedestal — pick other squares.'));
      g.wzorzec = w;
    } else g.wzorzec = losowyWzorzec({ pieczecie, piec, budowle }, ziarno, i);
    Object.assign(g, { chwala: 0, zapas: { pulapka: 1, wiezyczka: 1 }, pomocnik: null, taktyka: false, kulePomocnika: [], budowle: [], tarcza: false });
  });
  const s: StanAreny = {
    wersja: 1, ziarno: ziarno >>> 0, zasady, cel, pieczecie, piec, kule, gracze, kolej: 0, tura: 1,
    faza: zKoscia(zasady) ? 'rzut' : 'ruch', rzut: null, zostalo: zasady === 'ruch' ? 1 : 0, los: L.stan(),
    zwyciezca: null, koniecPowod: null,
    ...(zasady === 'taktyczny' ? { obiekty: [], budowle } : {}),
    ...(o.sojusze && gracze.length >= 3 ? { sojusze: true } : {}),
    ...(zagadka ? { zagadka: { id: zagadka.id, tytul: t(zagadka.tytul, zagadka.tytulEn), wiersz: t(zagadka.wiersz, zagadka.wierszEn), ...(zagadka.autor ? { autor: zagadka.autor } : {}) } } : {}),
    ...(wrozby.length ? { wrozby } : {}),
    dziennik: [...(zagadka ? [{ gracz: null, rodzaj: 'zagadka', tekst: `📜 ${t('Zagadka Stada', 'Riddle of the Herd')} „${t(zagadka.tytul, zagadka.tytulEn)}”${zagadka.autor ? ` (${zagadka.autor})` : ''}: <i>${t(zagadka.wiersz, zagadka.wierszEn)}</i>` }] : []),
      { gracz: null, rodzaj: 'zagadka', tekst: t(`Zagadka rundy: wytwórz „${tytulCelu(cel)}”. Z czego? Powie Runa Materiału (pieczęć 1).`, `Round riddle: craft “${tytulCelu(cel)}”. Made of what? The Rune of Material (seal 1) will tell.`) }],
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
  | { typ: 'koniec' }
  /** 🪤🗼 A5b: postaw pułapkę albo wieżyczkę na sąsiednim polu (akcja taktyczna, nie kończy tury) */
  | { typ: 'postaw'; co: TypObiektu; pole: string }
  /** 🧚 A5b: postaw pomocnika obok siebie albo przesuń go o 1 pole (akcja taktyczna, nie kończy tury) */
  | { typ: 'pomocnik'; pole: string }
  /** 🏛️ A5c: mini-gierka budowli obok (po ruchu; kończy turę). `udana` — wynik gierki (scena) albo `probaBudowli` (bot, AI) */
  | { typ: 'budowla'; nr: number; udana: boolean }
  /** 🤝 B2: propozycja sojuszu (po ruchu, nie kończy tury) — adresat odpowiada na początku swojej tury */
  | { typ: 'sojusz'; z: string }
  /** 🤝 B2: odpowiedź na ofertę sojuszu (na początku tury, zanim cokolwiek innego) */
  | { typ: 'odpowiedz'; tak: boolean }
  /** 🤝 B2: zamiana przedmiotami z sojusznikiem stojącym obok (po ruchu, kończy turę) */
  | { typ: 'przekaz' }
  /** 💔 B2: zerwanie sojuszu (po ruchu) — kara: tracisz następną turę */
  | { typ: 'zerwij' };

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
export function wzorzecGrywalny(s: Pick<StanAreny, 'pieczecie' | 'piec' | 'budowle'>, w: readonly number[], start: Pole): boolean {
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
export function losowyWzorzec(s: Pick<StanAreny, 'pieczecie' | 'piec' | 'budowle'>, ziarno: number, nr: number): number[] {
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
        if (!naPlanszy(q) || zablokowane(s, q) || stoiObiekt(s, q) || wynik.has(klucz(q))) continue;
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

// ── 🤝 B2: sojusze ──
/** Sojusznik gracza (obiekt) albo null. */
export const sojusznikGracza = (s: Pick<StanAreny, 'gracze'>, g: Pick<Gracz, 'sojusznik'>) => (g.sojusznik ? s.gracze.find((x) => x.id === g.sojusznik) ?? null : null);
/** Czy dwa id to ten sam gracz albo sojusznicy (pułapki i wieżyczki sojusznika nie ranią). */
export const swoi = (s: Pick<StanAreny, 'gracze'>, a: string, b: string) => a === b || s.gracze.some((g) => g.id === a && g.sojusznik === b);
/** Początek tury aktywnego gracza (przed rzutem / przed krokiem) — wtedy odpowiada się na ofertę i wypowiada słowo. */
export const poczatekTury = (s: StanAreny) => s.faza === 'rzut' || (s.zasady === 'ruch' && s.faza === 'ruch' && s.rzut === null);
/** Komu aktywny gracz może teraz zaproponować sojusz (po ruchu; obaj bez sojusznika, bez czekającej oferty). */
export function kandydaciSojuszu(s: StanAreny): Gracz[] {
  const g = aktywny(s);
  if (!s.sojusze || s.faza !== 'akcja' || g.sojusznik || s.gracze.some((x) => x.oferta === g.id)) return [];
  return s.gracze.filter((x) => x.id !== g.id && !x.sojusznik && !x.oferta && !(g.zaproszeni ?? []).includes(x.id));
}
/** Czy aktywny gracz stoi obok sojusznika (zamiana przedmiotów). */
export const sojusznikObok = (s: StanAreny) => { const g = aktywny(s), a = sojusznikGracza(s, g); return !!a && obok(g.pole, a.pole); };

/** Wszystkie dozwolone ruchy aktywnego gracza (UI, Towarzysz, testy). */
export function dozwolone(s: StanAreny): Ruch[] {
  if (s.faza === 'koniec') return [];
  const g = aktywny(s);
  // 🤝 B2: czekająca oferta sojuszu — najpierw odpowiedź
  if (g.oferta && poczatekTury(s)) return [{ typ: 'odpowiedz', tak: true }, { typ: 'odpowiedz', tak: false }];
  // ✨ „wytworz” przyjmuje dowolne słowo — tu stoi jako wzór z pustym słowem (UI i Towarzysz wpisują własne)
  const slowo: Ruch[] = moznaWytworzyc(s) ? [{ typ: 'wytworz', slowo: '' }] : [];
  if (s.faza === 'rzut') return [{ typ: 'rzut' }, ...slowo];
  if (s.faza === 'ruch') return [...osiagalne(s).map((x) => ({ typ: 'idz', pole: nazwaPola(x.pole) }) as Ruch), { typ: 'stoj' }, ...slowo];
  const r: Ruch[] = [];
  if (obokPieca(s, g)) for (const c of NAZWY_CECH) for (const w of CECHY[c]) if (g.przedmiot[c] !== w) r.push({ typ: 'piec', cecha: c, wartosc: w });
  if (obokPiedestalu(g) && g.pieczecie >= 3) r.push({ typ: 'poloz' });
  if (moznaTaktyke(s)) {
    for (const co of ['pulapka', 'wiezyczka'] as const) if ((g.zapas?.[co] ?? 0) > 0) for (const p of miejscaStawiania(s, co)) r.push({ typ: 'postaw', co, pole: nazwaPola(p) });
    for (const p of miejscaPomocnika(s)) r.push({ typ: 'pomocnik', pole: nazwaPola(p) });
  }
  for (const nr of budowleObok(s)) r.push({ typ: 'budowla', nr, udana: true });
  for (const x of kandydaciSojuszu(s)) r.push({ typ: 'sojusz', z: x.id });
  if (sojusznikObok(s)) r.push({ typ: 'przekaz' });
  if (s.sojusze && g.sojusznik) r.push({ typ: 'zerwij' });
  r.push({ typ: 'koniec' });
  return r;
}

const KULA_POLE: [RodzajKuli, number][] = [['podpowiedz', 3], ['nagroda', 3], ['skrot', 2], ['pulapka', 2]];
/** Tryb taktyczny: Kula daje też przedmiot taktyczny; pomocnik budzi tylko dobre strony Kuli. */
const KULA_TAKTYCZNA: [RodzajKuli, number][] = [['podpowiedz', 3], ['nagroda', 2], ['przedmiot', 3], ['skrot', 2], ['pulapka', 2]];
const KULA_POMOCNIKA: [RodzajKuli, number][] = [['podpowiedz', 3], ['nagroda', 3], ['przedmiot', 3]];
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
  if (g.oferta && poczatekTury(s) && ruch.typ !== 'odpowiedz') return { ok: false, blad: t(`Najpierw odpowiedz na ofertę sojuszu (${s.gracze.find((x) => x.id === g.oferta)?.nazwa ?? '?'}).`, `First answer the alliance offer (${s.gracze.find((x) => x.id === g.oferta)?.nazwa ?? '?'}).`) };
  const losKuli = (tab: [RodzajKuli, number][]) => { let n = L.int(tab.reduce((a, [, w]) => a + w, 0)); for (const [r, w] of tab) { if (n < w) return r; n -= w; } return 'nic' as RodzajKuli; };

  function kula(tab: [RodzajKuli, number][]) {
    const r = losKuli(tab);
    if (r === 'nic') return;
    // 🔮 C: wróżba Stada przed zdarzeniem — haszem (los rundy nietknięty, ta sama gra z wróżbami i bez)
    const wr = s.wrozby?.filter((w) => w.rodzaj === r) ?? [];
    if (wr.length) mow('kula', `🔮 <i>„${wr[hasz(s.ziarno, s.tura, s.kolej, 31) % wr.length].tekst}”</i>`);
    if (r === 'podpowiedz') {
      const nie = NAZWY_CECH.filter((c) => g.wie[c] === undefined);
      if (nie.length) { const c = nie[0]; g.wie[c] = s.cel[c]; mow('kula', t(`🔮 Kula szepcze: ${NAZWA_CECHY[c]} celu to ${SLOWA[s.cel[c]]}.`, `🔮 The Orb whispers: the target's ${NAZWA_CECHY[c]} is ${SLOWA[s.cel[c]]}.`)); }
      else { const zle = NAZWY_CECH.filter((c) => g.przedmiot[c] !== s.cel[c]); mow('kula', zle.length ? t(`🔮 Kula: w Twoim przedmiocie nie pasuje ${zle.map((c) => NAZWA_CECHY[c]).join(', ')}.`, `🔮 The Orb: your item's ${zle.map((c) => NAZWA_CECHY[c]).join(', ')} does not match.`) : t('🔮 Kula: Twój przedmiot jest gotowy.', '🔮 The Orb: your item is ready.')); }
    } else if (r === 'nagroda') {
      g.bonus += zKoscia(s.zasady) ? 2 : 1;
      mow('kula', zKoscia(s.zasady) ? t('🔮 Kula: +2 do następnego rzutu.', '🔮 The Orb: +2 to your next roll.') : t('🔮 Kula: dodatkowy krok w następnej turze.', '🔮 The Orb: an extra step next turn.'));
    } else if (r === 'przedmiot') {
      const co: TypObiektu = L.int(2) ? 'wiezyczka' : 'pulapka';
      if (g.zapas) g.zapas[co]++;
      mow('kula', co === 'pulapka' ? t('🔮 Kula: znajdujesz pułapkę (🪤 +1).', '🔮 The Orb: you find a trap (🪤 +1).') : t('🔮 Kula: znajdujesz wieżyczkę (🗼 +1).', '🔮 The Orb: you find a turret (🗼 +1).'));
    } else if (r === 'pulapka') {
      g.czeka += 1;
      mow('kula', t('🔮 Kula: pułapka — tracisz następną turę.', '🔮 The Orb: a trap — you lose your next turn.'));
    } else if (r === 'skrot') {
      // na następną pieczęć (albo obok niej, gdy zajęta), po trzech — obok Piedestału
      const nast = g.pieczecie < 3 ? s.pieczecie[g.pieczecie] : null;
      const kand = Array.from({ length: BOK * BOK }, (_, i) => ({ k: Math.floor(i / BOK), w: i % BOK }))
        .filter((p) => !zablokowane(s, p) && !stoiObiekt(s, p) && !zajetePrzez(s, p) && (nast ? rowne(p, nast) || obok(p, nast) : PIEDESTAL.some((c) => obok(p, c))))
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
        chwala(g, CHWALA.pieczec, t(`pieczęć ${nr + 1}`, `seal ${nr + 1}`));
        if (nr === 0) { g.wie.material = s.cel.material; mow('pieczec', t(`🗝️ Pieczęć 1 · Runa Materiału: przedmiot ma być z materiału: ${SLOWA[s.cel.material]}.`, `🗝️ Seal 1 · Rune of Material: the item must be made of ${SLOWA[s.cel.material]}.`)); }
        else if (nr === 1) {
          const z = zgodne(g.przedmiot, s.cel); g.sprawdzone = z;
          mow('pieczec', t(`🗝️ Pieczęć 2 · Odbicie: pasuje ${z.length}/3${z.length ? ` (${z.map((c) => NAZWA_CECHY[c]).join(', ')})` : ''}.`, `🗝️ Seal 2 · Reflection: ${z.length}/3 match${z.length ? ` (${z.map((c) => NAZWA_CECHY[c]).join(', ')})` : ''}.`));
        } else mow('pieczec', t('🗝️ Pieczęć 3 · Piedestał otwarty — połóż przedmiot, stojąc obok niego.', '🗝️ Seal 3 · The Pedestal is open — place the item while standing next to it.'));
      } else if (nr > g.pieczecie) mow('pieczec', t(`🔒 Pieczęć ${nr + 1} milczy — najpierw pieczęć ${g.pieczecie + 1}.`, `🔒 Seal ${nr + 1} is silent — first seal ${g.pieczecie + 1}.`));
    }
    if (!budzKule) return;
    const naKuli = s.kule.some((p) => rowne(p, g.pole));
    if (naKuli) kula(s.zasady === 'taktyczny' ? KULA_TAKTYCZNA : KULA_POLE);
    else if (s.zasady === 'ruch') kula(KULA_KRATKA);
  }
  /** 🏅 Chwała (tryb taktyczny): dopisuje punkty; próg kończy rundę. */
  function chwala(kto: Gracz, n: number, za: string) {
    if (s.zasady !== 'taktyczny' || s.faza === 'koniec') return;
    kto.chwala = (kto.chwala ?? 0) + n;
    mow('chwala', t(`🏅 ${kto.nazwa}: +${n} Chwały (${za}) — razem ${kto.chwala}.`, `🏅 ${kto.nazwa}: +${n} Glory (${za}) — ${kto.chwala} in total.`), kto.id);
    if (kto.chwala >= PROG_CHWALY) koniecChwaly(t(`${kto.nazwa} osiąga ${PROG_CHWALY} Chwały.`, `${kto.nazwa} reaches ${PROG_CHWALY} Glory.`));
  }
  /** Koniec rundy taktycznej: wygrywa najwięcej Chwały, równa na szczycie = remis. */
  function koniecChwaly(powod: string) {
    const r = rankingChwaly(s);
    // 🤝 równa Chwała dwóch sojuszników na szczycie to nie remis — wygrywają razem
    const naSzczycie = r.filter((x) => x.chwala === r[0].chwala);
    const remis = naSzczycie.length > 1 && !(naSzczycie.length === 2 && swoi(s, naSzczycie[0].id, naSzczycie[1].id));
    s.faza = 'koniec'; s.zwyciezca = remis ? null : r[0].id;
    if (!remis) wspolnaWygrana(r[0].id);
    s.koniecPowod = `${powod} ${remis
      ? t(`Remis: ${r.filter((x) => x.chwala === r[0].chwala).map((x) => x.nazwa).join(' i ')} mają po ${r[0].chwala} Chwały.`, `A draw: ${r.filter((x) => x.chwala === r[0].chwala).map((x) => x.nazwa).join(' and ')} have ${r[0].chwala} Glory each.`)
      : t(`🏆 Wygrywa ${r[0].nazwa} — ${r[0].chwala} Chwały.`, `🏆 ${r[0].nazwa} wins — ${r[0].chwala} Glory.`)}${s.zwyciezcy && s.zwyciezcy.length > 1 ? ` ${t(`🤝 Razem z sojusznikiem: ${s.gracze.find((x) => x.id === s.zwyciezcy![1])!.nazwa}.`, `🤝 Together with the ally: ${s.gracze.find((x) => x.id === s.zwyciezcy![1])!.nazwa}.`)}` : ''}`;
    mow('koniec', s.koniecPowod, null);
  }
  /** 🤝 Zwycięzca + jego sojusznik (wspólna wygrana). */
  function wspolnaWygrana(id: string) {
    const kto = s.gracze.find((x) => x.id === id);
    s.zwyciezcy = kto?.sojusznik ? [id, kto.sojusznik] : [id];
  }
  /** 🪤 Droga przez pułapkę rywala: stop na niej, tura stracona, Chwała dla właściciela. Zwraca pole zatrzymania albo null. */
  function pulapkaNaDrodze(droga: Pole[]): Pole | null {
    if (s.zasady !== 'taktyczny') return null;
    for (const p of droga.slice(1)) {
      const o = pulapkaNa(s, p);
      if (!o || swoi(s, o.wlasciciel, g.id)) continue;   // swoja albo sojusznika — przechodzi się
      s.obiekty = s.obiekty!.filter((x) => x !== o);
      if (g.tarcza) {
        g.tarcza = false;
        mow('tarcza', t(`🛡️ Tarcza ${g.nazwa} rozbija pułapkę na ${nazwaPola(p)}.`, `🛡️ ${g.nazwa}'s shield smashes a trap on ${nazwaPola(p)}.`));
        continue;
      }
      g.pole = p; g.czeka += 1;
      const wl = s.gracze.find((x) => x.id === o.wlasciciel);
      mow('pulapka', t(`🪤 ${g.nazwa} wpada w pułapkę na ${nazwaPola(p)} (${wl?.nazwa ?? '?'}) — traci turę.`, `🪤 ${g.nazwa} falls into a trap on ${nazwaPola(p)} (${wl?.nazwa ?? '?'}) — loses a turn.`));
      if (wl) chwala(wl, CHWALA.pulapka, t('pułapka', 'trap'));
      return p;
    }
    return null;
  }
  /** 🗼 Wieżyczki rywali obok pola, na którym gracz skończył ruch: odepchnięcie o 1 pole (jeśli się da), Chwała dla właściciela. */
  function wiezyczki() {
    if (s.zasady !== 'taktyczny') return;
    for (const o of [...(s.obiekty ?? [])]) {
      if (s.faza === 'koniec') return;
      if (o.typ !== 'wiezyczka' || swoi(s, o.wlasciciel, g.id) || !obok(o.pole, g.pole)) continue;
      if (g.tarcza) {
        g.tarcza = false;
        mow('tarcza', t(`🛡️ Tarcza ${g.nazwa} odbija strzał wieżyczki z ${nazwaPola(o.pole)}.`, `🛡️ ${g.nazwa}'s shield deflects the turret shot from ${nazwaPola(o.pole)}.`));
        continue;
      }
      const q = { k: g.pole.k + Math.sign(g.pole.k - o.pole.k), w: g.pole.w + Math.sign(g.pole.w - o.pole.w) };
      const wolne = naPlanszy(q) && !zablokowane(s, q) && !stoiObiekt(s, q) && !zajetePrzez(s, q);
      const wl = s.gracze.find((x) => x.id === o.wlasciciel);
      if (wolne) g.pole = q;
      mow('wiezyczka', wolne
        ? t(`🗼 Wieżyczka (${wl?.nazwa ?? '?'}) odpycha ${g.nazwa} na ${nazwaPola(q)}.`, `🗼 A turret (${wl?.nazwa ?? '?'}) pushes ${g.nazwa} to ${nazwaPola(q)}.`)
        : t(`🗼 Wieżyczka (${wl?.nazwa ?? '?'}) trafia ${g.nazwa}.`, `🗼 A turret (${wl?.nazwa ?? '?'}) hits ${g.nazwa}.`));
      o.ladunki = (o.ladunki ?? LADUNKI_WIEZYCZKI) - 1;
      if (o.ladunki <= 0) { s.obiekty = s.obiekty!.filter((x) => x !== o); mow('wiezyczka', t(`🗼 Wieżyczka na ${nazwaPola(o.pole)} kruszy się.`, `🗼 The turret on ${nazwaPola(o.pole)} crumbles.`), null); }
      if (wl) chwala(wl, CHWALA.wiezyczka, t('wieżyczka', 'turret'));
      // zepchnięcie na pieczęć działa jak wejście (Kula — nie)
      if (wolne && (s.faza as Faza) !== 'koniec') wejdz(false);
    }
  }
  function nastepny() {
    s.rzut = null;
    for (let i = 0; i < s.gracze.length * 2; i++) {
      s.kolej = (s.kolej + 1) % s.gracze.length;
      if (s.kolej === 0) s.tura++;
      if (s.tura > MAX_TUR) {
        if (s.zasady === 'taktyczny') return koniecChwaly(t(`Minęło ${MAX_TUR} tur.`, `${MAX_TUR} turns passed.`));
        s.faza = 'koniec'; s.koniecPowod = t(`Minęło ${MAX_TUR} tur — remis.`, `${MAX_TUR} turns passed — a draw.`); mow('koniec', s.koniecPowod, null); return;
      }
      const n = aktywny(s);
      if (n.czeka > 0) { n.czeka--; zd.push({ gracz: n.id, rodzaj: 'czeka', tekst: t(`${n.nazwa} stoi w pułapce (tura stracona).`, `${n.nazwa} is stuck in a trap (turn lost).`) }); continue; }
      break;
    }
    const n = aktywny(s);
    if (s.zasady === 'taktyczny') n.taktyka = false;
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
      // 🪤 pułapka rywala na drodze zatrzymuje (A5b); pole zatrzymania działa jak zwykłe wejście
      const stop = pulapkaNaDrodze(x.droga);
      // faza może się zmienić w środku (Chwała → koniec rundy) — TS tego nie widzi przez wywołania funkcji
      const skonczona = () => (s.faza as Faza) === 'koniec';
      if (stop) { if (!skonczona()) wejdz(); }
      else if (!przeniesiony) { g.pole = cel; wejdz(); }
      if (!skonczona()) wiezyczki();
      if (!skonczona()) s.faza = 'akcja';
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
      if (z.length === 3 && s.zasady === 'taktyczny') {
        mow('piedestal', t(`🏛️ ${g.nazwa} kładzie „${tytulCelu(s.cel)}” na Piedestale!`, `🏛️ ${g.nazwa} places “${tytulCelu(s.cel)}” on the Pedestal!`));
        g.chwala = (g.chwala ?? 0) + CHWALA.piedestal;
        mow('chwala', t(`🏅 ${g.nazwa}: +${CHWALA.piedestal} Chwały (Piedestał) — razem ${g.chwala}.`, `🏅 ${g.nazwa}: +${CHWALA.piedestal} Glory (Pedestal) — ${g.chwala} in total.`));
        koniecChwaly(t('Piedestał zamyka rundę.', 'The Pedestal closes the round.'));
        break;
      }
      if (z.length === 3) {
        s.faza = 'koniec'; s.zwyciezca = g.id; wspolnaWygrana(g.id);
        const soj = sojusznikGracza(s, g);
        s.koniecPowod = t(`🏆 ${g.nazwa} kładzie „${tytulCelu(s.cel)}” (${SLOWA[s.cel.material]}) na Piedestale!${soj ? ` 🤝 Wspólna wygrana z ${soj.nazwa}.` : ''}`, `🏆 ${g.nazwa} places “${tytulCelu(s.cel)}” (${SLOWA[s.cel.material]}) on the Pedestal!${soj ? ` 🤝 A shared victory with ${soj.nazwa}.` : ''}`);
        mow('wygrana', s.koniecPowod);
        break;
      }
      g.sprawdzone = z;
      mow('piedestal', t(`⛔ Piedestał odrzuca: nie pasuje ${3 - z.length}/3 (${NAZWY_CECH.filter((c) => !z.includes(c)).map((c) => NAZWA_CECHY[c]).join(', ')}).`, `⛔ The Pedestal refuses: ${3 - z.length}/3 do not match (${NAZWY_CECH.filter((c) => !z.includes(c)).map((c) => NAZWA_CECHY[c]).join(', ')}).`));
      nastepny();
      break;
    }
    case 'postaw': {
      if (s.zasady !== 'taktyczny') return { ok: false, blad: t('Pułapki i wieżyczki są w trybie taktycznym.', 'Traps and turrets belong to the tactical mode.') };
      if (s.faza !== 'akcja') return { ok: false, blad: t('Stawia się po ruchu.', 'You place things after moving.') };
      if (g.taktyka) return { ok: false, blad: t('Jedna akcja taktyczna na turę.', 'One tactical action per turn.') };
      if (ruch.co !== 'pulapka' && ruch.co !== 'wiezyczka') return { ok: false, blad: t('Postawić można pułapkę albo wieżyczkę.', 'You can place a trap or a turret.') };
      if ((g.zapas?.[ruch.co] ?? 0) < 1) return { ok: false, blad: ruch.co === 'pulapka' ? t('Nie masz pułapki.', 'You have no trap.') : t('Nie masz wieżyczki.', 'You have no turret.') };
      const p = pole(ruch.pole);
      if (!p || !miejscaTaktyki(s, g.pole).some((q) => rowne(q, p))) return { ok: false, blad: t('Stawiasz tylko obok siebie, na wolnym polu (nie na pieczęci, Kuli ani przy Piedestale).', 'Only next to you, on a free square (not on a seal, an Orb or by the Pedestal).') };
      if (ruch.co === 'wiezyczka' && !nieOdcina(s, p)) return { ok: false, blad: t('Wieżyczka na tym polu odcięłaby komuś drogę — wybierz inne.', 'A turret there would cut someone off — choose another square.') };
      g.zapas![ruch.co]--; g.taktyka = true;
      const obiekty = s.obiekty ?? (s.obiekty = []);
      obiekty.push({ id: Math.max(0, ...obiekty.map((o) => o.id)) + 1, typ: ruch.co, wlasciciel: g.id, pole: p, ...(ruch.co === 'wiezyczka' ? { ladunki: LADUNKI_WIEZYCZKI } : {}) });
      // tekst pułapki bez pola — rywale nie wiedzą, gdzie (scena pokazuje właścicielowi)
      mow('postaw', ruch.co === 'pulapka' ? t(`🪤 ${g.nazwa} zastawia ukrytą pułapkę.`, `🪤 ${g.nazwa} sets a hidden trap.`) : t(`🗼 ${g.nazwa} stawia wieżyczkę na ${nazwaPola(p)}.`, `🗼 ${g.nazwa} builds a turret on ${nazwaPola(p)}.`));
      break;
    }
    case 'pomocnik': {
      if (s.zasady !== 'taktyczny') return { ok: false, blad: t('Pomocnik jest w trybie taktycznym.', 'The helper belongs to the tactical mode.') };
      if (s.faza !== 'akcja') return { ok: false, blad: t('Pomocnik rusza po Twoim ruchu.', 'The helper moves after your move.') };
      if (g.taktyka) return { ok: false, blad: t('Jedna akcja taktyczna na turę.', 'One tactical action per turn.') };
      const p = pole(ruch.pole);
      const skad = g.pomocnik ?? g.pole;
      if (p && miejscaTaktyki(s, skad, true).some((q) => rowne(q, p)) && !nieOdcina(s, p, g.pomocnik ?? undefined)) return { ok: false, blad: t('Pomocnik na tym polu odciąłby komuś drogę.', 'The helper there would cut someone off.') };
      if (!p || !miejscaTaktyki(s, skad, true).some((q) => rowne(q, p))) return { ok: false, blad: g.pomocnik ? t('Pomocnik idzie o 1 pole, na wolne (nie pieczęć, nie przy Piedestale).', 'The helper moves 1 square, onto a free one (not a seal, not by the Pedestal).') : t('Pomocnika stawiasz obok siebie, na wolnym polu.', 'Place the helper next to you, on a free square.') };
      const nowy = !g.pomocnik;
      g.pomocnik = p; g.taktyka = true;
      mow('pomocnik', nowy ? t(`🧚 ${g.nazwa} wzywa pomocnika na ${nazwaPola(p)}.`, `🧚 ${g.nazwa} calls a helper to ${nazwaPola(p)}.`) : t(`🧚 Pomocnik (${g.nazwa}) → ${nazwaPola(p)}.`, `🧚 Helper (${g.nazwa}) → ${nazwaPola(p)}.`));
      // pomocnik na Kuli budzi ją dla właściciela — każdą Kulę raz na rundę, tylko dobre strony
      const nr = s.kule.findIndex((k) => rowne(k, p));
      if (nr >= 0 && !(g.kulePomocnika ?? []).includes(nr)) { g.kulePomocnika = [...(g.kulePomocnika ?? []), nr]; kula(KULA_POMOCNIKA); }
      break;
    }
    case 'budowla': {
      if (s.zasady !== 'taktyczny') return { ok: false, blad: t('Budowle są w trybie taktycznym.', 'Buildings belong to the tactical mode.') };
      if (s.faza !== 'akcja') return { ok: false, blad: t('Do budowli — po ruchu.', 'A building — after moving.') };
      const b = s.budowle?.[ruch.nr];
      if (!b) return { ok: false, blad: t('Nie ma takiej budowli.', 'No such building.') };
      if (!obok(g.pole, b.pole)) return { ok: false, blad: t(`${NAZWA_BUDOWLI[b.rodzaj]} jest za daleko — stań obok.`, `The ${NAZWA_BUDOWLI[b.rodzaj]} is too far — stand next to it.`) };
      if ((g.budowle ?? []).includes(ruch.nr)) return { ok: false, blad: t(`${NAZWA_BUDOWLI[b.rodzaj]}: już tu byłeś w tej rundzie.`, `${NAZWA_BUDOWLI[b.rodzaj]}: you have been here this round.`) };
      g.budowle = [...(g.budowle ?? []), ruch.nr];
      if (!ruch.udana) {
        mow('budowla', t(`🏛️ ${g.nazwa}: ${NAZWA_BUDOWLI[b.rodzaj]} — mini-gierka nieudana.`, `🏛️ ${g.nazwa}: ${NAZWA_BUDOWLI[b.rodzaj]} — the mini-game failed.`));
      } else {
        if (b.rodzaj === 'astrolabium') g.bonus += 2;
        else if (b.rodzaj === 'kociolek') {
          if (g.zapas) { g.zapas.wiezyczka++; g.zapas.pulapka++; }
          for (const o of s.obiekty ?? []) if (o.typ === 'wiezyczka' && o.wlasciciel === g.id) o.ladunki = (o.ladunki ?? LADUNKI_WIEZYCZKI) + 2;
        } else g.tarcza = true;
        mow('budowla', t(`🏛️ ${g.nazwa}: ${NAZWA_BUDOWLI[b.rodzaj]} — udało się! ${ULEPSZENIE[b.rodzaj]}.`, `🏛️ ${g.nazwa}: ${NAZWA_BUDOWLI[b.rodzaj]} — success! ${ULEPSZENIE[b.rodzaj]}.`));
        chwala(g, CHWALA.budowla, NAZWA_BUDOWLI[b.rodzaj]);
      }
      if ((s.faza as Faza) !== 'koniec') nastepny();
      break;
    }
    case 'sojusz': {
      if (!s.sojusze) return { ok: false, blad: t('W tej rundzie nie ma sojuszy.', 'There are no alliances in this round.') };
      if (s.faza !== 'akcja') return { ok: false, blad: t('Sojusz proponuje się po ruchu.', 'You propose an alliance after moving.') };
      const x = s.gracze.find((q) => q.id === ruch.z || q.nazwa.toLowerCase() === String(ruch.z).toLowerCase());
      if (!x || x.id === g.id) return { ok: false, blad: t('Nie ma takiego gracza.', 'No such player.') };
      if (g.sojusznik) return { ok: false, blad: t('Masz już sojusznika — najpierw zerwij.', 'You already have an ally — break up first.') };
      if (!kandydaciSojuszu(s).includes(x)) return { ok: false, blad: x.sojusznik ? t(`${x.nazwa} ma już sojusznika.`, `${x.nazwa} already has an ally.`) : t(`${x.nazwa} nie przyjmie teraz oferty (czeka inna albo już proponowałeś).`, `${x.nazwa} cannot take an offer now (another is pending or you already proposed).`) };
      x.oferta = g.id; g.zaproszeni = [...(g.zaproszeni ?? []), x.id];
      mow('sojusz', t(`🤝 ${g.nazwa} proponuje sojusz: ${x.nazwa} (odpowiedź na początku jego tury).`, `🤝 ${g.nazwa} offers an alliance to ${x.nazwa} (the answer comes at the start of their turn).`));
      break;
    }
    case 'odpowiedz': {
      if (!g.oferta) return { ok: false, blad: t('Nikt nie proponuje Ci sojuszu.', 'Nobody offers you an alliance.') };
      const od = s.gracze.find((q) => q.id === g.oferta)!;
      g.oferta = null;
      if (ruch.tak && !g.sojusznik && !od.sojusznik) {
        g.sojusznik = od.id; od.sojusznik = g.id;
        mow('sojusz', t(`🤝 ${g.nazwa} i ${od.nazwa} zawierają sojusz — wspólna wiedza o celu, swoje pułapki i wieżyczki ich nie ranią, wygrana jednego to wygrana obu.`, `🤝 ${g.nazwa} and ${od.nazwa} form an alliance — shared knowledge of the target, their traps and turrets spare each other, one's victory is both's.`));
      } else mow('sojusz', t(`✋ ${g.nazwa} odrzuca sojusz z ${od.nazwa}.`, `✋ ${g.nazwa} declines the alliance with ${od.nazwa}.`));
      break;
    }
    case 'przekaz': {
      if (s.faza !== 'akcja') return { ok: false, blad: t('Przedmiot przekazuje się po ruchu.', 'You hand over the item after moving.') };
      const a = sojusznikGracza(s, g);
      if (!a) return { ok: false, blad: t('Nie masz sojusznika.', 'You have no ally.') };
      if (!obok(g.pole, a.pole)) return { ok: false, blad: t(`${a.nazwa} stoi za daleko — stań obok.`, `${a.nazwa} is too far — stand next to them.`) };
      [g.przedmiot, a.przedmiot] = [a.przedmiot, g.przedmiot]; g.sprawdzone = null; a.sprawdzone = null;
      mow('przekaz', t(`🔁 ${g.nazwa} i ${a.nazwa} zamieniają się przedmiotami.`, `🔁 ${g.nazwa} and ${a.nazwa} swap items.`));
      nastepny();
      break;
    }
    case 'zerwij': {
      if (s.faza !== 'akcja') return { ok: false, blad: t('Sojusz zrywa się po ruchu.', 'You break an alliance after moving.') };
      const a = sojusznikGracza(s, g);
      if (!a) return { ok: false, blad: t('Nie masz sojusznika.', 'You have no ally.') };
      g.sojusznik = null; a.sojusznik = null; g.czeka += 1;
      mow('zerwij', t(`💔 ${g.nazwa} zrywa sojusz z ${a.nazwa} — kara: traci następną turę.`, `💔 ${g.nazwa} breaks the alliance with ${a.nazwa} — penalty: loses the next turn.`));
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
  // 🤝 wspólny cel: sojusznicy wiedzą to samo o celu (Runa Materiału, podpowiedzi Kul)
  if (s.sojusze) for (const x of s.gracze) {
    const a = sojusznikGracza(s, x);
    if (a) for (const c of NAZWY_CECH) if (x.wie[c] === undefined && a.wie[c] !== undefined) x.wie[c] = a.wie[c];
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
  // 🤝 B2: czekająca oferta — odmawia tylko samotny lider (nie dzieli się wygraną); łatwy przyjmuje zawsze
  if (g.oferta && poczatekTury(s)) {
    const wynik = (x: Gracz) => (s.zasady === 'taktyczny' ? (x.chwala ?? 0) : x.pieczecie);
    return { typ: 'odpowiedz', tak: poziom === 'latwy' || wynik(g) <= Math.max(...s.gracze.filter((x) => x.id !== g.id).map(wynik)) };
  }
  // ✨ raz na rundę: słowo z tego, co bot wie (materiał zgaduje z obecnego przedmiotu) — tylko gdy coś zmieni; łatwy nie zna słów
  // trudny czeka ze słowem, aż zna cały cel (Runa Materiału) — wtedy jedno słowo naprawia wszystko, bez drogi do Pieca
  if (poziom !== 'latwy' && moznaWytworzyc(s) && zle.length && (poziom !== 'trudny' || znaWszystko)) return { typ: 'wytworz', slowo: NAZWY_CECH.map((c) => g.wie[c] ?? g.przedmiot[c]).join(' ') };
  if (s.faza === 'rzut') return { typ: 'rzut' };
  if (s.faza === 'akcja') {
    if (g.pieczecie >= 3 && !zle.length && znaWszystko && obokPiedestalu(g)) return { typ: 'poloz' };
    // 🤝 B2: dobry przedmiot dla sojusznika bliżej mety; propozycja sojuszu (średni i trudny, od 3. tury)
    const r = sojuszBota(s, g, poziom, zle.length);
    if (r) return r;
    // 🏅 A5b: akcja taktyczna przed Piecem (Piec kończy turę); łatwy jej nie zna
    if (poziom !== 'latwy' && moznaTaktyke(s)) { const r = taktykaBota(s, g, poziom); if (r) return r; }
    // 🏛️ budowla obok (kończy turę) — chyba że trzeba przekuć w Piecu, który też stoi obok
    const bud = budowleObok(s);
    if (bud.length && !(zle.length && obokPieca(s, g))) return { typ: 'budowla', nr: bud[0], udana: probaBudowli(s, bud[0], poziom) };
    if (zle.length && obokPieca(s, g)) return { typ: 'piec', cecha: zle[0], wartosc: g.wie[zle[0]]! };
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
  if (najlepsze[0].d < teraz) {
    // 🏛️ średni i trudny: z równie dobrych pól wybierają takie obok nieodwiedzonej budowli
    const kusi = (p: Pole) => (s.budowle ?? []).some((b, i) => obok(p, b.pole) && !(g.budowle ?? []).includes(i));
    const przyBud = poziom !== 'latwy' ? najlepsze.find((o) => o.d === najlepsze[0].d && kusi(o.x.pole)) : undefined;
    return { typ: 'idz', pole: nazwaPola((przyBud ?? najlepsze[0]).x.pole) };
  }
  // zator (ktoś stoi na jedynej drodze): krok w bok, wybór zależny od tury — dwa boty nie czekają na siebie w nieskończoność
  const bok = najlepsze.filter((o) => o.d === najlepsze[0].d);
  return { typ: 'idz', pole: nazwaPola(bok[(s.tura + s.kolej) % bok.length].x.pole) };
}
/**
 * 🪤🗼🧚 A5b: akcja taktyczna bota. Pułapka/wieżyczka tam, gdzie rywal ma najbliżej do swojej następnej pieczęci (albo
 * Piedestału) — średni tylko, gdy to ≤ 2 pola, trudny zawsze najlepsze miejsce. Pomocnik: idzie do najbliższej Kuli, której
 * jeszcze nie budził. Pułapki rywali są dla bota tak samo niewidoczne jak dla ludzi (nie omija ich).
 */
export function taktykaBota(s: StanAreny, g: Gracz, poziom: Poziom): Ruch | null {
  const celRywala = (r: Gracz) => r.pieczecie < 3 ? [s.pieczecie[r.pieczecie]] : PIEDESTAL;
  const rywale = s.gracze.filter((r) => r.id !== g.id);
  const ocena = (p: Pole) => Math.min(99, ...rywale.flatMap((r) => celRywala(r).map((c) => Math.abs(c.k - p.k) + Math.abs(c.w - p.w))));
  const prog = poziom === 'trudny' ? 3 : 2;
  for (const co of ['wiezyczka', 'pulapka'] as const) {
    if ((g.zapas?.[co] ?? 0) < 1) continue;
    const miejsca = miejscaStawiania(s, co).map((p) => ({ p, o: ocena(p) })).sort((a, b) => a.o - b.o || klucz(a.p) - klucz(b.p));
    if (miejsca.length && miejsca[0].o <= prog) return { typ: 'postaw', co, pole: nazwaPola(miejsca[0].p) };
  }
  const wolneKule = s.kule.filter((_, i) => !(g.kulePomocnika ?? []).includes(i));
  if (!wolneKule.length) return null;
  const skad = g.pomocnik ?? g.pole;
  const dl = (p: Pole) => Math.min(...wolneKule.map((k) => Math.max(Math.abs(k.k - p.k), Math.abs(k.w - p.w))));
  const kroki = miejscaPomocnika(s).sort((a, b) => dl(a) - dl(b) || klucz(a) - klucz(b));
  // średni wzywa pomocnika tylko, gdy Kula jest blisko; trudny prowadzi go zawsze
  if (!kroki.length || (poziom === 'sredni' && !g.pomocnik && dl(kroki[0]) > 3)) return null;
  if (g.pomocnik && dl(kroki[0]) >= dl(skad)) return null;
  return { typ: 'pomocnik', pole: nazwaPola(kroki[0]) };
}
/**
 * 🤝 B2: sojusz bota. Zamiana: mój przedmiot pasuje do wszystkiego, co wiem, a sojusznik obok ma więcej pieczęci i gorszy
 * przedmiot. Propozycja (średni, trudny; od 3. tury): temu, kto ma najwięcej pieczęci — raz na rundę na gracza.
 */
function sojuszBota(s: StanAreny, g: Gracz, poziom: Poziom, mojeZle: number): Ruch | null {
  if (!s.sojusze) return null;
  const a = sojusznikGracza(s, g);
  if (a && sojusznikObok(s) && !mojeZle && NAZWY_CECH.every((c) => g.wie[c] !== undefined) && a.pieczecie > g.pieczecie
    && NAZWY_CECH.some((c) => a.przedmiot[c] !== g.wie[c])) return { typ: 'przekaz' };
  if (poziom === 'latwy' || s.tura < 3) return null;
  // koalicja przeciw liderowi: proponuje ten, kto jest z tyłu, i temu, kto też nie prowadzi
  const wynik = (x: Gracz) => (s.zasady === 'taktyczny' ? (x.chwala ?? 0) : x.pieczecie);
  const lider = Math.max(...s.gracze.map(wynik));
  if (wynik(g) >= lider) return null;
  const k = kandydaciSojuszu(s).filter((x) => wynik(x) < lider)
    .sort((x, y) => wynik(y) - wynik(x) || hasz(s.ziarno, 77, s.gracze.indexOf(x)) - hasz(s.ziarno, 77, s.gracze.indexOf(y)));
  return k.length ? { typ: 'sojusz', z: k[0].id } : null;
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
      if (!naPlanszy(q) || zablokowane(s, q) || stoiObiekt(s, q) || d.has(klucz(q))) continue;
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
    ...(s.zagadka ? [`📜 ${s.zagadka.tytul}: ${s.zagadka.wiersz}`] : []),
    t(`Twój przedmiot: ${opisPrzedmiotu(g.przedmiot)}. Pieczęcie: ${g.pieczecie}/3. Stoisz na ${nazwaPola(g.pole)}.`, `Your item: ${opisPrzedmiotu(g.przedmiot)}. Seals: ${g.pieczecie}/3. You stand on ${nazwaPola(g.pole)}.`),
    t(`Pieczęcie: ${s.pieczecie.map((p, i) => `${i + 1}=${nazwaPola(p)}`).join(', ')} · Piec: ${nazwaPola(s.piec)} · Kule: ${s.kule.map(nazwaPola).join(', ')} · Piedestał: D4–E5.`, `Seals: ${s.pieczecie.map((p, i) => `${i + 1}=${nazwaPola(p)}`).join(', ')} · Furnace: ${nazwaPola(s.piec)} · Orbs: ${s.kule.map(nazwaPola).join(', ')} · Pedestal: D4–E5.`),
  ].join('\n');
}
