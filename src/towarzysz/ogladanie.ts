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
import { utworzMozg, zapytajModel } from './agent/model.ts';
import type { PamiecBiegu } from './agent/wGrze.ts';
import { opiszRuch, type Ruch } from './agent/ruchy.ts';
import type { WpisBiegu } from './agent/wyrocznia.ts';
import type { SwiatAgenta } from './agent/widok.ts';
import { czytajKlucz, czytajUstawienia, OPIS_SILNIKA } from './ustawienia.ts';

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
}

const czekaj = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function uruchomOgladanie(o: {
  el: HTMLElement; stan: StanBiegu; swiat: SwiatAgenta; pokoj: string; nazwaPokoju: string;
  /** Wyjście z trybu (do menu). */ wyjdz: () => void; /** Zapis Towarzysza od nowa (świat agenta). */ odNowa: () => void;
}): Ogladanie {
  const { el, stan, swiat } = o;
  let dymek: string | null = null, status = '', krokTeraz = false, dziala = true;
  const kontroler = new AbortController();
  addEventListener('pagehide', () => kontroler.abort());

  // po przeładowaniu: ruch, który przeprowadził przez drzwi, dostaje swój wynik
  if (stan.oczekuje) {
    const nowy = stan.oczekuje.pokoj.split('/')[1] !== o.pokoj;
    stan.dziennik.push({ ...stan.oczekuje, wynik: nowy ? { ok: true, tekst: `🚪 Wchodzisz: ${o.nazwaPokoju}`, postep: true } : { ok: true, tekst: 'Strona się przeładowała.', postep: false } });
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
  const tytul = nowy('b', undefined, '🤖 Towarzysz gra');
  const zwin = przycisk('▾', 'Zwiń / rozwiń dziennik', () => { el.classList.toggle('zwiniety'); zwin.textContent = el.classList.contains('zwiniety') ? '▸' : '▾'; });
  naglowek.append(tytul, zwin);
  const silnik = nowy('div', 'podp', stan.opis);
  const liczniki = nowy('div', 'liczniki');
  const stanEl = nowy('div', 'stan');
  const pauza = przycisk('⏸', 'Pauza / graj dalej', () => { stan.pauza = !stan.pauza; if (!stan.pauza) { stan.powod = ''; stan.cisza = 0; } zapiszBieg(stan); rysuj(); });
  const krok = przycisk('⏭', 'Jeden krok (w pauzie)', () => { krokTeraz = true; });
  const tempo = przycisk('1×', 'Tempo', () => { stan.tempo = stan.tempo === 1 ? 2 : stan.tempo === 2 ? 4 : 1; zapiszBieg(stan); rysuj(); });
  const przejmij = przycisk('🎮 Przejmij', 'Przejmij sterowanie (pauza; klawisze i klik działają)', () => { stan.pauza = true; stan.powod = '🎮 Sterujesz Ty. ▶ oddaje grę Towarzyszowi.'; zapiszBieg(stan); rysuj(); });
  const stop = przycisk('⏹', 'Zakończ bieg i wróć do menu', () => { dziala = false; kontroler.abort(); zapomnijBieg(); o.wyjdz(); });
  const odnowa = przycisk('↺', 'Zapis Towarzysza od nowa', () => {
    if (!confirm('Zacząć bieg Towarzysza od nowa? Zapomnę jego odkrycia, skarby i dziennik (Twoje zostają).')) return;
    dziala = false; kontroler.abort(); o.odNowa();
  });
  const guziki = nowy('div', 'guziki');
  guziki.append(pauza, krok, tempo, przejmij, odnowa, stop);
  const dziennik = nowy('ol', 'dziennik');
  el.append(naglowek, silnik, liczniki, stanEl, guziki, dziennik);
  if (matchMedia('(max-width: 700px)').matches) { el.classList.add('zwiniety'); zwin.textContent = '▸'; }

  function rysuj() {
    const wPokoju = stan.krokiPokoju[o.pokoj] ?? 0;
    liczniki.textContent = `krok ${stan.kroki}/${LIMIT_BIEGU} · w pokoju ${wPokoju}/${LIMIT_POKOJU} · odkrycia: ${swiat.widok().odkrycia}`;
    stanEl.textContent = stan.koniec || stan.powod || status;
    stanEl.className = `stan${stan.koniec ? ' koniec' : stan.powod ? ' pauza' : ''}`;
    pauza.textContent = stan.pauza ? '▶' : '⏸';
    krok.disabled = !stan.pauza || !!stan.koniec;
    pauza.disabled = !!stan.koniec;
    tempo.textContent = `${stan.tempo}×`;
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

  async function petla() {
    await czekaj(1200);   // pokój się dorysowuje (bryły), widz łapie oddech
    while (dziala) {
      rysuj();
      if (stan.koniec) { dymek = null; return; }
      if (stan.kroki >= LIMIT_BIEGU) { stan.koniec = `⏹ Limit biegu: ${LIMIT_BIEGU} kroków.`; zapiszBieg(stan); continue; }
      if (!stan.pauza && (stan.krokiPokoju[o.pokoj] ?? 0) >= LIMIT_POKOJU) { stan.pauza = true; stan.powod = `⏸ ${LIMIT_POKOJU} kroków w tym pokoju. ▶ daje następne ${LIMIT_POKOJU}.`; stan.krokiPokoju[o.pokoj] = 0; zapiszBieg(stan); continue; }
      if (!stan.pauza && stan.cisza >= BEZ_POSTEPU) { stan.pauza = true; stan.powod = `🤔 ${BEZ_POSTEPU} kroków bez odkrycia. Pomożesz? (🎮 Przejmij albo ▶ dalej)`; zapiszBieg(stan); continue; }
      if (stan.pauza && !krokTeraz) { dymek = stan.powod ? null : dymek; await czekaj(250); continue; }
      krokTeraz = false;
      const w = swiat.widok();
      status = '🧠 myśli…'; dymek = '…'; rysuj();
      let d;
      try { d = await mozg(w, stan.dziennik); }
      catch (e) {
        if (!dziala) return;
        stan.pauza = true; stan.powod = `⚠️ Model nie odpowiedział: ${(e as Error).message}. ▶ spróbuje znowu.`; dymek = null; zapiszBieg(stan); continue;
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
        status = `▶ ${opiszRuch(ruch)}`; rysuj();
        await czekaj(1400 / stan.tempo);
        stan.oczekuje = { krok: nr, pokoj: `${w.swiat}/${w.pokoj}`, ruch: opiszRuch(ruch), ...(d.mysl ? { mysl: d.mysl } : {}) };
        stan.kroki = nr; stan.krokiPokoju[o.pokoj] = (stan.krokiPokoju[o.pokoj] ?? 0) + 1;
        zapiszBieg(stan);
        const wynik = await swiat.wykonaj(ruch);
        if (!dziala) return;
        wpis = { ...stan.oczekuje, wynik };
        stan.oczekuje = null;
      }
      stan.kroki = nr;
      if ('blad' in d) stan.krokiPokoju[o.pokoj] = (stan.krokiPokoju[o.pokoj] ?? 0) + 1;
      stan.dziennik.push(wpis);
      stan.cisza = wpis.wynik.postep ? 0 : stan.cisza + 1;
      if (wpis.wynik.koniec) stan.koniec = wpis.wynik.koniec === 'ukonczenie' ? '🏁 Towarzysz przeszedł Bramę — bieg ukończony!' : '🏁 Towarzysz wyszedł z pokoju — bieg ukończony!';
      status = '';
      zapiszBieg(stan);
      await czekaj(700 / stan.tempo);
    }
  }
  rysuj();
  void petla();

  return { steruje: () => dziala && !stan.pauza && !stan.koniec, dymek: () => dymek };
}
