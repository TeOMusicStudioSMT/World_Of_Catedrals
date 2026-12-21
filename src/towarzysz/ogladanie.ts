/**
 * 👀 Tryb oglądania (RooM Companion Faza 2c, `?towarzysz=1`): Towarzysz gra sam, człowiek patrzy.
 *
 * Pętla: widok → model (dymek „…”) → myśl w dymku → ruch → wynik do dziennika. Bieg żyje w sessionStorage
 * (`room-companion:bieg`), bo przejście drzwiami przeładowuje stronę: ruch zapisuje się JAKO OCZEKUJĄCY przed
 * wykonaniem, a po przeładowaniu nowa strona dopisuje „Wchodzisz: …” i gra dalej.
 *
 * Budżet: 60 kroków na pokój i 250 na bieg (twardo); 10 kroków bez odkrycia = pauza z pytaniem do człowieka.
 * Pauza oddaje sterowanie człowiekowi (klawisze i klik działają) — „Przejmij sterowanie” to pauza z napisem.
 */
import { EN, t } from '../jezyk.ts';
import { utworzMozg, zapytajModel } from './agent/model.ts';
import type { PamiecBiegu } from './agent/wGrze.ts';
import { opiszRuch, type Ruch } from './agent/ruchy.ts';
import type { WpisBiegu } from './agent/wyrocznia.ts';
import type { SwiatAgenta } from './agent/widok.ts';
import { czytajKlucz, czytajUstawienia, OPIS_SILNIKA } from './ustawienia.ts';
import { finalBiegu, wyslijDoKsiegi, zapiszZbudowany, zbudujZBlueprintu, ziarnoZ, type FaktyBiegu } from './ksiegaAI.ts';
import { adresGry } from '../start/ekranStartowy.ts';
import { nagrywarkaDostepna, mostZnaEskapady, zacznijNagrywanie, type Nagrywarka, type PowodKonca } from './nagrywarka.ts';

export const LIMIT_POKOJU = 60, LIMIT_BIEGU = 250, BEZ_POSTEPU = 10;
const KLUCZ = 'room-companion:bieg';

export interface StanBiegu {
  wersja: 1;
  opis: string;
  /** Pokój, od którego bieg ruszył (↺ wraca tutaj). */
  start: { swiat: string; pokoj: string };
  kroki: number;
  krokiPokoju: Record<string, number>;
  dziennik: WpisBiegu[];
  pamiec: PamiecBiegu;
  tempo: 1 | 2 | 4;
  pauza: boolean;
  powod: string;
  cisza: number;
  koniec: string;
  /** Ruch zapisany przed wykonaniem (drzwi przeładowują stronę). */
  oczekuje: Omit<WpisBiegu, 'wynik'> | null;
  /** 🔴 Studio Eskapad: każdy pokój tego biegu nagrywa się jako odcinek. */
  nagrywaj?: boolean;
  /** 📜 Pokoje biegu po kolei (nazwy) — fakty do wpisu w Księdze. */
  pokoje?: string[];
  /** 📜 Krok finałowy (wpis + blueprint) — raz na bieg, także po przeładowaniu strony. */
  final?: 'robi' | 'gotowe' | 'blad';
  /** 🌙 Nocny Bieg (`?nocny=1`): bez człowieka — pauzy nie czekają, model milczy 3× = koniec. */
  samodzielny?: boolean;
  /** 🌙 Własny limit kroków biegu (≤ LIMIT_BIEGU). */
  limit?: number;
  /** 🔴 Odcinki (id eskapad) wysłane do Mostu w tym biegu — most po nich montuje. */
  odcinki?: string[];
  /** 🌙 odcinki, które NIE dotarły do mostu: {pokoj, tekst} — status paska nadpisuje następny krok, a noc ma to zobaczyć */
  bledyOdcinkow?: { pokoj: string; tekst: string }[];
  /** ♟️ ACH SQUER (A3): druga faza biegu — arena Kratko-Achy po pokojach, potem finał Księgi. */
  arena?: ArenaBiegu;
}

/** ♟️ Faza areny w biegu: `czeka` (pokoje trwają) → `gra` (strona areny) → `gotowa` (wynik do Księgi). */
export interface ArenaBiegu {
  faza: 'czeka' | 'gra' | 'gotowa';
  ziarno: number;
  zasady: ZasadyBiegu;
  /** Ostatni pokój biegu — finał Księgi podpisuje się nim (świat, pokój, odcinek, odkrycia). */
  swiat?: string; pokoj?: string; nazwaPokoju?: string; eskapada?: string | null; odkrycia?: number;
  wynik?: 'wygrana' | 'porazka' | 'remis';
  tury?: number; cel?: string; przedmiot?: string; slowo?: string;
  /** Ruchy, które wybrał model, i te, które za niego zagrała Wyrocznia (zła odpowiedź dwa razy / milczenie). */
  ruchyModelu?: number; zapasy?: number;
  powod?: string;
  /** 🏅 A5d (tryb taktyczny): Chwała Towarzysza, miejsce w rankingu, odwiedzone budowle, wzorzec „3 z 9” (strzałki). */
  chwala?: number; miejsce?: number; budowle?: number; wzorzec?: string;
}
export type ZasadyBiegu = 'adventure' | 'ruch' | 'taktyczny';
/** Tryb areny z adresu biegu (`&zasady=ruch|taktyczny`); inny — Adventure. */
export const zasadyBiegu = (v: string | null): ZasadyBiegu => v === 'ruch' || v === 'taktyczny' ? v : 'adventure';

/** ♟️ Bieg z areną (`?towarzysz=1&ach=1`): ziarno planszy z punktu startu (ta sama trasa = ta sama arena). */
export function arenaBiegu(start: { swiat: string; pokoj: string }, zasady: ZasadyBiegu = 'adventure'): ArenaBiegu {
  return { faza: 'czeka', ziarno: ziarnoZ(`arena|${start.swiat}/${start.pokoj}|${Date.now() >>> 10}`) % 1_000_000 || 1, zasady };
}

/** 📜 Fakt areny do Księgi (czyste — test): jedna linijka, bez wnętrzności stanu. */
export function faktArenyKsiegi(a: ArenaBiegu | undefined): FaktyBiegu['arena'] | undefined {
  if (!a || a.faza !== 'gotowa' || !a.wynik) return undefined;
  return {
    wynik: a.wynik, zasady: a.zasady, ziarno: a.ziarno, tury: a.tury ?? 0, cel: a.cel ?? '', przedmiot: a.przedmiot ?? '', ruchyModelu: a.ruchyModelu ?? 0, zapasy: a.zapasy ?? 0,
    ...(a.zasady === 'taktyczny' ? { chwala: a.chwala ?? 0, miejsce: a.miejsce ?? 0, budowle: a.budowle ?? 0, ...(a.wzorzec ? { wzorzec: a.wzorzec } : {}) } : {}),
  };
}

/**
 * 📜 Krok finałowy biegu (raz na bieg): wpis do Księgi + blueprint następnego pokoju. Jedno dodatkowe pytanie do modelu.
 * Fakty (model, kroki, odkrycia, data, arena) daje gra; ziarno — hasz biegu. „AI od razu buduje” → generator + zapis
 * w moście. Wspólny dla pokoju (tryb oglądania) i areny (A3). Zwraca linijkę stanu Księgi; `null` = przerwany.
 */
export async function finalKsiegi(stan: StanBiegu, o: {
  zapytaj: (system: string, prompt: string) => Promise<string>; signal: AbortSignal;
  odkrycia: number; swiat: string; pokoj: string; nazwaPokoju: string; eskapada: string | null;
}): Promise<string | null> {
  if (stan.final) return null;
  stan.final = 'robi'; zapiszBieg(stan);
  const arena = faktArenyKsiegi(stan.arena);
  const fakty: FaktyBiegu = {
    model: stan.opis, kroki: stan.kroki, odkrycia: o.odkrycia, koniec: stan.koniec, pokoje: stan.pokoje ?? [o.nazwaPokoju],
    ruchy: stan.dziennik.slice(-12).map((w) => `${w.ruch} → ${w.wynik.tekst.replace(/\s+/g, ' ').slice(0, 90)}`),
    ...(arena ? { arena } : {}),
  };
  let ksiega: string;
  try {
    const w = await finalBiegu(o.zapytaj, fakty);
    if (!w.ok) throw new Error(w.blad);
    const ziarno = ziarnoZ(`${stan.start.swiat}/${stan.start.pokoj}|${fakty.pokoje.join('>')}|${stan.kroki}|${w.blueprint?.tytul ?? ''}`);
    const z = await wyslijDoKsiegi({ fakty, wpis: w.wpis, blueprint: w.blueprint, uwagaBlueprintu: w.uwagaBlueprintu, muzyka: w.muzyka, ziarno, swiat: o.swiat, pokoj: o.pokoj, eskapada: o.eskapada, jezyk: EN ? 'en' : 'pl' });
    ksiega = w.blueprint
      ? t(`📜 Wpis w Księdze + projekt „${w.blueprint.tytul}” (📜 Księga Projektów AI w Mini Katedrze).`, `📜 Entry in the Book + project “${w.blueprint.tytul}” (📜 AI Project Book in the Mini Cathedral).`)
      : t(`📜 Wpis w Księdze (bez projektu: ${w.uwagaBlueprintu}).`, `📜 Entry in the Book (no project: ${w.uwagaBlueprintu}).`);
    if (w.blueprint && z.projekt && autobudowa()) {
      const b = zbudujZBlueprintu(w.blueprint, ziarno, z.projekt.id);
      if (!b.ok) ksiega += t(` 🔨 Nie zbudował: ${b.bledy[0]}`, ` 🔨 Not built: ${b.bledy[0]}`);
      else { await zapiszZbudowany(z.projekt.id, b.manifest); ksiega += t(' 🔨 Pokój zbudowany.', ' 🔨 Room built.'); }
    }
    stan.final = 'gotowe';
  } catch (e) {
    if (o.signal.aborted) return null;
    stan.final = 'blad';
    ksiega = t(`⚠️ Księga: ${(e as Error).message}`, `⚠️ Book: ${(e as Error).message}`);
  }
  zapiszBieg(stan);
  return ksiega;
}

/** 📜 Przełącznik „AI od razu buduje pokój” (domyślnie wyłączony). */
export const KLUCZ_AUTOBUDOWY = 'room-companion:ksiega-autobuduj';
export const autobudowa = () => { try { return localStorage.getItem(KLUCZ_AUTOBUDOWY) === '1'; } catch { return false; } };

export function czytajBieg(): StanBiegu | null {
  try { const s = JSON.parse(sessionStorage.getItem(KLUCZ) ?? 'null') as StanBiegu | null; return s?.wersja === 1 ? s : null; } catch { return null; }
}
export const zapiszBieg = (s: StanBiegu) => sessionStorage.setItem(KLUCZ, JSON.stringify({ ...s, dziennik: s.dziennik.slice(-40) }));
export const zapomnijBieg = () => sessionStorage.removeItem(KLUCZ);
export function nowyBieg(start: { swiat: string; pokoj: string }, nocny?: { limit?: number } | null): StanBiegu {
  const u = czytajUstawienia();
  return {
    wersja: 1, start, opis: `${OPIS_SILNIKA[u.silnik]}${u.model ? ` · ${u.model}` : ''}`, kroki: 0, krokiPokoju: {}, dziennik: [],
    pamiec: { przeczytane: [], notatki: [], ukonczone: [] }, tempo: 1, pauza: false, powod: '', cisza: 0, koniec: '', oczekuje: null,
    ...(nocny ? { samodzielny: true, nagrywaj: true, limit: limitNocny(nocny.limit), odcinki: [] } : {}),
  };
}

/** 🌙 Limit kroków Nocnego Biegu: 10…LIMIT_BIEGU, domyślnie 120 (czyste — test). */
export function limitNocny(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(LIMIT_BIEGU, Math.max(10, n)) : 120;
}

/**
 * 🌙 Co zrobić z pauzą, gdy nikt nie patrzy (czyste — test). Człowiek: pauza z pytaniem.
 * Samodzielny: limit pokoju i cisza bez odkryć = notatka i graj dalej; 3 błędy modelu z rzędu = koniec biegu.
 */
export function pauzaSamodzielna(rodzaj: 'pokoj' | 'cisza' | 'model', bledowZRzedu = 0): { dalej: true; notatka: string } | { dalej: false; koniec: string } {
  if (rodzaj === 'model') return bledowZRzedu >= 3 ? { dalej: false, koniec: t('⚠️ Model milczy 3 razy z rzędu — Nocny Bieg kończy się.', '⚠️ The model failed 3 times in a row — the Night Run ends.') } : { dalej: true, notatka: t('⚠️ Model nie odpowiedział — próbuję znowu.', '⚠️ The model did not answer — trying again.') };
  return { dalej: true, notatka: rodzaj === 'pokoj' ? t(`🌙 ${LIMIT_POKOJU} kroków w pokoju — gram dalej bez pauzy.`, `🌙 ${LIMIT_POKOJU} steps in the room — playing on without a pause.`) : t(`🌙 ${BEZ_POSTEPU} kroków bez odkrycia — gram dalej sam.`, `🌙 ${BEZ_POSTEPU} steps without a discovery — playing on alone.`) };
}

export interface Ogladanie {
  /** true = agent prowadzi (człowiek nie steruje). */
  steruje(): boolean;
  /** Tekst dymka nad postacią (null = schowany). */
  dymek(): string | null;
  /** 🔴 Przed opuszczeniem strony (drzwi, Brama do apki): pętla staje, a odcinek pokoju dociera do Mostu. */
  przedWyjsciem(opis: string): Promise<void>;
}

const czekaj = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function uruchomOgladanie(o: {
  el: HTMLElement; stan: StanBiegu; swiat: SwiatAgenta; pokoj: string; nazwaPokoju: string;
  /** Wyjście z trybu (do menu). */ wyjdz: () => void; /** Zapis Towarzysza od nowa (świat agenta). */ odNowa: () => void;
  /** 🔴 Płótno gry (nagranie odcinka) i świat pokoju; `cialo` = id postaci Towarzysza. */ plotno?: HTMLCanvasElement; swiatId?: string; cialo?: () => string;
}): Ogladanie {
  const { el, stan, swiat } = o;
  let dymek: string | null = null, status = '', krokTeraz = false, dziala = true, ksiega = '', ostatniOdcinek: string | null = null;
  const kontroler = new AbortController();
  addEventListener('pagehide', () => kontroler.abort());

  // po przeładowaniu: ruch, który przeprowadził przez drzwi, dostaje swój wynik
  if (stan.oczekuje) {
    const nowy = stan.oczekuje.pokoj.split('/')[1] !== o.pokoj;
    stan.dziennik.push({ ...stan.oczekuje, wynik: nowy ? { ok: true, tekst: t(`🚪 Wchodzisz: ${o.nazwaPokoju}`, `🚪 You enter: ${o.nazwaPokoju}`), postep: true } : { ok: true, tekst: t('Strona się przeładowała.', 'The page reloaded.'), postep: false } });
    if (nowy) stan.cisza = 0;
    stan.oczekuje = null;
    zapiszBieg(stan);
  }

  if (stan.pokoje?.at(-1) !== o.nazwaPokoju) { stan.pokoje = [...(stan.pokoje ?? []), o.nazwaPokoju].slice(-20); zapiszBieg(stan); }

  // ── wygląd ──
  el.hidden = false;
  el.innerHTML = '';
  const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => { const e = document.createElement(tag); if (klasa) e.className = klasa; if (tekst !== undefined) e.textContent = tekst; return e; };
  const przycisk = (napis: string, tytul: string, akcja: () => void) => { const b = nowy('button', undefined, napis); b.type = 'button'; b.title = tytul; b.addEventListener('click', akcja); return b; };
  const naglowek = nowy('div', 'naglowek');
  const tytul = nowy('b', undefined, t('🤖 Towarzysz gra', '🤖 Companion plays'));
  const zwin = przycisk('▾', t('Zwiń / rozwiń dziennik', 'Collapse / expand the log'), () => { el.classList.toggle('zwiniety'); zwin.textContent = el.classList.contains('zwiniety') ? '▸' : '▾'; });
  naglowek.append(tytul, zwin);
  const silnik = nowy('div', 'podp', stan.opis);
  const liczniki = nowy('div', 'liczniki');
  const stanEl = nowy('div', 'stan');
  const ksiegaEl = nowy('div', 'podp ksiega');
  const pauza = przycisk('⏸', t('Pauza / graj dalej', 'Pause / play on'), () => { stan.pauza = !stan.pauza; if (!stan.pauza) { stan.powod = ''; stan.cisza = 0; } zapiszBieg(stan); rysuj(); });
  const krok = przycisk('⏭', t('Jeden krok (w pauzie)', 'One step (while paused)'), () => { krokTeraz = true; });
  const tempo = przycisk('1×', t('Tempo', 'Speed'), () => { stan.tempo = stan.tempo === 1 ? 2 : stan.tempo === 2 ? 4 : 1; zapiszBieg(stan); rysuj(); });
  const przejmij = przycisk(t('🎮 Przejmij', '🎮 Take over'), t('Przejmij sterowanie (pauza; klawisze i klik działają)', 'Take control (pause; keys and clicks work)'), () => { stan.pauza = true; stan.powod = t('🎮 Sterujesz Ty. ▶ oddaje grę Towarzyszowi.', '🎮 You are in control. ▶ hands the game back to the Companion.'); zapiszBieg(stan); rysuj(); });
  const stop = przycisk('⏹', t('Zakończ bieg i wróć do menu', 'End the run and return to the menu'), () => { dziala = false; kontroler.abort(); void zakonczOdcinek('stop', t('⏹ Bieg zakończony ręcznie.', '⏹ Run ended by hand.')).then(() => { zapomnijBieg(); o.wyjdz(); }); });
  const odnowa = przycisk('↺', t('Zapis Towarzysza od nowa', 'Reset the Companion’s save'), () => {
    if (!confirm(t('Zacząć bieg Towarzysza od nowa? Zapomnę jego odkrycia, skarby i dziennik (Twoje zostają).', 'Restart the Companion’s run? I will forget its discoveries, treasures and log (yours stay).'))) return;
    dziala = false; kontroler.abort(); o.odNowa();
  });
  // 🔴 Studio Eskapad AI: lokalny po parowaniu albo silnik chmury; nagranie i tak ląduje w moście tej maszyny
  const nagraj = przycisk(t('🔴 Nagraj eskapadę', '🔴 Record escapade'), t('Każdy pokój tego biegu = odcinek: nagranie płótna i events.json lecą do Mostu Wiesia (kolejka Zebra Studio)', 'Each room of this run = an episode: canvas recording and events.json go to the Wiesio Bridge (Zebra Studio queue)'), () => void przelaczNagrywanie());
  nagraj.className = 'nagraj';
  const guziki = nowy('div', 'guziki');
  guziki.append(pauza, krok, tempo, przejmij, odnowa, stop);
  if (nagrywarkaDostepna()) guziki.append(nagraj);
  const dziennik = nowy('ol', 'dziennik');
  el.append(naglowek, silnik, liczniki, stanEl, ksiegaEl, guziki, dziennik);
  if (matchMedia('(max-width: 700px)').matches) { el.classList.add('zwiniety'); zwin.textContent = '▸'; }

  const limit = stan.limit ?? LIMIT_BIEGU;
  let bledowModelu = 0;
  function rysuj() {
    window.__gra.bieg = { kroki: stan.kroki, limit, koniec: stan.koniec, final: stan.final ?? null, nagrywa: !!nagr, samodzielny: !!stan.samodzielny, odcinki: stan.odcinki ?? [], bledyOdcinkow: stan.bledyOdcinkow ?? [], status: ksiega || status, pauza: stan.pauza };
    const wPokoju = stan.krokiPokoju[o.pokoj] ?? 0;
    liczniki.textContent = t(`krok ${stan.kroki}/${LIMIT_BIEGU} · w pokoju ${wPokoju}/${LIMIT_POKOJU} · odkrycia: ${swiat.widok().odkrycia}`, `step ${stan.kroki}/${LIMIT_BIEGU} · in room ${wPokoju}/${LIMIT_POKOJU} · discoveries: ${swiat.widok().odkrycia}`);
    stanEl.textContent = stan.koniec || stan.powod || status;
    stanEl.className = `stan${stan.koniec ? ' koniec' : stan.powod ? ' pauza' : ''}`;
    ksiegaEl.textContent = ksiega; ksiegaEl.hidden = !ksiega;
    pauza.textContent = stan.pauza ? '▶' : '⏸';
    krok.disabled = !stan.pauza || !!stan.koniec;
    pauza.disabled = !!stan.koniec;
    tempo.textContent = `${stan.tempo}×`;
    nagraj.textContent = nagr ? t('⏺ Nagrywa — zatrzymaj', '⏺ Recording — stop') : stan.nagrywaj ? t('⏳ Nagrywarka…', '⏳ Recorder…') : t('🔴 Nagraj eskapadę', '🔴 Record escapade');
    nagraj.classList.toggle('wlaczone', !!nagr);
    nagraj.disabled = !!stan.koniec && !nagr;
    dziennik.innerHTML = '';
    for (const w of stan.dziennik.slice(-14).reverse()) {
      const li = nowy('li', w.wynik.ok ? (w.wynik.postep ? 'postep' : '') : 'zle');
      li.append(nowy('span', 'nr', `${w.krok}`), nowy('code', undefined, w.ruch), nowy('span', undefined, ` → ${w.wynik.tekst.replace(/\s+/g, ' ').slice(0, 140)}`));
      if (w.mysl) li.append(nowy('i', undefined, w.mysl));
      dziennik.append(li);
    }
  }

  const u = czytajUstawienia();
  // ── 🔴 nagrywarka odcinka (jeden pokój = jeden odcinek) ──
  let nagr: Nagrywarka | null = null;
  // 🧮 tokeny każdej odpowiedzi trafiają do nagrania (przy ruchu i w wyniku odcinka) — nakładka vork je pokaże
  const mozg = utworzMozg((s, p) => zapytajModel({ u, klucz: czytajKlucz(u.silnik), naZuzycie: (z) => nagr?.tokeny(z) }, s, p, kontroler.signal), { limit: LIMIT_BIEGU });
  const odkrycia = () => swiat.widok().odkrycia;
  const zapisz = (z: Parameters<Nagrywarka['zdarzenie']>[0]) => nagr?.zdarzenie(z);
  async function wlaczNagrywanie() {
    if (!o.plotno) return;
    // 🌙 2026-12-17: w Nocnym Biegu most bywa zajęty modelem i nie odpowiada w 4 s — bieg szedł wtedy BEZ nagrania, po cichu.
    // Samodzielny bieg pyta do 3 razy po 15 s, zanim się podda.
    let zna = await mostZnaEskapady(stan.samodzielny ? 15_000 : 4000);
    for (let i = 1; !zna && stan.samodzielny && i < 3; i++) { await czekaj(3000); zna = await mostZnaEskapady(15_000); }
    if (!zna) { stan.nagrywaj = false; status = t('⚠️ Most nie zna eskapad (stary most? zrestartuj go) — nagrywanie wyłączone.', '⚠️ The Bridge does not know escapades (old bridge? restart it) — recording off.'); zapiszBieg(stan); rysuj(); return; }
    try {
      nagr = await zacznijNagrywanie(o.plotno, { swiat: o.swiatId ?? '', pokoj: o.pokoj, nazwaPokoju: o.nazwaPokoju, silnik: u.silnik, model: u.model || stan.opis, cialo: o.cialo?.() ?? '' });
      status = t('⏺ Nagrywam odcinek tego pokoju.', '⏺ Recording this room’s episode.');
    } catch (e) { stan.nagrywaj = false; status = t(`⚠️ Nagrywarka: ${(e as Error).message}`, `⚠️ Recorder: ${(e as Error).message}`); zapiszBieg(stan); }
    rysuj();
  }
  /** Kończy odcinek (raz); wynik wysyłki widać w stanie paska. */
  async function zakonczOdcinek(powod: PowodKonca, opis: string) {
    const n = nagr;
    if (!n) return;
    status = t('📤 Wysyłam odcinek do Mostu…', '📤 Sending the episode to the Bridge…'); rysuj();
    const w = await n.zakoncz(powod, { kroki: stan.krokiPokoju[o.pokoj] ?? 0, odkrycia: odkrycia(), opis });
    nagr = null;
    if (w.ok) { ostatniOdcinek = n.id; stan.odcinki = [...(stan.odcinki ?? []), n.id].slice(-20); zapiszBieg(stan); }
    else { stan.bledyOdcinkow = [...(stan.bledyOdcinkow ?? []), { pokoj: o.pokoj, tekst: w.tekst }].slice(-10); zapiszBieg(stan); }
    status = w.tekst; rysuj();
  }
  /**
   * 📜 Krok finałowy (raz na bieg): wpis do Księgi + blueprint następnego pokoju. Jedno dodatkowe pytanie do modelu.
   * Fakty (model, kroki, odkrycia, data) daje gra; ziarno — hasz biegu. „AI od razu buduje” → generator + zapis w moście.
   */
  async function krokFinalowy() {
    if (stan.final) return;
    ksiega = t('📜 Towarzysz wpisuje się do Księgi…', '📜 The Companion is signing the Book…'); rysuj();
    const w = await finalKsiegi(stan, {
      zapytaj: (s, p) => zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, s, p, kontroler.signal), signal: kontroler.signal,
      odkrycia: odkrycia(), swiat: o.swiatId ?? '', pokoj: o.pokoj, nazwaPokoju: o.nazwaPokoju, eskapada: ostatniOdcinek,
    });
    if (w === null) return;
    ksiega = w; rysuj();
  }
  /** ♟️ Druga faza biegu: arena Kratko-Achy (strona `?arena=1&towarzysz=1`); finał Księgi robi już arena. */
  function naArene(): boolean {
    if (stan.arena?.faza !== 'czeka' || stan.final) return false;
    stan.arena = { ...stan.arena, faza: 'gra', swiat: o.swiatId ?? '', pokoj: o.pokoj, nazwaPokoju: o.nazwaPokoju, eskapada: ostatniOdcinek, odkrycia: odkrycia() };
    zapiszBieg(stan);
    ksiega = t('♟️ Druga faza: arena Kratko-Achy…', '♟️ Second phase: the Ach Squer arena…'); rysuj();
    setTimeout(() => { location.href = adresGry({ arena: '1', towarzysz: '1', ziarno: String(stan.arena!.ziarno), ...(stan.arena!.zasady !== 'adventure' ? { zasady: stan.arena!.zasady } : {}) }); }, 2500);
    return true;
  }
  async function przelaczNagrywanie() {
    if (nagr) { stan.nagrywaj = false; zapiszBieg(stan); await zakonczOdcinek('stop', t('⏺ Nagrywanie zatrzymane.', '⏺ Recording stopped.')); return; }
    stan.nagrywaj = true; zapiszBieg(stan); rysuj();
    await wlaczNagrywanie();
  }

  async function petla() {
    await czekaj(1200);   // pokój się dorysowuje (bryły), widz łapie oddech
    while (dziala) {
      rysuj();
      if (stan.koniec) { dymek = null; await zakonczOdcinek(stan.kroki >= limit ? 'limit' : 'koniec', stan.koniec); rysuj(); if (!naArene()) await krokFinalowy(); return; }
      if (stan.kroki >= limit) { stan.koniec = t(`⏹ Limit biegu: ${limit} kroków.`, `⏹ Run limit: ${limit} steps.`); zapiszBieg(stan); continue; }
      if (stan.samodzielny && !stan.pauza && ((stan.krokiPokoju[o.pokoj] ?? 0) >= LIMIT_POKOJU || stan.cisza >= BEZ_POSTEPU)) {
        const p = pauzaSamodzielna((stan.krokiPokoju[o.pokoj] ?? 0) >= LIMIT_POKOJU ? 'pokoj' : 'cisza');
        if (p.dalej) { status = p.notatka; zapisz({ typ: 'notatka', tekst: p.notatka }); }
        if ((stan.krokiPokoju[o.pokoj] ?? 0) >= LIMIT_POKOJU) stan.krokiPokoju[o.pokoj] = 0;
        stan.cisza = 0; zapiszBieg(stan);
      }
      if (!stan.pauza && (stan.krokiPokoju[o.pokoj] ?? 0) >= LIMIT_POKOJU) { stan.pauza = true; stan.powod = t(`⏸ ${LIMIT_POKOJU} kroków w tym pokoju. ▶ daje następne ${LIMIT_POKOJU}.`, `⏸ ${LIMIT_POKOJU} steps in this room. ▶ gives another ${LIMIT_POKOJU}.`); stan.krokiPokoju[o.pokoj] = 0; zapiszBieg(stan); continue; }
      if (!stan.pauza && stan.cisza >= BEZ_POSTEPU) { stan.pauza = true; stan.powod = t(`🤔 ${BEZ_POSTEPU} kroków bez odkrycia. Pomożesz? (🎮 Przejmij albo ▶ dalej)`, `🤔 ${BEZ_POSTEPU} steps without a discovery. Will you help? (🎮 Take over or ▶ go on)`); zapiszBieg(stan); continue; }
      if (stan.pauza && !krokTeraz) { if (!pauzaZapisana && nagr) { zapisz({ typ: 'pauza', powod: stan.powod }); pauzaZapisana = true; } dymek = stan.powod ? null : dymek; await czekaj(250); continue; }
      if (pauzaZapisana) { zapisz({ typ: 'wznowienie' }); pauzaZapisana = false; }
      krokTeraz = false;
      const w = swiat.widok();
      status = t('🧠 myśli…', '🧠 thinking…'); dymek = '…'; rysuj();
      zapisz({ typ: 'mysli', krok: stan.kroki + 1 });
      let d;
      try { d = await mozg(w, stan.dziennik); }
      catch (e) {
        if (!dziala) return;
        if (stan.samodzielny) {
          const p = pauzaSamodzielna('model', ++bledowModelu);
          if (p.dalej) { status = p.notatka; zapisz({ typ: 'notatka', tekst: `${p.notatka} (${(e as Error).message})` }); await czekaj(5000); }
          else { stan.koniec = p.koniec; }
          zapiszBieg(stan); continue;
        }
        stan.pauza = true; stan.powod = t(`⚠️ Model nie odpowiedział: ${(e as Error).message}. ▶ spróbuje znowu.`, `⚠️ The model did not answer: ${(e as Error).message}. ▶ will try again.`); dymek = null; zapiszBieg(stan); continue;
      }
      if (!dziala) return;
      bledowModelu = 0;
      const nr = stan.kroki + 1;
      let wpis: WpisBiegu;
      if ('blad' in d) {
        dymek = '???';
        wpis = { krok: nr, pokoj: `${w.swiat}/${w.pokoj}`, ruch: '?', wynik: { ok: false, tekst: d.blad, postep: false } };
      } else {
        const ruch = d.ruch as Ruch;
        dymek = d.mysl || opiszRuch(ruch);
        zapisz({ typ: 'ruch', krok: nr, ruch: opiszRuch(ruch), ...(d.mysl ? { mysl: d.mysl } : {}), ...('cel' in ruch && typeof ruch.cel === 'string' ? { cel: ruch.cel } : {}) });
        status = `▶ ${opiszRuch(ruch)}`; rysuj();
        await czekaj(1400 / stan.tempo);
        stan.oczekuje = { krok: nr, pokoj: `${w.swiat}/${w.pokoj}`, ruch: opiszRuch(ruch), ...(d.mysl ? { mysl: d.mysl } : {}) };
        stan.kroki = nr; stan.krokiPokoju[o.pokoj] = (stan.krokiPokoju[o.pokoj] ?? 0) + 1;
        zapiszBieg(stan);
        const wynik = await swiat.wykonaj(ruch);
        if (!dziala) return;   // drzwi: strona odchodzi — `oczekuje` zostaje dla następnego pokoju
        wpis = { ...stan.oczekuje, wynik };
        stan.oczekuje = null;
      }
      stan.kroki = nr;
      if ('blad' in d) stan.krokiPokoju[o.pokoj] = (stan.krokiPokoju[o.pokoj] ?? 0) + 1;
      stan.dziennik.push(wpis);
      zapisz({ typ: 'wynik', krok: nr, ok: wpis.wynik.ok, postep: wpis.wynik.postep, tekst: wpis.wynik.tekst });
      stan.cisza = wpis.wynik.postep ? 0 : stan.cisza + 1;
      if (wpis.wynik.koniec) stan.koniec = wpis.wynik.koniec === 'ukonczenie' ? t('🏁 Towarzysz przeszedł Bramę — bieg ukończony!', '🏁 The Companion passed the Gate — run complete!') : t('🏁 Towarzysz wyszedł z pokoju — bieg ukończony!', '🏁 The Companion left the room — run complete!');
      status = '';
      zapiszBieg(stan);
      await czekaj(700 / stan.tempo);
    }
  }
  let pauzaZapisana = false;
  rysuj();
  void (async () => {
    // 🔴 nagrywanie włączone w poprzednim pokoju tego biegu → nowy odcinek startuje razem z pokojem
    if (stan.nagrywaj && !stan.koniec && nagrywarkaDostepna()) await wlaczNagrywanie();
    await petla();
  })();

  return {
    steruje: () => dziala && !stan.pauza && !stan.koniec,
    dymek: () => dymek,
    async przedWyjsciem(opis) {
      dziala = false;   // pętla nie robi kroku w trakcie wysyłki (i nie czyści `oczekuje`)
      await zakonczOdcinek('wyjscie', opis);
    },
  };
}
