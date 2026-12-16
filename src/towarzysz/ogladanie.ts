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
import { t } from '../jezyk.ts';
import { utworzMozg, zapytajModel } from './agent/model.ts';
import type { PamiecBiegu } from './agent/wGrze.ts';
import { opiszRuch, type Ruch } from './agent/ruchy.ts';
import type { WpisBiegu } from './agent/wyrocznia.ts';
import type { SwiatAgenta } from './agent/widok.ts';
import { czytajKlucz, czytajUstawienia, OPIS_SILNIKA } from './ustawienia.ts';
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
}

export function czytajBieg(): StanBiegu | null {
  try { const s = JSON.parse(sessionStorage.getItem(KLUCZ) ?? 'null') as StanBiegu | null; return s?.wersja === 1 ? s : null; } catch { return null; }
}
export const zapiszBieg = (s: StanBiegu) => sessionStorage.setItem(KLUCZ, JSON.stringify({ ...s, dziennik: s.dziennik.slice(-40) }));
export const zapomnijBieg = () => sessionStorage.removeItem(KLUCZ);
export function nowyBieg(start: { swiat: string; pokoj: string }): StanBiegu {
  const u = czytajUstawienia();
  return {
    wersja: 1, start, opis: `${OPIS_SILNIKA[u.silnik]}${u.model ? ` · ${u.model}` : ''}`, kroki: 0, krokiPokoju: {}, dziennik: [],
    pamiec: { przeczytane: [], notatki: [], ukonczone: [] }, tempo: 1, pauza: false, powod: '', cisza: 0, koniec: '', oczekuje: null,
  };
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
  let dymek: string | null = null, status = '', krokTeraz = false, dziala = true;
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
  el.append(naglowek, silnik, liczniki, stanEl, guziki, dziennik);
  if (matchMedia('(max-width: 700px)').matches) { el.classList.add('zwiniety'); zwin.textContent = '▸'; }

  function rysuj() {
    const wPokoju = stan.krokiPokoju[o.pokoj] ?? 0;
    liczniki.textContent = t(`krok ${stan.kroki}/${LIMIT_BIEGU} · w pokoju ${wPokoju}/${LIMIT_POKOJU} · odkrycia: ${swiat.widok().odkrycia}`, `step ${stan.kroki}/${LIMIT_BIEGU} · in room ${wPokoju}/${LIMIT_POKOJU} · discoveries: ${swiat.widok().odkrycia}`);
    stanEl.textContent = stan.koniec || stan.powod || status;
    stanEl.className = `stan${stan.koniec ? ' koniec' : stan.powod ? ' pauza' : ''}`;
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
  const mozg = utworzMozg((s, p) => zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, s, p, kontroler.signal), { limit: LIMIT_BIEGU });

  // ── 🔴 nagrywarka odcinka (jeden pokój = jeden odcinek) ──
  let nagr: Nagrywarka | null = null;
  const odkrycia = () => swiat.widok().odkrycia;
  const zapisz = (z: Parameters<Nagrywarka['zdarzenie']>[0]) => nagr?.zdarzenie(z);
  async function wlaczNagrywanie() {
    if (!o.plotno) return;
    if (!(await mostZnaEskapady())) { stan.nagrywaj = false; status = t('⚠️ Most nie zna eskapad (stary most? zrestartuj go) — nagrywanie wyłączone.', '⚠️ The Bridge does not know escapades (old bridge? restart it) — recording off.'); zapiszBieg(stan); rysuj(); return; }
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
    status = w.tekst; rysuj();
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
      if (stan.koniec) { dymek = null; await zakonczOdcinek(stan.kroki >= LIMIT_BIEGU ? 'limit' : 'koniec', stan.koniec); rysuj(); return; }
      if (stan.kroki >= LIMIT_BIEGU) { stan.koniec = t(`⏹ Limit biegu: ${LIMIT_BIEGU} kroków.`, `⏹ Run limit: ${LIMIT_BIEGU} steps.`); zapiszBieg(stan); continue; }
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
        stan.pauza = true; stan.powod = t(`⚠️ Model nie odpowiedział: ${(e as Error).message}. ▶ spróbuje znowu.`, `⚠️ The model did not answer: ${(e as Error).message}. ▶ will try again.`); dymek = null; zapiszBieg(stan); continue;
      }
      if (!dziala) return;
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
