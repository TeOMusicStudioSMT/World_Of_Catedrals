/**
 * 🎧 Spotify i 🎬 sceny z YouTube — dodatki multimedialne pokoju (pola `spotify` i `filmy` manifestu).
 *
 * Nic obcego nie ładuje się samo: odtwarzacz Spotify wstaje dopiero po kliknięciu 🎧, a scena dopiero, gdy ruszy.
 * Adresy osadzeń składamy tu z kanonicznych postaci, które przepuścił walidator (open.spotify.com/<rodzaj>/<id>,
 * 11-znakowe ID filmu) — do iframe nie trafi żaden adres wprost z manifestu. Filmy idą z youtube-nocookie.com.
 *
 * Scena rusza raz na świat: przy wejściu do pokoju (`gdy: "wejscie"`) albo gdy gracz ma flagę `gdy` (także zdobytą
 * wcześniej, a sceny jeszcze nie widział). Obejrzane sceny pamięta przeglądarka; „↺ Od nowa” je zapomina.
 */
import type { Film } from './manifest.ts';
import type { Muzyka } from './muzyka.ts';

export const kluczFilmow = (swiat: string) => `swiaty-katedry:filmy:${swiat}`;

const SPOTIFY = /^https:\/\/open\.spotify\.com\/(track|album|playlist)\/([A-Za-z0-9]{22})$/;
const YT = /^[A-Za-z0-9_-]{11}$/;

/** Kanoniczny link Spotify → adres osadzenia i wysokość odtwarzacza; null = nie nasz link. */
export function osadzenieSpotify(link: string): { adres: string; wysokosc: number } | null {
  const r = link.match(SPOTIFY);
  return r ? { adres: `https://open.spotify.com/embed/${r[1]}/${r[2]}?theme=0`, wysokosc: r[1] === 'track' ? 80 : 152 } : null;
}

export const osadzenieFilmu = (yt: string) => YT.test(yt) ? `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&playsinline=1` : null;

export interface Spotify { otwarty(): boolean; stan(): 'brak' | 'zwiniety' | 'otwarty' }

/** 🎧 Przycisk w rogu HUD-u; pierwszy klik wczytuje odtwarzacz, następne go zwijają i rozwijają (gra dalej po zwinięciu). */
export function utworzSpotify(przycisk: HTMLElement, ramka: HTMLElement, link: string | undefined, muzyka: Muzyka): Spotify {
  const o = link ? osadzenieSpotify(link) : null;
  przycisk.hidden = !o;
  if (!o) return { otwarty: () => false, stan: () => 'brak' };
  let otwarty = false;
  const pokaz = (tak: boolean) => {
    otwarty = tak;
    if (tak && !ramka.firstChild) {
      const f = document.createElement('iframe');
      f.src = o.adres;
      f.height = String(o.wysokosc);
      f.title = 'Muzyka pokoju na Spotify';
      f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      ramka.append(f);
    }
    ramka.hidden = !tak;
    przycisk.classList.toggle('wlaczony', tak);
    przycisk.title = tak ? 'Zwiń odtwarzacz Spotify' : 'Muzyka na Spotify';
    // nasz utwór milknie, gdy odtwarzacz jest wczytany — inaczej grałyby dwa naraz
    muzyka.ustap(!!ramka.firstChild);
  };
  przycisk.addEventListener('click', () => pokaz(!otwarty));
  return { otwarty: () => otwarty, stan: () => !ramka.firstChild ? 'zwiniety' : otwarty ? 'otwarty' : 'zwiniety' };
}

export interface Filmy {
  /** Puszcza pierwszą nieobejrzaną scenę, której warunek jest spełniony. */
  sprawdz(): void;
  otwarty(): string | null;
  zamknij(): void;
}

/** 🎬 Okno sceny: film na całą szerokość, „Pomiń / Wróć do gry” i Esc. Zamknięcie usuwa iframe (film przestaje grać). */
export function utworzFilmy(el: HTMLElement, filmy: Film[], swiat: string, ma: (flaga: string) => boolean, muzyka: Muzyka, wlaczone: boolean): Filmy {
  const klucz = kluczFilmow(swiat);
  const obejrzane = new Set<string>();
  try { const l: unknown = JSON.parse(localStorage.getItem(klucz) ?? '[]'); if (Array.isArray(l)) for (const x of l) if (typeof x === 'string') obejrzane.add(x); } catch { /* od zera */ }
  let biezacy: string | null = null;

  const zamknij = () => {
    if (!biezacy) return;
    biezacy = null;
    el.hidden = true;
    el.innerHTML = '';
    muzyka.ustap(false);
    sprawdz();   // następna scena, jeśli czeka
  };
  const pokaz = (f: Film) => {
    const adres = osadzenieFilmu(f.yt);
    if (!adres) return;
    biezacy = f.id;
    obejrzane.add(f.id);
    localStorage.setItem(klucz, JSON.stringify([...obejrzane]));
    muzyka.ustap(true);
    el.innerHTML = '';
    if (f.tytul) { const t = document.createElement('b'); t.textContent = `🎬 ${f.tytul}`; el.append(t); }
    const kadr = document.createElement('div');
    kadr.className = 'kadr';
    const i = document.createElement('iframe');
    i.src = adres;
    i.title = f.tytul || 'Scena';
    i.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    i.allowFullscreen = true;
    i.referrerPolicy = 'strict-origin-when-cross-origin';
    kadr.append(i);
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = '⏭ Pomiń / Wróć do gry';
    b.addEventListener('click', zamknij);
    el.append(kadr, b);
    el.hidden = false;
    b.focus();
  };
  function sprawdz() {
    if (!wlaczone || biezacy) return;
    const f = filmy.find((x) => !obejrzane.has(x.id) && (x.gdy === 'wejscie' || ma(x.gdy)));
    if (f) pokaz(f);
  }
  addEventListener('keydown', (e) => { if (biezacy && e.key === 'Escape') { zamknij(); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  return { sprawdz, otwarty: () => biezacy, zamknij };
}
