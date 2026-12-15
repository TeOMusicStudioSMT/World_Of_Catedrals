/**
 * 🔮 Wyrocznia (RooM Companion Faza 2a): skryptowy gracz, który ZNA rozwiązania (czyta manifesty), ale gra wyłącznie
 * przez API Towarzysza — widok + ruchy z białej listy. Sprawdzian API, nie modelu: jeśli Wyrocznia nie przejdzie
 * pokoju, to brakuje czegoś w widoku albo w ruchach, a model językowy też by utknął.
 *
 * Plan w pokoju (po kolei): okno → skarby → pokrętła → kule → zagadki/astrolabium/kociołek → teksty (mogą dawać
 * odkrycia) → ukryte skarby (idź na stronę kryjówki, potem do rzeczy najbliżej) → Brama → drzwi (najpierw do nieodwiedzonych).
 *
 * `bieg` to wspólna pętla: Wyrocznia dziś, model językowy w 2b (ten sam licznik kroków i ten sam dziennik).
 */
import { ZABIERZ, STAN } from './widok.ts';
import { t } from '../../jezyk.ts';
import type { Obiekt, Akcja } from '../../silnik/manifest.ts';
import type { ZrodloPokoi } from './symulator.ts';
import { stronaPunktu } from './miejsca.ts';
import { opiszRuch, type Ruch, type WynikRuchu } from './ruchy.ts';
import type { SwiatAgenta, Widok } from './widok.ts';

type A<R extends Akcja['rodzaj']> = Extract<Akcja, { rodzaj: R }>;
export type Gracz = (w: Widok) => Ruch;

export function utworzWyrocznie(zrodlo: ZrodloPokoi): Gracz {
  const zrobione = new Set<string>();       // świat/pokój/id rzeczy jednorazowych (tekst, rozmowa) i porzuconych kryjówek
  const wizyty = new Map<string, number>(); // świat/pokój → numer kroku ostatniej wizyty
  let krok = 0, ostatniPokoj = '';

  return (w) => {
    krok++;
    const tu = `${w.swiat}/${w.pokoj}`;
    if (tu !== ostatniPokoj) { wizyty.set(tu, krok); ostatniPokoj = tu; }
    const m = zrodlo.pokoj(w.swiat, w.pokoj)!;
    const def = (id: string) => m.obiekty.find((o) => o.id === id) as Obiekt | undefined;
    const akcja = <R extends Akcja['rodzaj']>(id: string, r: R) => { const a = def(id)?.akcja; return a?.rodzaj === r ? (a as A<R>) : null; };

    // 1. otwarte okno: rozwiąż albo zamknij
    const o = w.okno;
    if (o) {
      if (o.rodzaj === 'zagadka' && !o.rozwiazana) return { ruch: 'odpowiedz', tekst: akcja(o.id, 'zagadka')!.odpowiedzi[0] };
      if (o.rodzaj === 'kurs' && !o.rozwiazana) return { ruch: 'ustaw_tarcze', pozycje: akcja(o.id, 'kurs')!.tarcze.map((t) => t.dobra + 1) };
      if (o.rodzaj === 'receptura' && !o.rozwiazana) return { ruch: 'warz', skladniki: akcja(o.id, 'receptura')!.kolejnosc.map((k) => k + 1) };
      return { ruch: 'zamknij' };
    }
    const otwarte = w.rzeczy.filter((r) => !r.zamknieta);
    const uzyj = (id: string): Ruch => ({ ruch: 'uzyj', cel: id });

    // 2. skarby na widoku
    const skarb = otwarte.find((r) => r.czasownik === ZABIERZ);
    if (skarb) return uzyj(skarb.id);
    // 3. pokrętła, które nie patrzą tam, gdzie trzeba
    for (const r of otwarte) {
      const a = akcja(r.id, 'pokretlo');
      if (a && r.stan !== STAN.patrzy(a.pozycje[a.dobra])) return uzyj(r.id);
    }
    // 4. kule: następna w kolejności w grupie, która jeszcze nie płonie cała
    const grupy = new Map<string, { id: string; kolejnosc: number; plonie: boolean }[]>();
    for (const r of otwarte) {
      const a = akcja(r.id, 'znicz');
      if (a) grupy.set(a.grupa, [...(grupy.get(a.grupa) ?? []), { id: r.id, kolejnosc: a.kolejnosc, plonie: r.stan === STAN.plonie }]);
    }
    for (const kule of grupy.values()) {
      if (kule.every((k) => k.plonie)) continue;
      const plonie = kule.filter((k) => k.plonie).length;
      const nast = kule.find((k) => k.kolejnosc === plonie + 1) ?? kule.find((k) => k.kolejnosc === 1);
      if (nast) return uzyj(nast.id);
    }
    // 5. zagadki, astrolabium, kociołek
    const doRozwiazania = otwarte.find((r) => ['zagadka', 'kurs', 'receptura'].includes(def(r.id)?.akcja?.rodzaj ?? '') && r.stan !== STAN.rozwiazana);
    if (doRozwiazania) return uzyj(doRozwiazania.id);
    // 6. teksty i rozmowy (raz)
    const tekst = otwarte.find((r) => ['wskazowka', 'opis', 'dialog'].includes(def(r.id)?.akcja?.rodzaj ?? '') && !zrobione.has(`${tu}/${r.id}`));
    if (tekst) { zrobione.add(`${tu}/${tekst.id}`); return uzyj(tekst.id); }
    // 7. ukryte skarby: najpierw na stronę pokoju, gdzie leży kryjówka (jak gracz po podpowiedzi), potem do rzeczy najbliżej
    for (const s of m.skarby) {
      if (!s.ukryty || zrobione.has(`${tu}/${s.id}`)) continue;
      if (!zrobione.has(`${tu}/${s.id}:strona`)) { zrobione.add(`${tu}/${s.id}:strona`); return { ruch: 'idz', kierunek: stronaPunktu(m.wymiary, s.poz[0], s.poz[2]) }; }
      zrobione.add(`${tu}/${s.id}`);
      let naj: string | null = null, d = Infinity;
      for (const r of [...w.rzeczy, ...w.otoczenie]) {
        const p = def(r.id)?.poz ?? m.skarby.find((k) => k.id === r.id)?.poz;
        if (!p) continue;
        const dd = Math.hypot(p[0] - s.poz[0], p[2] - s.poz[2]);
        if (dd < d) { d = dd; naj = r.id; }
      }
      if (naj) return { ruch: 'podejdz', cel: naj };
    }
    // 8. Brama z ukończeniem
    const brama = otwarte.find((r) => { const a = akcja(r.id, 'brama'); return a && !zrobione.has(`${tu}/${r.id}`); });
    if (brama) { zrobione.add(`${tu}/${brama.id}`); return uzyj(brama.id); }
    // 9. drzwi: nieodwiedzone pokoje, potem najdawniej odwiedzony; wyjście z symulatora (null) na końcu
    const drzwi = otwarte.map((r) => ({ r, a: akcja(r.id, 'przejscie') })).filter((x) => x.a)
      .map(({ r, a }) => {
        const cel = `${a!.swiat ?? m.swiat}/${a!.pokoj}`;
        const poza = !zrodlo.pokoj(a!.swiat ?? m.swiat, a!.pokoj);
        return { id: r.id, waga: poza ? 1e9 : wizyty.has(cel) ? wizyty.get(cel)! : -1 };
      })
      .sort((a, b) => a.waga - b.waga);
    if (drzwi.length) return uzyj(drzwi[0].id);
    return { ruch: 'zanotuj', tekst: t('Utknąłem: nie widzę nic do zrobienia.', 'I am stuck: I see nothing to do.') };
  };
}

export interface WpisBiegu { krok: number; pokoj: string; ruch: string; mysl?: string; wynik: WynikRuchu }
export interface WynikBiegu { koniec: WynikRuchu['koniec'] | 'limit' | 'utknal'; kroki: number; odmowy: number; dziennik: WpisBiegu[] }
/** Co postanowił gracz: ruch (z myślą) albo powód, czemu ruchu nie ma (model odpowiedział bez sensu). */
export type Decyzja = { ruch: Ruch; mysl?: string } | { blad: string };
export type GraczBiegu = (w: Widok, dziennik: readonly WpisBiegu[]) => Ruch | Decyzja | Promise<Ruch | Decyzja>;

/** Wyrocznia zwraca gołe ruchy, mózg decyzje — tu z obu robi się decyzja. */
export const naDecyzje = (d: Ruch | Decyzja): Decyzja => ('blad' in d ? d : typeof d.ruch === 'object' ? (d as Decyzja) : { ruch: d as Ruch });

/** 🔂 Jeden krok: widok → decyzja → ruch → wpis do dziennika (wspólny dla Node i trybu oglądania). */
export async function krokBiegu(swiat: SwiatAgenta, gracz: GraczBiegu, dziennik: WpisBiegu[], w = swiat.widok()): Promise<WpisBiegu> {
  const d = naDecyzje(await gracz(w, dziennik));
  const wpis: WpisBiegu = 'blad' in d
    ? { krok: dziennik.length + 1, pokoj: `${w.swiat}/${w.pokoj}`, ruch: '?', wynik: { ok: false, tekst: d.blad, postep: false } }
    : { krok: dziennik.length + 1, pokoj: `${w.swiat}/${w.pokoj}`, ruch: opiszRuch(d.ruch), ...(d.mysl ? { mysl: d.mysl } : {}), wynik: await swiat.wykonaj(d.ruch) };
  dziennik.push(wpis);
  return wpis;
}

/** 🔁 Pętla: stop przy końcu biegu, limicie kroków albo `bezPostepu` krokach bez odkrycia. */
export async function bieg(swiat: SwiatAgenta, gracz: GraczBiegu, o: { limit: number; bezPostepu?: number }): Promise<WynikBiegu> {
  const dziennik: WpisBiegu[] = [];
  let odmowy = 0, cisza = 0;
  for (let k = 1; k <= o.limit; k++) {
    const { wynik } = await krokBiegu(swiat, gracz, dziennik);
    if (!wynik.ok) odmowy++;
    if (wynik.koniec) return { koniec: wynik.koniec, kroki: k, odmowy, dziennik };
    cisza = wynik.postep ? 0 : cisza + 1;
    if (o.bezPostepu && cisza >= o.bezPostepu) return { koniec: 'utknal', kroki: k, odmowy, dziennik };
  }
  return { koniec: 'limit', kroki: o.limit, odmowy, dziennik };
}
