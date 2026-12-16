/**
 * 🎮 Świat Towarzysza W GRZE (RooM Companion Faza 2c): ten sam kontrakt co symulator (`widok` + `wykonaj`), ale nad
 * prawdziwą sceną — agent klika to samo, co gracz: podejście trasą, akcja przez `dzialaj`, karta, okno rozmowy.
 * Ruch czeka, aż postać dojdzie i gra pokaże wynik (komunikat, karta, scena filmowa).
 *
 * Czego agent nie dotyka: Ołtarza Słowa i Stołu Kreatora (odmowa bez wołania mostu), apek za Bramą (odmowa).
 * Przejście drzwiami przeładowuje stronę — dlatego tryb oglądania zapisuje bieg PRZED wykonaniem ruchu.
 */
import { EN, t } from '../../jezyk.ts';
import type { Akcja, ManifestPokoju, Obiekt } from '../../silnik/manifest.ts';
import type { ElementPokoju } from '../../silnik/pokoj.ts';
import type { Karta } from '../../silnik/karta.ts';
import type { OknoDialogu } from '../../silnik/dialogi.ts';
import type { Prostokat, Punkt } from '../../silnik/dojscie.ts';
import { interaktywny } from '../../silnik/interakcja.ts';
import { opisHasla, opisKursu, ocenWywar, opisWywaru, zawin } from '../../silnik/zasady.ts';
import { indeksWyboru, rozpoznajCel, type Ruch, type WynikRuchu } from './ruchy.ts';
import { CZASOWNIK, ZABIERZ, stanRzeczy, ruchyDla, type OknoWidoku, type RzeczWidoku, type SwiatAgenta, type Widok } from './widok.ts';
import { opisStrony, punktKierunku, stronaPunktu } from './miejsca.ts';

type A<R extends Akcja['rodzaj']> = Extract<Akcja, { rodzaj: R }>;

/** Pamięć biegu, którą tryb oglądania przenosi przez przeładowania (sessionStorage). */
export interface PamiecBiegu { przeczytane: { id: string; tekst: string }[]; notatki: string[]; ukonczone: string[] }

export interface ZaleznosciGry {
  m: ManifestPokoju;
  elementy: Map<string, ElementPokoju>;
  zebrane: Set<string>;
  flagi: { ma(f: string): boolean; spelnia(w?: string[]): boolean; lista(): string[] };
  polozenie(id: string): number;
  zniczeStan(): Record<string, number>;
  karta: Karta;
  okno: OknoDialogu;
  filmOtwarty(): string | null;
  pozycja(): Punkt;
  szept(): string | null;
  /** Ostatni komunikat z numerem (numer rośnie przy każdym nowym). */
  komunikat(): { nr: number; tekst: string };
  /** Trasa do prostokąta albo punktu (bez akcji); false = nie dojdzie. */
  prowadz(cel: Prostokat | Punkt): boolean;
  /** Podejście i akcja — ta sama droga co klik na rzecz. */
  uzyj(el: ElementPokoju): void;
  /** Ile razy ruszyła akcja (rośnie w `dzialaj`). */
  dzialania(): number;
  wRuchu(): boolean;
  /** Kliknięta rzecz czeka na zasięg (gra zadziała w następnej klatce). */
  czeka(): boolean;
  /** Stój: porzuć trasę i czekającą rzecz (utknięcie — żeby nic nie zadziałało później samo). */
  stoj(): void;
}

const czekaj = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function dopoki(warunek: () => boolean, maks: number) {
  const t = performance.now();
  while (warunek() && performance.now() - t < maks) await czekaj(60);
}
/**
 * Czekaj, aż postać dojdzie: utknięcie = brak ruchu przez 4 s (nie zegar — w tle przeglądarka gra kilka klatek na sekundę
 * i postać idzie w zwolnionym tempie). Twardy limit 90 s. true = wciąż w drodze (utknęła).
 */
async function wDrodze(d: { wRuchu(): boolean; pozycja(): Punkt }, trwa: () => boolean): Promise<boolean> {
  const t0 = performance.now();
  let p = d.pozycja(), ruszyl = performance.now();
  while (trwa() && performance.now() - t0 < 90_000) {
    await czekaj(100);
    const q = d.pozycja();
    if (Math.hypot(q.x - p.x, q.z - p.z) > 0.03) { p = q; ruszyl = performance.now(); }
    else if (performance.now() - ruszyl > 4000) return true;
  }
  return trwa();
}
const prostokatEl = (el: ElementPokoju): Prostokat => ({ x0: el.aabb.min.x, x1: el.aabb.max.x, z0: el.aabb.min.z, z1: el.aabb.max.z });

export function utworzSwiatGry(d: ZaleznosciGry, pamiec: PamiecBiegu): SwiatAgenta {
  const { m } = d;
  const tarcze = new Map<string, number[]>();
  const wyniki = new Map<string, string>();
  const proby = new Map<string, number>();
  const podpowiedzi = new Set<string>();
  const akcja = (el: ElementPokoju) => (el.rodzaj === 'obiekt' ? (el.def as Obiekt).akcja : null);
  const ozdoba = (el: ElementPokoju) => el.rodzaj === 'obiekt' && !akcja(el) && !!el.def.nazwa && el.grupa.visible;
  const gdzie = (p: { poz: number[] }) => opisStrony(stronaPunktu(m.wymiary, p.poz[0], p.poz[2]));
  const przeczytaj = (id: string, tekst: string) => {
    if (!tekst) return;
    const k = `${m.id}/${id}`;
    const i = pamiec.przeczytane.findIndex((p) => p.id === k);
    if (i >= 0) pamiec.przeczytane.splice(i, 1);
    pamiec.przeczytane.push({ id: k, tekst });
    if (pamiec.przeczytane.length > 40) pamiec.przeczytane.shift();
  };

  function okno(): OknoWidoku | null {
    const r = d.okno.stan();
    if (r) return { rodzaj: 'dialog', id: d.okno.otwarty()!, kto: r.kto, tekst: r.tekst, opcje: r.opcje };
    const id = d.karta.otwarta();
    const el = id ? d.elementy.get(id) : undefined;
    const a = el ? akcja(el) : null;
    if (!id || !a) return null;
    const rozw = !!a.daje && d.flagi.ma(a.daje);
    switch (a.rodzaj) {
      case 'wskazowka': return { rodzaj: 'wskazowka', id, tytul: a.tytul, tekst: a.tekst, obraz: !!a.obraz };
      case 'zagadka': return { rodzaj: 'zagadka', id, pytanie: a.pytanie, rozwiazana: rozw, wynik: rozw ? opisHasla(true, a, 0) : wyniki.get(id) ?? '', podpowiedz: podpowiedzi.has(id) ? a.podpowiedz : null, maPodpowiedz: !!a.podpowiedz };
      case 'kurs': {
        const ust = rozw ? a.tarcze.map((t) => t.dobra) : tarcze.get(id) ?? a.tarcze.map(() => 0);
        return { rodzaj: 'kurs', id, tarcze: a.tarcze.map((t, i) => ({ nazwa: t.nazwa, pozycje: [...t.pozycje], ustawienie: ust[i] })), rozwiazana: rozw, wynik: rozw ? opisKursu({ dobrze: true, trafione: a.tarcze.length }, a) : wyniki.get(id) ?? '' };
      }
      case 'receptura': return { rodzaj: 'receptura', id, skladniki: [...a.skladniki], ile: a.kolejnosc.length, rozwiazana: rozw, wynik: rozw ? opisWywaru({ dobrze: true, trafione: a.kolejnosc.length, zaMalo: false }, a) : wyniki.get(id) ?? '' };
      case 'brama': return { rodzaj: 'brama', id, tytul: a.tytul || t('Brama Wymiarów', 'Gate of Dimensions'), cele: a.cele.map((c) => c.nazwa), wynik: wyniki.get(id) ?? '' };
      default: return null;
    }
  }

  function widok(): Widok {
    const rzeczy: RzeczWidoku[] = [], otoczenie: Widok['otoczenie'] = [];
    const znicze = d.zniczeStan();
    for (const el of d.elementy.values()) {
      if (ozdoba(el)) { otoczenie.push({ id: el.id, nazwa: el.def.nazwa, gdzie: gdzie(el.def) }); continue; }
      if (!interaktywny(el, d.zebrane)) continue;
      const a = akcja(el);
      const r: RzeczWidoku = { id: el.id, nazwa: el.def.nazwa || el.id, czasownik: a ? CZASOWNIK[a.rodzaj] : ZABIERZ, gdzie: gdzie(el.def) };
      if (a && !d.flagi.spelnia(a.wymaga)) r.zamknieta = true;
      const s = a ? stanRzeczy(a, {
        ma: (f) => d.flagi.ma(f), przeczytana: pamiec.przeczytane.some((p) => p.id === `${m.id}/${el.id}`),
        polozenie: () => d.polozenie(el.id), plonie: () => (a.rodzaj === 'znicz' ? znicze[a.grupa] ?? 0 : 0),
      }) : undefined;
      if (s) r.stan = s;
      rzeczy.push(r);
    }
    const o = okno();
    const p = d.pozycja();
    return {
      swiat: m.swiat, pokoj: m.id, nazwa: m.nazwa, rzeczy, otoczenie, okno: o, szept: d.szept(),
      przeczytane: pamiec.przeczytane.map((x) => ({ ...x })), notatki: [...pamiec.notatki], odkrycia: d.flagi.lista().length,
      ruchy: ruchyDla(o), gdzie: opisStrony(stronaPunktu(m.wymiary, p.x, p.z)),
    };
  }

  const odmowa = (tekst: string): WynikRuchu => ({ ok: false, tekst, postep: false });
  const zamknijOkna = () => { if (d.karta.otwarta()) d.karta.zamknij(); if (d.okno.otwarty()) d.okno.zamknij(); };
  const postepOd = () => { const f = d.flagi.lista().length, z = d.zebrane.size; return () => d.flagi.lista().length > f || d.zebrane.size > z; };

  async function idz(cel: Prostokat | Punkt, nazwa: string): Promise<string | null> {
    if (!d.prowadz(cel)) return t(`Nie dojdziesz do „${nazwa}” — coś zastawia drogę.`, `You cannot reach “${nazwa}” — something blocks the way.`);
    if (await wDrodze(d, () => d.wRuchu())) { d.stoj(); return t(`Utknąłeś w drodze do „${nazwa}” — coś zastawia drogę. Spróbuj z innej strony.`, `You got stuck on the way to “${nazwa}” — something blocks the way. Try from another side.`); }
    return null;
  }

  async function uzyj(el: ElementPokoju): Promise<WynikRuchu> {
    const a = akcja(el);
    if (a?.rodzaj === 'stworz_ze_slowa' || a?.rodzaj === 'kreator' || a?.rodzaj === 'sklep_pokojow') {
      const blad = await idz(prostokatEl(el), el.def.nazwa);
      if (blad) return odmowa(blad);
      if (a.rodzaj === 'sklep_pokojow') return { ok: true, tekst: t('🛒 Mini-Sklep Pokojów: zakupy GRV robi człowiek.', '🛒 Room Mini-Shop: GRV purchases are for a human.'), postep: false };
      return { ok: true, tekst: a.rodzaj === 'kreator' ? t('🎲 Stół Kreatora czeka na człowieka.', '🎲 The Creator’s table waits for a human.') : t('✨ Ołtarz Słowa nasłuchuje, ale Towarzysz nie zna jeszcze Imienia.', '✨ The Altar of the Word listens, but the Companion does not know the Name yet.'), postep: false };
    }
    const byl = d.dzialania(), kom = d.komunikat().nr, postep = postepOd();
    const nowaBrama = a?.rodzaj === 'brama' && !!a.ukonczenie && !pamiec.ukonczone.includes(a.ukonczenie) && d.flagi.spelnia(a.wymaga);
    d.uzyj(el);
    await wDrodze(d, () => d.dzialania() === byl && (d.wRuchu() || d.czeka()));
    if (d.dzialania() === byl) { d.stoj(); return odmowa(t(`Nie dojdziesz do „${el.def.nazwa || el.id}” — coś zastawia drogę.`, `You cannot reach “${el.def.nazwa || el.id}” — something blocks the way.`)); }
    await czekaj(150);
    // scena przed akcją (Ołtarz, Portal): czekaj, aż się skończy i ruszy akcja
    await dopoki(() => !!d.filmOtwarty(), 20_000);
    await czekaj(120);
    if (el.rodzaj === 'skarb') return { ok: true, tekst: `💎 Zebrano: ${el.def.nazwa}`, postep: postep() };
    const r = d.okno.stan();
    if (r) { przeczytaj(el.id, `${r.kto}: ${r.tekst}`); return { ok: true, tekst: `💬 ${r.kto}: ${r.tekst}`, postep: postep() }; }
    if (a?.rodzaj === 'wskazowka') przeczytaj(el.id, [a.tytul, a.tekst].filter(Boolean).join(': '));
    if (nowaBrama) { pamiec.ukonczone.push(a!.ukonczenie!); return { ok: true, tekst: t('🌀 Brama Wymiarów · 🛂 ukończenie biegu.', '🌀 Gate of Dimensions · 🛂 run completed.'), postep: true, koniec: 'ukonczenie' }; }
    const k = d.komunikat();
    if (a?.rodzaj === 'opis' && k.nr !== kom) przeczytaj(el.id, k.tekst);
    const o = okno();
    const tekst = k.nr !== kom ? k.tekst : o ? (EN ? { wskazowka: '📜 Clue', zagadka: '🧩 Puzzle', kurs: '🧭 Astrolabe', receptura: '⚗️ Cauldron', brama: '🌀 Gate', dialog: '💬 Conversation' } as const : { wskazowka: '📜 Wskazówka', zagadka: '🧩 Zagadka', kurs: '🧭 Astrolabium', receptura: '⚗️ Kociołek', brama: '🌀 Brama', dialog: '💬 Rozmowa' } as const)[o.rodzaj] : t('Nic się nie dzieje.', 'Nothing happens.');
    return { ok: true, tekst, postep: postep() };
  }

  async function wykonaj(r: Ruch): Promise<WynikRuchu> {
    switch (r.ruch) {
      case 'zanotuj':
        pamiec.notatki.push(r.tekst);
        if (pamiec.notatki.length > 20) pamiec.notatki.shift();
        return { ok: true, tekst: t('📝 Zanotowane.', '📝 Noted.'), postep: false };
      case 'zamknij':
        if (!d.karta.otwarta() && !d.okno.otwarty()) return odmowa(t('Nic nie jest otwarte.', 'Nothing is open.'));
        zamknijOkna();
        return { ok: true, tekst: t('Zamknięte.', 'Closed.'), postep: false };
      case 'idz': {
        zamknijOkna();
        const blad = await idz(punktKierunku(m.wymiary, r.kierunek), opisStrony(r.kierunek));
        if (blad) return odmowa(blad);
        const p = d.pozycja(), s = d.szept();
        return { ok: true, tekst: t(`Stoisz ${opisStrony(stronaPunktu(m.wymiary, p.x, p.z))}.${s ? ` Coś szepcze: „${s}”` : ''}`, `You stand ${opisStrony(stronaPunktu(m.wymiary, p.x, p.z))}.${s ? ` Something whispers: “${s}”` : ''}`), postep: false };
      }
      case 'uzyj': case 'podejdz': {
        const kandydaci = [...d.elementy.values()].filter((e) => interaktywny(e, d.zebrane) || ozdoba(e)).map((e) => ({ id: e.id, nazwa: e.def.nazwa || e.id }));
        const el = d.elementy.get(rozpoznajCel(r.cel, kandydaci) ?? r.cel);
        const widac = !!el && (interaktywny(el, d.zebrane) || ozdoba(el));
        if (!el || !widac) return odmowa(t(`Nie widzisz tu „${r.cel}”. Użyj id z listy WIDZISZ albo OTOCZENIE.`, `You do not see “${r.cel}” here. Use an id from YOU SEE or SURROUNDINGS.`));
        if (ozdoba(el) && r.ruch === 'uzyj') return odmowa(t(`„${el.def.nazwa}”: nic tu do zrobienia. Możesz tylko podejść i się rozejrzeć.`, `“${el.def.nazwa}”: nothing to do here. You can only approach and look around.`));
        zamknijOkna();
        if (r.ruch === 'uzyj') return uzyj(el);
        const blad = await idz(prostokatEl(el), el.def.nazwa || el.id);
        if (blad) return odmowa(blad);
        const s = d.szept();
        return { ok: true, tekst: t(`Stoisz przy „${el.def.nazwa || el.id}”.${s ? ` Coś szepcze: „${s}”` : ''}`, `You stand by “${el.def.nazwa || el.id}”.${s ? ` Something whispers: “${s}”` : ''}`), postep: false };
      }
      case 'odpowiedz': {
        const o = okno();
        if (o?.rodzaj !== 'zagadka' || o.rozwiazana) return odmowa(t('Nie ma otwartej zagadki.', 'No puzzle is open.'));
        const a = akcja(d.elementy.get(o.id)!) as A<'zagadka'>;
        const postep = postepOd();
        const dobrze = d.karta.odpowiedz(r.tekst) === true;
        const n = dobrze ? 0 : (proby.get(o.id) ?? 0) + 1;
        proby.set(o.id, n);
        const tekst = opisHasla(dobrze, a, n);
        wyniki.set(o.id, tekst);
        return { ok: true, tekst, postep: postep() };
      }
      case 'podpowiedz': {
        const o = okno();
        if (o?.rodzaj !== 'zagadka' || !o.maPodpowiedz) return odmowa(t('Tu nie ma podpowiedzi.', 'There is no hint here.'));
        podpowiedzi.add(o.id);
        return { ok: true, tekst: `💡 ${(akcja(d.elementy.get(o.id)!) as A<'zagadka'>).podpowiedz}`, postep: false };
      }
      case 'ustaw_tarcze': {
        const o = okno();
        if (o?.rodzaj !== 'kurs' || o.rozwiazana) return odmowa(t('Nie ma otwartego astrolabium.', 'No astrolabe is open.'));
        const a = akcja(d.elementy.get(o.id)!) as A<'kurs'>;
        if (r.pozycje.length !== a.tarcze.length) return odmowa(t(`Astrolabium ma ${a.tarcze.length} tarcz${a.tarcze.length === 1 ? 'ę' : 'e'}: podaj po jednej pozycji na każdą.`, `The astrolabe has ${a.tarcze.length} dial${a.tarcze.length === 1 ? '' : 's'}: give one position for each.`));
        const ust: number[] = [];
        for (let i = 0; i < a.tarcze.length; i++) {
          const k = indeksWyboru(r.pozycje[i], a.tarcze[i].pozycje);
          if (k === null) return odmowa(t(`Tarcza ${i + 1} „${a.tarcze[i].nazwa}” nie ma pozycji ${JSON.stringify(r.pozycje[i])}.`, `Dial ${i + 1} “${a.tarcze[i].nazwa}” has no position ${JSON.stringify(r.pozycje[i])}.`));
          ust.push(zawin(k, a.tarcze[i].pozycje.length));
        }
        tarcze.set(o.id, ust);
        const postep = postepOd();
        const w = d.karta.wyznaczKurs(ust);
        if (!w) return odmowa(t('Astrolabium się zamknęło.', 'The astrolabe closed.'));
        const tekst = opisKursu(w, a);
        wyniki.set(o.id, tekst);
        return { ok: true, tekst, postep: postep() };
      }
      case 'warz': {
        const o = okno();
        if (o?.rodzaj !== 'receptura' || o.rozwiazana) return odmowa(t('Nie ma otwartego kociołka.', 'No cauldron is open.'));
        const a = akcja(d.elementy.get(o.id)!) as A<'receptura'>;
        const wkociole: number[] = [];
        for (const s of r.skladniki.slice(0, a.kolejnosc.length)) {
          const k = indeksWyboru(s, a.skladniki);
          if (k === null) return odmowa(t(`Na półce nie ma składnika ${JSON.stringify(s)}.`, `There is no ingredient ${JSON.stringify(s)} on the shelf.`));
          wkociole.push(k);
        }
        const postep = postepOd();
        if (!d.karta.warz(wkociole)) return odmowa(t('Kociołek się zamknął.', 'The cauldron closed.'));
        const tekst = opisWywaru(ocenWywar(a, wkociole), a);
        wyniki.set(o.id, tekst);
        return { ok: true, tekst, postep: postep() };
      }
      case 'wybierz': {
        const o = okno();
        if (o?.rodzaj === 'dialog') {
          if (!d.okno.wybierz(r.n - 1)) return odmowa(t(`Nie ma opcji ${r.n}.`, `There is no option ${r.n}.`));
          const s = d.okno.stan();
          if (!s) return { ok: true, tekst: t('💬 Koniec rozmowy.', '💬 End of conversation.'), postep: false };
          przeczytaj(o.id, `${s.kto}: ${s.tekst}`);
          return { ok: true, tekst: `💬 ${s.kto}: ${s.tekst}`, postep: false };
        }
        if (o?.rodzaj === 'brama') {
          const a = akcja(d.elementy.get(o.id)!) as A<'brama'>;
          const c = a.cele[r.n - 1];
          if (!c) return odmowa(t(`Brama nie ma celu ${r.n}.`, `The Gate has no destination ${r.n}.`));
          if ('apka' in c) return odmowa(t('Brama prowadzi Towarzysza tylko do pokoi, nie do innych apek.', 'The Gate leads the Companion only to rooms, not to other apps.'));
          d.karta.wybierzCel(r.n - 1);   // pokój: strona się przeładuje; zalążek: tekst na karcie
          if ('zalazek' in c) { wyniki.set(o.id, c.zalazek); return { ok: true, tekst: c.zalazek, postep: false }; }
          return { ok: true, tekst: `🌀 Przechodzisz: ${c.nazwa}`, postep: true };
        }
        return odmowa(t('Nie ma czego wybierać: otwórz rozmowę albo Bramę.', 'Nothing to choose: open a conversation or the Gate.'));
      }
    }
  }

  return { widok, wykonaj };
}
