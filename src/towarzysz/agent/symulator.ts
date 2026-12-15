/**
 * 🧪 Symulator świata Towarzysza (RooM Companion Faza 2a): escape room bez three.js i bez DOM — te same manifesty,
 * te same zasady (`silnik/zasady.ts`), ta sama siatka podłogi (`silnik/dojscie.ts`). Na nim w Node chodzi Wyrocznia
 * (i w 2b agent z udawanym modelem), zanim ktokolwiek zapłaci za krok w chmurze.
 *
 * Czego tu nie ma: filmów (nic nie zmieniają w zagadkach), Ołtarza Słowa (most; Faza 2d) i Kreatora (to stół
 * człowieka). Odkrycia trzyma w pamięci — nic nie zapisuje w przeglądarce gracza.
 *
 * Ruch po pokoju: „użyj” i „podejdź” liczą trasę po siatce; po drodze gracz odsłania ukryte skarby (ODSLONA), a skarb
 * w zasięgu szeptu (SZEPT) podpowiada. Bryła spoza lekkiego katalogu (pokoje Prologu ze Składnicy) nie ma znanego obrysu:
 * symulator bierze wtedy kwadrat z wysokości i nie liczy jej jako przeszkody — trasa bywa krótsza niż w grze, nigdy
 * niemożliwa tam, gdzie gra przejdzie.
 */
import { naOdpowiedz, type Akcja, type ManifestPokoju, type Obiekt, type Skarb } from '../../silnik/manifest.ts';
import { prostokatyManifestu, zbudujSiatke, trasa, type Prostokat, type Punkt } from '../../silnik/dojscie.ts';
import { ODSLONA, SZEPT } from '../../silnik/skarby.ts';
import { SWIAT_GRACZA } from '../../silnik/generator.ts';
import type { Dialogi } from '../../silnik/dialogi.ts';
import {
  dobreHaslo, opisHasla, ocenKurs, opisKursu, ocenWywar, opisWywaru, zapalKule, opisKuli, obrocPokretlo, opisPokretla, opisZamkniecia, zawin,
} from '../../silnik/zasady.ts';
import type { Ruch, WynikRuchu, Wybor, NazwaRuchu } from './ruchy.ts';
import type { Widok, RzeczWidoku, OknoWidoku, SwiatAgenta } from './widok.ts';
import { stronaPunktu, opisStrony, punktKierunku } from './miejsca.ts';

type A<R extends Akcja['rodzaj']> = Extract<Akcja, { rodzaj: R }>;

export interface ZrodloPokoi {
  /** Pokój po walidatorze; null = drzwi prowadzą poza symulator (np. z pokoju gracza do Mini Katedry). */
  pokoj(swiat: string, pokoj: string): ManifestPokoju | null;
  dialogi?(swiat: string): Dialogi;
}

export interface Symulator extends SwiatAgenta {
  wykonaj(r: Ruch): WynikRuchu;
  /** Dla testów i Areny (NIE dla agenta): flagi i miejsce. */
  podglad(): { swiat: string; pokoj: string; flagi: string[]; poz: Punkt; przebyte: number; ukonczone: string[]; odwiedzone: string[] };
}

/** `ozdoba` = rzecz bez akcji z nazwą (beczka, regał): da się do niej podejść — kryjówki skarbów mówią „przy: Beczka piwa”. */
interface Rzecz { id: string; nazwa: string; def: Obiekt | Skarb; skarb: boolean; ozdoba: boolean; prost: Prostokat }

const CZASOWNIK: Record<Akcja['rodzaj'], string> = {
  dialog: 'Porozmawiaj', opis: 'Obejrzyj', wskazowka: 'Przeczytaj', zagadka: 'Rozwiąż', pokretlo: 'Obróć', kurs: 'Wyznacz kurs',
  receptura: 'Warz', znicz: 'Zapal', brama: 'Wejdź', stworz_ze_slowa: 'Wypowiedz słowo', kreator: 'Stwórz pokój', przejscie: 'Przejdź',
};

export function utworzSymulator(zrodlo: ZrodloPokoi, swiat: string, pokoj: string): Symulator {
  // ── stan biegu (przeżywa przejścia) ──
  const flagiSwiatow = new Map<string, Set<string>>();
  const zebrane = new Map<string, Set<string>>();          // klucz świata → id skarbów (id z prefiksem pokoju)
  const pokretla = new Map<string, number>();              // klucz świata/pokój/id → położenie
  const przeczytane: { id: string; tekst: string }[] = [];
  const notatki: string[] = [];
  const ukonczone = new Set<string>();
  const odwiedzone: string[] = [];
  let przebyte = 0;

  // ── stan pokoju (od nowa przy każdym wejściu, jak przeładowanie strony w grze) ──
  let m!: ManifestPokoju;
  let klucz = '';
  let poz: Punkt = { x: 0, z: 0 };
  let rzeczy = new Map<string, Rzecz>();
  let odsloniete = new Set<string>();
  let znicze = new Map<string, number>();
  let tarcze = new Map<string, number[]>();
  let okno: OknoWidoku | null = null;
  let probyZagadki = new Map<string, number>();
  let wezel: string | null = null;

  const flagi = () => { let f = flagiSwiatow.get(klucz); if (!f) flagiSwiatow.set(klucz, (f = new Set())); return f; };
  const ma = (f?: string) => !!f && flagi().has(f);
  const spelnia = (w?: string[]) => (w ?? []).every((f) => flagi().has(f));
  const daj = (f?: string) => { if (!f || flagi().has(f)) return false; flagi().add(f); return true; };
  const zabierz = (f?: string) => { if (f) flagi().delete(f); };
  const zebraneTu = () => { let z = zebrane.get(klucz); if (!z) zebrane.set(klucz, (z = new Set())); return z; };
  const widoczna = (r: Rzecz) => {
    if (r.skarb) return !zebraneTu().has(`${m.id}/${r.id}`) && (!(r.def as Skarb).ukryty || odsloniete.has(r.id));
    const o = r.def as Obiekt;
    return !(o.znikaPo && ma(o.znikaPo));
  };
  const przeczytaj = (id: string, tekst: string) => {
    if (!tekst) return;
    const i = przeczytane.findIndex((p) => p.id === `${m.id}/${id}`);
    if (i >= 0) przeczytane.splice(i, 1);
    przeczytane.push({ id: `${m.id}/${id}`, tekst });
  };

  function wejdz(swiatCelu: string, pokojCelu: string): boolean {
    const nowy = zrodlo.pokoj(swiatCelu, pokojCelu);
    if (!nowy) return false;
    m = nowy;
    klucz = m.swiat === SWIAT_GRACZA ? `${SWIAT_GRACZA}.${m.id}` : m.swiat;
    poz = { x: m.start.x, z: m.start.z };
    okno = null; wezel = null;
    odsloniete = new Set(); tarcze = new Map(); probyZagadki = new Map();
    const { prostokaty } = prostokatyManifestu(m);
    rzeczy = new Map();
    for (const e of [...m.obiekty, ...m.skarby] as (Obiekt | Skarb)[]) {
      const skarb = !('akcja' in e);
      const ozdoba = !skarb && !(e as Obiekt).akcja;
      if (ozdoba && !e.nazwa) continue;
      const bok = Math.max(0.6, e.wysokosc * 0.6) / 2;
      const prost = prostokaty.get(e.id) ?? { x0: e.poz[0] - bok, x1: e.poz[0] + bok, z0: e.poz[2] - bok, z1: e.poz[2] + bok };
      rzeczy.set(e.id, { id: e.id, nazwa: e.nazwa || e.id, def: e, skarb, ozdoba, prost });
    }
    // pokrętła: położenie z poprzedniej wizyty, flaga zgodna z położeniem (jak pokretla.ts)
    for (const o of m.obiekty) {
      if (o.akcja?.rodzaj !== 'pokretlo') continue;
      const p = pokretla.get(`${klucz}/${m.id}/${o.id}`) ?? o.akcja.start;
      pokretla.set(`${klucz}/${m.id}/${o.id}`, p);
      if (p === o.akcja.dobra) daj(o.akcja.daje); else zabierz(o.akcja.daje);
    }
    // kule: grupa płonie cała, gdy świat ma jej flagę (jak znicze.ts)
    znicze = new Map();
    const grupy = new Map<string, { n: number; daje?: string }>();
    for (const o of m.obiekty) if (o.akcja?.rodzaj === 'znicz') { const g = grupy.get(o.akcja.grupa) ?? { n: 0 }; g.n++; if (o.akcja.daje) g.daje = o.akcja.daje; grupy.set(o.akcja.grupa, g); }
    for (const [k, g] of grupy) znicze.set(k, g.daje && ma(g.daje) ? g.n : 0);
    if (!odwiedzone.includes(`${m.swiat}/${m.id}`)) odwiedzone.push(`${m.swiat}/${m.id}`);
    odslon([poz]);
    return true;
  }

  function odslon(punkty: Punkt[]) {
    for (const s of m.skarby) {
      if (!s.ukryty || odsloniete.has(s.id)) continue;
      if (punkty.some((p) => Math.hypot(s.poz[0] - p.x, s.poz[2] - p.z) <= ODSLONA)) odsloniete.add(s.id);
    }
  }

  /** Idź tam, skąd sięgasz rzeczy (albo jak najbliżej punktu); po drodze odsłaniaj skarby (próbki co 0,3 m). */
  function idzDo(r: Pick<Rzecz, 'nazwa'> & { prost: Prostokat | Punkt }): string | null {
    const przeszkody = prostokatyManifestu({ ...m, obiekty: m.obiekty.filter((o) => !(o.znikaPo && ma(o.znikaPo))), skarby: [] }).przeszkody;
    const t = trasa(zbudujSiatke(m.wymiary, przeszkody), poz, r.prost);
    if (!t) return `Nie dojdziesz do „${r.nazwa}” — coś zastawia drogę.`;
    const probki: Punkt[] = [];
    let z = poz;
    for (const p of t) {
      const d = Math.hypot(p.x - z.x, p.z - z.z), n = Math.max(1, Math.ceil(d / 0.3));
      for (let i = 1; i <= n; i++) probki.push({ x: z.x + ((p.x - z.x) * i) / n, z: z.z + ((p.z - z.z) * i) / n });
      przebyte += d; z = p;
    }
    poz = z;
    odslon(probki);
    return null;
  }

  const szept = (): string | null => {
    let d = SZEPT, s: string | null = null;
    for (const k of m.skarby) {
      if (!k.ukryty || odsloniete.has(k.id) || zebraneTu().has(`${m.id}/${k.id}`) || !k.podpowiedz) continue;
      const o = Math.hypot(k.poz[0] - poz.x, k.poz[2] - poz.z);
      if (o <= d) { d = o; s = k.podpowiedz; }
    }
    return s;
  };

  const stanRzeczy = (r: Rzecz): string | undefined => {
    const a = (r.def as Obiekt).akcja;
    if (!a) return undefined;
    if ((a.rodzaj === 'zagadka' || a.rodzaj === 'kurs' || a.rodzaj === 'receptura') && a.daje && ma(a.daje)) return 'rozwiązana';
    if (a.rodzaj === 'pokretlo') return `patrzy: ${a.pozycje[pokretla.get(`${klucz}/${m.id}/${r.id}`) ?? a.start]}`;
    if (a.rodzaj === 'znicz') return (znicze.get(a.grupa) ?? 0) >= a.kolejnosc ? 'płonie' : 'zgaszona';
    if ((a.rodzaj === 'wskazowka' || a.rodzaj === 'opis') && przeczytane.some((p) => p.id === `${m.id}/${r.id}`)) return 'przeczytana';
    return undefined;
  };

  function widok(): Widok {
    const lista: RzeczWidoku[] = [], otoczenie: Widok['otoczenie'] = [];
    for (const r of rzeczy.values()) {
      if (!widoczna(r)) continue;
      if (r.ozdoba) { otoczenie.push({ id: r.id, nazwa: r.nazwa, gdzie: opisStrony(stronaPunktu(m.wymiary, r.def.poz[0], r.def.poz[2])) }); continue; }
      const a = (r.def as Obiekt).akcja;
      const w: RzeczWidoku = { id: r.id, nazwa: r.nazwa, czasownik: r.skarb ? 'Zabierz' : CZASOWNIK[a!.rodzaj], gdzie: opisStrony(stronaPunktu(m.wymiary, r.def.poz[0], r.def.poz[2])) };
      if (a && !spelnia(a.wymaga)) w.zamknieta = true;
      const s = stanRzeczy(r);
      if (s) w.stan = s;
      lista.push(w);
    }
    const ruchy: NazwaRuchu[] = ['uzyj', 'podejdz', 'idz'];
    if (okno?.rodzaj === 'zagadka' && !okno.rozwiazana) ruchy.push('odpowiedz', ...(okno.maPodpowiedz && !okno.podpowiedz ? ['podpowiedz' as const] : []));
    if (okno?.rodzaj === 'kurs' && !okno.rozwiazana) ruchy.push('ustaw_tarcze');
    if (okno?.rodzaj === 'receptura' && !okno.rozwiazana) ruchy.push('warz');
    if ((okno?.rodzaj === 'dialog' && okno.opcje.length) || okno?.rodzaj === 'brama') ruchy.push('wybierz');
    ruchy.push('zanotuj');
    if (okno) ruchy.push('zamknij');
    return {
      swiat: m.swiat, pokoj: m.id, nazwa: m.nazwa, rzeczy: lista, otoczenie, okno: okno ? { ...okno } : null, szept: szept(),
      przeczytane: przeczytane.map((p) => ({ ...p })), notatki: [...notatki], odkrycia: flagi().size, ruchy, gdzie: opisStrony(stronaPunktu(m.wymiary, poz.x, poz.z)),
    };
  }

  const odmowa = (tekst: string): WynikRuchu => ({ ok: false, tekst, postep: false });

  /** Numer od 1 albo nazwa → indeks; null = nie ma takiej. */
  const wybor = (w: Wybor, nazwy: string[]): number | null => {
    if (typeof w === 'number') return w >= 1 && w <= nazwy.length ? w - 1 : null;
    const i = nazwy.findIndex((n) => naOdpowiedz(n) === naOdpowiedz(w));
    return i >= 0 ? i : null;
  };

  function dzialaj(r: Rzecz): WynikRuchu {
    if (r.skarb) {
      zebraneTu().add(`${m.id}/${r.id}`);
      daj((r.def as Skarb).daje);
      return { ok: true, tekst: `💎 Zebrano: ${r.nazwa}`, postep: true };
    }
    const a = (r.def as Obiekt).akcja!;
    if (!spelnia(a.wymaga)) return { ok: true, tekst: opisZamkniecia(a), postep: false };
    switch (a.rodzaj) {
      case 'dialog': {
        const d = zrodlo.dialogi?.(m.swiat)?.[a.dialog];
        const nowa = daj(a.daje);
        if (!d) return { ok: true, tekst: `💬 ${r.nazwa} milczy.`, postep: nowa };
        wezel = d.start;
        const w = d.wezly[d.start];
        okno = { rodzaj: 'dialog', id: r.id, kto: d.kto, tekst: w?.tekst ?? '', opcje: (w?.opcje ?? []).map((o) => o.tekst) };
        przeczytaj(r.id, `${d.kto}: ${w?.tekst ?? ''}`);
        return { ok: true, tekst: `💬 Rozmowa: ${d.kto}`, postep: nowa };
      }
      case 'opis': { przeczytaj(r.id, a.tekst); return { ok: true, tekst: a.tekst, postep: daj(a.daje) }; }
      case 'wskazowka': {
        przeczytaj(r.id, [a.tytul, a.tekst].filter(Boolean).join(': '));
        okno = { rodzaj: 'wskazowka', id: r.id, tytul: a.tytul, tekst: a.tekst, obraz: !!a.obraz };
        return { ok: true, tekst: `📜 ${a.tytul || r.nazwa}`, postep: daj(a.daje) };
      }
      case 'zagadka': {
        const rozwiazana = !!a.daje && ma(a.daje);
        okno = { rodzaj: 'zagadka', id: r.id, pytanie: a.pytanie, rozwiazana, wynik: rozwiazana ? opisHasla(true, a, 0) : '', podpowiedz: null, maPodpowiedz: !!a.podpowiedz };
        return { ok: true, tekst: '🧩 Zagadka', postep: false };
      }
      case 'kurs': {
        const rozwiazana = !!a.daje && ma(a.daje);
        const ust = rozwiazana ? a.tarcze.map((t) => t.dobra) : tarcze.get(r.id) ?? a.tarcze.map(() => 0);
        tarcze.set(r.id, ust);
        okno = { rodzaj: 'kurs', id: r.id, tarcze: a.tarcze.map((t, i) => ({ nazwa: t.nazwa, pozycje: [...t.pozycje], ustawienie: ust[i] })), rozwiazana, wynik: rozwiazana ? opisKursu({ dobrze: true, trafione: a.tarcze.length }, a) : '' };
        return { ok: true, tekst: '🧭 Astrolabium', postep: false };
      }
      case 'receptura': {
        const rozwiazana = !!a.daje && ma(a.daje);
        okno = { rodzaj: 'receptura', id: r.id, skladniki: [...a.skladniki], ile: a.kolejnosc.length, rozwiazana, wynik: rozwiazana ? opisWywaru({ dobrze: true, trafione: a.kolejnosc.length, zaMalo: false }, a) : '' };
        return { ok: true, tekst: '⚗️ Kociołek', postep: false };
      }
      case 'znicz': {
        const n = m.obiekty.filter((o) => o.akcja?.rodzaj === 'znicz' && o.akcja.grupa === a.grupa).length;
        const w = zapalKule(znicze.get(a.grupa) ?? 0, n, a.kolejnosc);
        znicze.set(a.grupa, w.zapalone);
        let nowa = false;
        if (w.wynik === 'gotowe') {
          const daje = m.obiekty.map((o) => o.akcja).find((x): x is A<'znicz'> => x?.rodzaj === 'znicz' && x.grupa === a.grupa && !!x.daje)?.daje;
          nowa = daj(daje);
        }
        return { ok: true, tekst: opisKuli(w.wynik, a, r.nazwa === r.id ? '' : r.nazwa), postep: nowa };
      }
      case 'pokretlo': {
        const k = `${klucz}/${m.id}/${r.id}`;
        const p = obrocPokretlo(pokretla.get(k) ?? a.start, a);
        pokretla.set(k, p);
        let nowa = false;
        if (p === a.dobra) nowa = daj(a.daje); else zabierz(a.daje);
        return { ok: true, tekst: opisPokretla(p, a, r.nazwa), postep: nowa };
      }
      case 'brama': {
        const nowe = !!a.ukonczenie && !ukonczone.has(a.ukonczenie);
        if (a.ukonczenie) ukonczone.add(a.ukonczenie);
        okno = { rodzaj: 'brama', id: r.id, tytul: a.tytul || 'Brama Wymiarów', cele: a.cele.map((c) => c.nazwa), wynik: '' };
        return { ok: true, tekst: `🌀 ${a.tytul || 'Brama Wymiarów'}${nowe ? ' · 🛂 Paszport: wpisano ukończenie.' : ''}`, postep: nowe, ...(nowe ? { koniec: 'ukonczenie' as const } : {}) };
      }
      case 'stworz_ze_slowa': return { ok: true, tekst: '✨ Ołtarz Słowa nasłuchuje, ale Towarzysz nie zna jeszcze Imienia.', postep: false };
      case 'kreator': return { ok: true, tekst: '🎲 Stół Kreatora czeka na człowieka.', postep: false };
      case 'przejscie': return przejdz(a.swiat ?? m.swiat, a.pokoj);
    }
  }

  function przejdz(swiatCelu: string, pokojCelu: string): WynikRuchu {
    const byl = odwiedzone.length;
    if (!wejdz(swiatCelu, pokojCelu)) return { ok: true, tekst: `🚪 Wychodzisz do „${pokojCelu}”.`, postep: true, koniec: 'wyjscie' };
    return { ok: true, tekst: `🚪 Wchodzisz: ${m.nazwa}`, postep: odwiedzone.length > byl };
  }

  function wykonaj(r: Ruch): WynikRuchu {
    switch (r.ruch) {
      case 'zanotuj':
        notatki.push(r.tekst);
        if (notatki.length > 20) notatki.shift();
        return { ok: true, tekst: '📝 Zanotowane.', postep: false };
      case 'zamknij':
        if (!okno) return odmowa('Nic nie jest otwarte.');
        okno = null; wezel = null;
        return { ok: true, tekst: 'Zamknięte.', postep: false };
      case 'idz': {
        okno = null; wezel = null;
        const blad = idzDo({ nazwa: opisStrony(r.kierunek), prost: punktKierunku(m.wymiary, r.kierunek) });
        if (blad) return odmowa(blad);
        const s = szept();
        return { ok: true, tekst: `Stoisz ${opisStrony(stronaPunktu(m.wymiary, poz.x, poz.z))}.${s ? ` Coś szepcze: „${s}”` : ''}`, postep: false };
      }
      case 'uzyj': case 'podejdz': {
        const rz = rzeczy.get(r.cel);
        if (!rz || !widoczna(rz)) return odmowa(`Nie widzisz tu „${r.cel}”. Użyj id z listy WIDZISZ albo OTOCZENIE.`);
        if (rz.ozdoba && r.ruch === 'uzyj') return odmowa(`„${rz.nazwa}”: nic tu do zrobienia. Możesz tylko podejść i się rozejrzeć.`);
        okno = null; wezel = null;   // jak Esc, zanim gracz kliknie coś innego
        const blad = idzDo(rz);
        if (blad) return odmowa(blad);
        if (r.ruch === 'podejdz') {
          const s = szept();
          return { ok: true, tekst: `Stoisz przy „${rz.nazwa}”.${s ? ` Coś szepcze: „${s}”` : ''}`, postep: false };
        }
        return dzialaj(rz);
      }
      case 'odpowiedz': {
        if (okno?.rodzaj !== 'zagadka' || okno.rozwiazana) return odmowa('Nie ma otwartej zagadki.');
        const a = (rzeczy.get(okno.id)!.def as Obiekt).akcja as A<'zagadka'>;
        const dobrze = dobreHaslo(a, r.tekst);
        const proby = dobrze ? 0 : (probyZagadki.get(okno.id) ?? 0) + 1;
        probyZagadki.set(okno.id, proby);
        const nowa = dobrze && daj(a.daje);
        okno = { ...okno, rozwiazana: dobrze, wynik: opisHasla(dobrze, a, proby) };
        return { ok: true, tekst: okno.wynik, postep: nowa };
      }
      case 'podpowiedz': {
        if (okno?.rodzaj !== 'zagadka' || !okno.maPodpowiedz) return odmowa('Tu nie ma podpowiedzi.');
        const a = (rzeczy.get(okno.id)!.def as Obiekt).akcja as A<'zagadka'>;
        okno = { ...okno, podpowiedz: a.podpowiedz };
        return { ok: true, tekst: `💡 ${a.podpowiedz}`, postep: false };
      }
      case 'ustaw_tarcze': {
        if (okno?.rodzaj !== 'kurs' || okno.rozwiazana) return odmowa('Nie ma otwartego astrolabium.');
        const a = (rzeczy.get(okno.id)!.def as Obiekt).akcja as A<'kurs'>;
        if (r.pozycje.length !== a.tarcze.length) return odmowa(`Astrolabium ma ${a.tarcze.length} tarcz${a.tarcze.length === 1 ? 'ę' : 'e'}: podaj po jednej pozycji na każdą.`);
        const ust: number[] = [];
        for (let i = 0; i < a.tarcze.length; i++) {
          const k = wybor(r.pozycje[i], a.tarcze[i].pozycje);
          if (k === null) return odmowa(`Tarcza ${i + 1} „${a.tarcze[i].nazwa}” nie ma pozycji ${JSON.stringify(r.pozycje[i])}.`);
          ust.push(zawin(k, a.tarcze[i].pozycje.length));
        }
        tarcze.set(okno.id, ust);
        const o = ocenKurs(a, ust);
        const nowa = o.dobrze && daj(a.daje);
        okno = { ...okno, tarcze: okno.tarcze.map((t, i) => ({ ...t, ustawienie: ust[i] })), rozwiazana: o.dobrze, wynik: opisKursu(o, a) };
        return { ok: true, tekst: okno.wynik, postep: nowa };
      }
      case 'warz': {
        if (okno?.rodzaj !== 'receptura' || okno.rozwiazana) return odmowa('Nie ma otwartego kociołka.');
        const a = (rzeczy.get(okno.id)!.def as Obiekt).akcja as A<'receptura'>;
        const wkociole: number[] = [];
        for (const s of r.skladniki.slice(0, a.kolejnosc.length)) {
          const k = wybor(s, a.skladniki);
          if (k === null) return odmowa(`Na półce nie ma składnika ${JSON.stringify(s)}.`);
          wkociole.push(k);
        }
        const o = ocenWywar(a, wkociole);
        const nowa = o.dobrze && daj(a.daje);
        okno = { ...okno, rozwiazana: o.dobrze, wynik: opisWywaru(o, a) };
        return { ok: true, tekst: okno.wynik, postep: nowa };
      }
      case 'wybierz': {
        if (okno?.rodzaj === 'dialog') {
          const d = zrodlo.dialogi?.(m.swiat)?.[((rzeczy.get(okno.id)!.def as Obiekt).akcja as A<'dialog'>).dialog];
          const op = d && wezel ? d.wezly[wezel]?.opcje?.[r.n - 1] : undefined;
          if (!d || !op) return odmowa(`Nie ma opcji ${r.n}.`);
          if (!op.dalej || !d.wezly[op.dalej]) { okno = null; wezel = null; return { ok: true, tekst: `💬 „${op.tekst}” — koniec rozmowy.`, postep: false }; }
          wezel = op.dalej;
          const w = d.wezly[wezel];
          okno = { ...okno, tekst: w.tekst, opcje: (w.opcje ?? []).map((o) => o.tekst) };
          przeczytaj(okno.id, `${d.kto}: ${w.tekst}`);
          return { ok: true, tekst: `💬 ${d.kto}: ${w.tekst}`, postep: false };
        }
        if (okno?.rodzaj === 'brama') {
          const a = (rzeczy.get(okno.id)!.def as Obiekt).akcja as A<'brama'>;
          const c = a.cele[r.n - 1];
          if (!c) return odmowa(`Brama nie ma celu ${r.n}.`);
          if ('zalazek' in c) { okno = { ...okno, wynik: c.zalazek }; return { ok: true, tekst: c.zalazek, postep: false }; }
          if ('apka' in c) return odmowa('Brama prowadzi Towarzysza tylko do pokoi, nie do innych apek.');
          return przejdz(c.swiat ?? m.swiat, c.pokoj);
        }
        return odmowa('Nie ma czego wybierać: otwórz rozmowę albo Bramę.');
      }
    }
  }

  if (!wejdz(swiat, pokoj)) throw new Error(`symulator: nie ma pokoju ${swiat}/${pokoj}`);
  return {
    widok, wykonaj,
    podglad: () => ({ swiat: m.swiat, pokoj: m.id, flagi: [...flagi()], poz: { ...poz }, przebyte: Math.round(przebyte * 10) / 10, ukonczone: [...ukonczone], odwiedzone: [...odwiedzone] }),
  };
}
